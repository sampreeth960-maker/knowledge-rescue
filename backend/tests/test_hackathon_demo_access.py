"""Tests for evaluation-only Hackathon Demo Access accounts and restrictions."""

import sqlite3

from fastapi.testclient import TestClient

from app.core.auth import hash_pin, login_rate_limiter
from app.core.config import Settings
from app.db.session import get_db_manager, reset_db_manager
from app.main import create_app
from app.models.trade import TradeCategory
from app.models.worker import WorkerProfile
from app.schemas.worker import WorkerCreate
from app.services import worker_service


def test_hackathon_demo_access_strictly_two_accounts_hashed_and_restricted(tmp_path) -> None:
    """Only demo_master and demo_apprentice appear; electrician reviewer stays excluded & protected."""
    login_rate_limiter.reset_all()
    reset_db_manager()

    db_file = tmp_path / "hackathon_demo.db"
    master_pin = "KR-MST-839204"
    apprentice_pin = "KR-APR-472915"
    reviewer_pin = "KR-ELC-994120"

    settings = Settings(
        app_env="test",
        database_url=f"sqlite:///{db_file.as_posix()}",
        documents_dir=tmp_path / "docs",
        enable_hackathon_demo=True,
        hackathon_demo_master_username="demo_master",
        hackathon_demo_apprentice_username="demo_apprentice",
        hackathon_demo_master_pin=master_pin,
        hackathon_demo_apprentice_pin=apprentice_pin,
    )
    app = create_app(settings)

    with TestClient(app) as client:
        with get_db_manager(settings).create_session() as db:
            moto = db.query(TradeCategory).filter(TradeCategory.slug == "motorcycle-mechanics").one()
            elec = db.query(TradeCategory).filter(TradeCategory.slug == "electrical-work").one()

            m = worker_service.create_worker(
                db,
                WorkerCreate(
                    full_name="Rajesh Sharma (Master Mechanic)",
                    role="master_mechanic",
                    trade_id=moto.id,
                    preferred_language_code="en",
                    years_experience=18,
                    is_demo=True,
                ),
            )
            m.username = "demo_master"
            m.pin_hash = hash_pin(master_pin)

            # Provision an electrician reviewer in SQLite (must NEVER appear in public demo accounts)
            r = worker_service.create_worker(
                db,
                WorkerCreate(
                    full_name="Protected Electrician Reviewer",
                    role="experienced_electrician",
                    trade_id=elec.id,
                    preferred_language_code="en",
                    years_experience=14,
                    is_demo=True,
                ),
            )
            r.username = "reviewer_elec"
            r.pin_hash = hash_pin(reviewer_pin)
            db.commit()

        # Provision demo_apprentice via the authorized backend /api/auth/provision endpoint
        login_m = client.post("/api/auth/login", json={"username": "demo_master", "pin": master_pin})
        assert login_m.status_code == 200
        assert login_m.json()["user"]["auth_role"] == "master_mechanic"

        prov = client.post(
            "/api/auth/provision",
            headers={"Authorization": f"Bearer {login_m.json()['access_token']}"},
            json={
                "full_name": "Arun Verma (Apprentice)",
                "username": "demo_apprentice",
                "pin": apprentice_pin,
                "role": "apprentice_mechanic",
                "trade_id": moto.id,
                "preferred_language_code": "en",
                "years_experience": 1,
            },
        )
        assert prov.status_code == 201

        # Verify SQLite stores only secure PBKDF2 PIN hashes, never plaintext PINs
        raw_conn = sqlite3.connect(str(db_file))
        rows = raw_conn.execute(
            "SELECT username, pin_hash FROM worker_profiles WHERE username IN ('demo_master', 'demo_apprentice')"
        ).fetchall()
        raw_conn.close()
        assert len(rows) == 2
        for _, phash in rows:
            assert phash.startswith("pbkdf2_sha256$")
            assert master_pin not in phash
            assert apprentice_pin not in phash

        # Public demo-accounts directory exposes strictly demo_master and demo_apprentice
        res = client.get("/api/auth/demo-accounts")
        assert res.status_code == 200
        data = res.json()
        assert len(data["accounts"]) == 2
        usernames = [a["username"] for a in data["accounts"]]
        assert usernames == ["demo_master", "demo_apprentice"]
        assert "pin_hash" not in str(data)
        assert all(a["auth_role"] != "electrician_reviewer" for a in data["accounts"])
        assert all(a["is_evaluation_only"] is True for a in data["accounts"])
        assert "evaluation" in data["limitation_notice"].lower()

        # Verify apprentice role restrictions still block /api/guides and /api/auth/provision
        login_a = client.post("/api/auth/login", json={"username": "demo_apprentice", "pin": apprentice_pin})
        assert login_a.status_code == 200
        assert login_a.json()["user"]["auth_role"] == "apprentice"
        appr_headers = {"Authorization": f"Bearer {login_a.json()['access_token']}"}
        assert client.get("/api/guides", headers=appr_headers).status_code == 403
        assert (
            client.post(
                "/api/auth/provision",
                headers=appr_headers,
                json={
                    "full_name": "Should Fail",
                    "username": "fail_user",
                    "pin": "5678",
                    "role": "master_mechanic",
                    "trade_id": moto.id,
                },
            ).status_code
            == 403
        )

    reset_db_manager()
