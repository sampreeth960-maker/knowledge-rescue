"""Tests for temporary Round 2 role-based demo access and security boundaries."""

from fastapi.testclient import TestClient
import pytest

from app.core.auth import hash_pin, login_rate_limiter
from app.core.config import Settings
from app.db.session import get_db_manager, reset_db_manager
from app.main import create_app
from app.models.trade import TradeCategory
from app.models.worker import WorkerProfile
from app.schemas.worker import WorkerCreate
from app.services import worker_service


def _moto_checklist() -> dict[str, bool]:
    return {
        "problem_accurate": True,
        "vehicle_info_correct": True,
        "observations_recorded": True,
        "causes_separated": True,
        "procedure_reviewed": True,
        "safety_present": True,
        "verification_documented": True,
    }


def _elec_checklist() -> dict[str, bool]:
    return {
        "equipment_circuit_reviewed": True,
        "observations_accurate": True,
        "causes_separated": True,
        "no_live_circuit_instructions": True,
        "safety_warnings_correct": True,
        "qualified_electrician_review": True,
        "verification_documented": True,
    }


def test_round2_demo_access_blocked_in_production_and_disabled_by_default(tmp_path) -> None:
    """ROUND2_DEMO_ACCESS is disabled by default and rejected outright in production."""
    reset_db_manager()
    with pytest.raises(ValueError, match="production"):
        Settings(
            app_env="production",
            auth_secret_key="a" * 32,
            round2_demo_access=True,
            database_url=f"sqlite:///{(tmp_path / 'prod.db').as_posix()}",
            documents_dir=tmp_path / "docs_prod",
        )

    default_settings = Settings(
        app_env="test",
        database_url=f"sqlite:///{(tmp_path / 'default.db').as_posix()}",
        documents_dir=tmp_path / "docs_default",
    )
    assert default_settings.round2_demo_access is False
    app = create_app(default_settings)
    with TestClient(app) as client:
        session = client.get("/api/auth/session").json()
        assert session["round2_demo_access"] is False
        assert (
            client.post("/api/auth/round2-demo-session", json={"role": "master"}).status_code
            == 403
        )
    reset_db_manager()


def test_round2_demo_access_role_switching_rbac_real_worker_isolation_and_restoration(
    tmp_path,
) -> None:
    """Verify full Round 2 demo workflows, RBAC restrictions, worker isolation, and Round 3 flag toggle."""
    login_rate_limiter.reset_all()
    reset_db_manager()
    db_file = tmp_path / "round2_demo.db"

    settings = Settings(
        app_env="test",
        round2_demo_access=True,
        database_url=f"sqlite:///{db_file.as_posix()}",
        documents_dir=tmp_path / "docs_r2",
    )
    app = create_app(settings)

    with TestClient(app) as client:
        # 1. Seed a real non-demo worker AND an electrical reviewer directly in SQLite to prove isolation
        with get_db_manager(settings).create_session() as db:
            moto = db.query(TradeCategory).filter(TradeCategory.slug == "motorcycle-mechanics").one()
            elec = db.query(TradeCategory).filter(TradeCategory.slug == "electrical-work").one()
            real_worker = worker_service.create_worker(
                db,
                WorkerCreate(
                    full_name="Real Private Technician",
                    role="master_mechanic",
                    trade_id=moto.id,
                    preferred_language_code="en",
                    years_experience=12,
                    is_demo=False,
                ),
            )
            real_worker.username = "real_tech_prod"
            real_worker.pin_hash = hash_pin("9944")

            elec_rev = worker_service.create_worker(
                db,
                WorkerCreate(
                    full_name="Qualified Electrical Reviewer",
                    role="experienced_electrician",
                    trade_id=elec.id,
                    preferred_language_code="en",
                    years_experience=15,
                    is_demo=False,
                ),
            )
            elec_rev.username = "real_elec_rev"
            elec_rev.pin_hash = hash_pin("7788")
            db.commit()
            real_worker_id = real_worker.id
            moto_id = moto.id
            elec_id = elec.id

        # 2. Session endpoint advertises round2_demo_access=True and demo-accounts hides PINs
        assert client.get("/api/auth/session").json()["round2_demo_access"] is True
        demo_dir = client.get("/api/auth/demo-accounts").json()
        assert demo_dir["accounts"] == []

        # 3. Unauthenticated endpoints stay locked down (401)
        assert client.get("/api/guides").status_code == 401
        assert client.get("/api/apprentice/guides").status_code == 401

        # 4. Cross-origin & Reviewer escalation attempts on round2-demo-session are rejected
        assert (
            client.post("/api/auth/round2-demo-session", json={"role": "electrician_reviewer"}).status_code
            == 422
        )
        assert (
            client.post(
                "/api/auth/round2-demo-session",
                headers={"Origin": "https://evil.example"},
                json={"role": "master"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/auth/round2-demo-session",
                headers={"Host": "public.example.com"},
                json={"role": "master"},
            ).status_code
            == 403
        )

        # 5. Open Master View (sets demo_restricted Master Mechanic session; NEVER Reviewer)
        m_res = client.post("/api/auth/round2-demo-session", json={"role": "master"})
        assert m_res.status_code == 200
        m_user = m_res.json()["user"]
        assert m_user["auth_role"] == "master_mechanic"
        assert m_user["demo_restricted"] is True
        m_headers = {"Authorization": f"Bearer {m_res.json()['access_token']}"}

        # Real / non-demo workers are isolated and hidden from demo_master
        listed_workers = client.get("/api/workers", headers=m_headers).json()
        assert all(w["is_demo"] is True for w in listed_workers)
        assert all(w["id"] != real_worker_id for w in listed_workers)
        assert client.get(f"/api/workers/{real_worker_id}", headers=m_headers).status_code == 403
        assert (
            client.patch(
                f"/api/workers/{real_worker_id}",
                headers=m_headers,
                json={"specialization": "Tampered"},
            ).status_code
            == 403
        )

        # Demo Master cannot provision permanent accounts
        assert (
            client.post(
                "/api/auth/provision",
                headers=m_headers,
                json={
                    "full_name": "Unauthorized Permanent User",
                    "username": "perm_try",
                    "pin": "4455",
                    "role": "master_mechanic",
                    "trade_id": moto_id,
                },
            ).status_code
            == 403
        )

        # Master workflow works: interview -> draft guide -> approve Moto guide -> PDF
        interview = client.post(
            "/api/interviews",
            headers=m_headers,
            json={
                "worker_id": m_user["worker_id"],
                "trade_id": moto_id,
                "language_code": "en",
                "topic": "Round 2 Clutch Free Play",
                "equipment_or_vehicle": "Hero Splendor 125",
                "initial_problem": "Clutch slips under hill climb load.",
            },
        )
        assert interview.status_code == 201

        approved_moto = client.post(
            "/api/guides",
            headers=m_headers,
            json={
                "title": "Round 2 Verified Clutch Free Play Guide",
                "summary": "Approved motorcycle guide.",
                "equipment_details": "Hero Splendor 125",
                "problem_description": "Clutch slips uphill when warm.",
                "steps": [{"step_number": 1, "instruction": "Set 12mm lever free play.", "check_point": "Smooth release"}],
                "trade_id": moto_id,
                "author_worker_id": m_user["worker_id"],
                "origin_type": "verified_capture",
            },
        ).json()
        client.post(
            f"/api/guides/{approved_moto['id']}/status",
            headers=m_headers,
            json={"target_status": "pending_review", "actor_worker_id": m_user["worker_id"]},
        )
        assert (
            client.post(
                f"/api/guides/{approved_moto['id']}/status",
                headers=m_headers,
                json={
                    "target_status": "approved",
                    "actor_worker_id": m_user["worker_id"],
                    "checklist_confirmed": True,
                    "checklist": _moto_checklist(),
                },
            ).status_code
            == 200
        )

        # Draft guide must remain invisible to Apprentices
        draft_moto = client.post(
            "/api/guides",
            headers=m_headers,
            json={
                "title": "Unapproved Draft Carburetor Secret",
                "summary": "Draft not ready.",
                "equipment_details": "100cc Carb",
                "trade_id": moto_id,
                "author_worker_id": m_user["worker_id"],
                "origin_type": "verified_capture",
            },
        ).json()

        # Electrical guide approval MUST stay restricted even to demo_master
        elec_guide = client.post(
            "/api/guides",
            headers=m_headers,
            json={
                "title": "Pending RCCB Isolation Procedure",
                "summary": "Needs qualified electrician reviewer.",
                "equipment_details": "32A RCCB",
                "trade_id": elec_id,
                "author_worker_id": m_user["worker_id"],
                "origin_type": "verified_capture",
            },
        ).json()
        client.post(
            f"/api/guides/{elec_guide['id']}/status",
            headers=m_headers,
            json={"target_status": "pending_review", "actor_worker_id": m_user["worker_id"]},
        )
        assert (
            client.post(
                f"/api/guides/{elec_guide['id']}/status",
                headers=m_headers,
                json={
                    "target_status": "approved",
                    "actor_worker_id": m_user["worker_id"],
                    "qualified_electrical_review": True,
                    "checklist_confirmed": True,
                    "checklist": _elec_checklist(),
                },
            ).status_code
            == 403
        )

        # 6. Open Apprentice View -> blocks Master functions & drafts/pending guides; allows approved retrieval + PDF
        a_res = client.post("/api/auth/round2-demo-session", json={"role": "apprentice"})
        assert a_res.status_code == 200
        assert a_res.json()["user"]["auth_role"] == "apprentice"
        a_headers = {"Authorization": f"Bearer {a_res.json()['access_token']}"}

        assert client.get("/api/guides", headers=a_headers).status_code == 403
        assert client.get("/api/interviews", headers=a_headers).status_code == 403
        assert client.get("/api/workers", headers=a_headers).status_code == 403
        assert client.get(f"/api/apprentice/guides/{draft_moto['id']}", headers=a_headers).status_code == 403
        assert client.get(f"/api/apprentice/guides/{elec_guide['id']}", headers=a_headers).status_code == 403

        appr_guides = client.get("/api/apprentice/guides", headers=a_headers).json()
        assert [g["id"] for g in appr_guides] == [approved_moto["id"]]

        query_ok = client.post(
            "/api/apprentice/queries",
            headers=a_headers,
            json={"trade_id": moto_id, "language_code": "en", "query_text": "clutch slips uphill"},
        )
        assert query_ok.status_code == 201
        assert query_ok.json()["is_refusal"] is False
        assert query_ok.json()["matched_guide_id"] == approved_moto["id"]

        query_refusal = client.post(
            "/api/apprentice/queries",
            headers=a_headers,
            json={"trade_id": moto_id, "language_code": "en", "query_text": "Carburetor Secret"},
        )
        assert query_refusal.status_code == 201
        assert query_refusal.json()["is_refusal"] is True

        pdf_meta = client.post(
            f"/api/guides/{approved_moto['id']}/pdfs",
            headers=a_headers,
            json={"document_mode": "original", "audience": "apprentice"},
        )
        assert pdf_meta.status_code == 201
        pdf_bytes = client.get(
            f"/api/apprentice/pdfs/{pdf_meta.json()['id']}/download",
            headers=a_headers,
        ).content
        assert pdf_bytes.startswith(b"%PDF-")

    # 7. Flipping ROUND2_DEMO_ACCESS=false immediately restores normal PIN auth cleanly
    reset_db_manager()
    restored_settings = Settings(
        app_env="test",
        round2_demo_access=False,
        database_url=f"sqlite:///{db_file.as_posix()}",
        documents_dir=tmp_path / "docs_r2",
    )
    restored_app = create_app(restored_settings)
    with TestClient(restored_app) as c_r3:
        assert c_r3.get("/api/auth/session").json()["round2_demo_access"] is False
        assert c_r3.post("/api/auth/round2-demo-session", json={"role": "master"}).status_code == 403
        # Existing PIN login for non-demo electrician reviewer works unchanged
        rev_login = c_r3.post("/api/auth/login", json={"username": "real_elec_rev", "pin": "7788"})
        assert rev_login.status_code == 200
        assert rev_login.json()["user"]["auth_role"] == "electrician_reviewer"
    reset_db_manager()
