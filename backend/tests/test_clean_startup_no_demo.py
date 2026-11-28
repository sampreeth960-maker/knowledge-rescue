"""Verification tests ensuring Knowledge Rescue starts clean with zero demonstration data."""

import hashlib
from io import BytesIO

from fastapi.testclient import TestClient
from pypdf import PdfReader

from app.core.auth import hash_pin, login_rate_limiter
from app.core.config import Settings
from app.db.session import get_db_manager, reset_db_manager
from app.main import create_app
from app.models.trade import TradeCategory
from app.models.worker import WorkerProfile
from tests.conftest import auth_login


def test_default_settings_disable_demo_seeding_and_clean_start(tmp_path) -> None:
    """Default Settings() must boot cleanly with zero demo accounts, guides, interviews, or PDFs."""
    login_rate_limiter.reset_all()
    reset_db_manager()
    settings = Settings(
        app_env="test",
        database_url=f"sqlite:///{(tmp_path / 'clean_app.db').as_posix()}",
        documents_dir=tmp_path / "docs",
    )
    assert settings.seed_demo_data is False

    app = create_app(settings)
    with TestClient(app) as c:
        diag = c.get("/api/diagnostics").json()
        assert diag["counts"]["workshops"] == 0
        assert diag["counts"]["workers"] == 0
        assert diag["counts"]["interview_sessions"] == 0
        assert diag["counts"]["guides_total"] == 0
        assert diag["counts"]["guides_approved"] == 0
        assert diag["counts"]["guides_demo"] == 0
        assert diag["counts"]["guides_verified"] == 0

        # Reference metadata remains intact
        assert diag["counts"]["trades"] == 5
        assert diag["counts"]["languages"] == 7

        # Zero demonstration accounts exposed or able to sign in
        demo_res = c.get("/api/auth/demo-accounts")
        assert demo_res.status_code == 200
        assert demo_res.json()["accounts"] == []

        for demo_user, demo_pin in [
            ("master_moto", settings.demo_master_pin),
            ("reviewer_elec", settings.demo_reviewer_pin),
            ("apprentice_demo", settings.demo_apprentice_pin),
        ]:
            assert c.post("/api/auth/login", json={"username": demo_user, "pin": demo_pin}).status_code == 401

        # Public apprentice registration works on clean DB and blocks senior self-signup
        moto = c.get("/api/trades/motorcycle-mechanics").json()
        assert (
            c.post(
                "/api/auth/register",
                json={
                    "full_name": "Unauthorized Escalation",
                    "username": "bad_master",
                    "pin": "5566",
                    "role": "master_mechanic",
                    "trade_id": moto["id"],
                },
            ).status_code
            == 403
        )
        appr = c.post(
            "/api/auth/register",
            json={
                "full_name": "Genuine Apprentice Mohan",
                "username": "mohan_appr",
                "pin": "4455",
                "role": "apprentice_mechanic",
                "trade_id": moto["id"],
                "preferred_language_code": "en",
            },
        )
        assert appr.status_code == 201
        assert appr.json()["user"]["is_demo"] is False
        assert appr.json()["user"]["auth_role"] == "apprentice"

        # Clean DB has no approved guides; apprentice query returns honest refusal
        c.headers["Authorization"] = f"Bearer {appr.json()['access_token']}"
        assert c.get("/api/apprentice/guides").json() == []
        refusal = c.post(
            "/api/apprentice/queries",
            json={"trade_id": moto["id"], "language_code": "en", "query_text": "clutch slipping uphill"},
        ).json()
        assert refusal["is_refusal"] is True
        assert refusal["matched_guide_id"] is None

        # Seed a single genuine non-demo workshop lead directly in DB to verify controlled provisioning & lifecycle
        with get_db_manager(settings).create_session() as db:
            moto_db = db.query(TradeCategory).filter(TradeCategory.slug == "motorcycle-mechanics").one()
            lead = WorkerProfile(
                full_name="Genuine Master Prasad",
                username="prasad_master",
                pin_hash=hash_pin("7799"),
                role="master_mechanic",
                trade_id=moto_db.id,
                preferred_language_code="en",
                years_experience=19,
                is_demo=False,
                is_active=True,
            )
            db.add(lead)
            db.commit()

        auth_login(c, "prasad_master", "7799")
        # Even a genuine senior account cannot trigger /diagnostics/reset-demo when seed_demo_data=False
        assert c.post("/api/diagnostics/reset-demo", json={"confirm_reset": True}).status_code == 403

        # Controlled senior provisioning creates another genuine senior mechanic
        prov = c.post(
            "/api/auth/provision",
            json={
                "full_name": "Genuine Master Venkat",
                "username": "venkat_master",
                "pin": "6611",
                "role": "master_mechanic",
                "trade_id": moto["id"],
                "preferred_language_code": "en",
                "years_experience": 15,
            },
        )
        assert prov.status_code == 201
        assert prov.json()["is_demo"] is False

        # Genuine interview -> guide -> approval -> PDF -> apprentice retrieval flow
        auth_login(c, "venkat_master", "6611")
        venkat_id = prov.json()["id"]
        sess = c.post(
            "/api/interviews",
            json={
                "worker_id": venkat_id,
                "trade_id": moto["id"],
                "language_code": "en",
                "topic": "Real Hero Splendor Clutch Play",
                "equipment_or_vehicle": "Hero Splendor Plus",
                "initial_problem": "Clutch slips under uphill acceleration.",
            },
        ).json()
        for qk, qt, ans in [
            ("symptom", "Symptom?", "High RPM uphill with weak acceleration."),
            ("tools_equipment", "Tools?", "10mm and 12mm spanners"),
            ("repair_steps", "Steps?", "Adjust clutch cable free play to 12 mm."),
            ("safety_precautions", "Safety?", "Center stand on flat floor."),
            ("verification", "Verify?", "Road test uphill cleanly."),
        ]:
            c.post(f"/api/interviews/{sess['id']}/qa", json={"question_key": qk, "question_text": qt, "answer_text": ans})

        guide = c.post(f"/api/interviews/{sess['id']}/generate-guide").json()
        assert guide["is_demo"] is False
        assert guide["origin_type"] == "verified_capture"

        c.post(f"/api/guides/{guide['id']}/status", json={"target_status": "pending_review", "actor_worker_id": venkat_id})
        approved = c.post(
            f"/api/guides/{guide['id']}/status",
            json={
                "target_status": "approved",
                "actor_worker_id": venkat_id,
                "checklist_confirmed": True,
                "checklist": {
                    "problem_accurate": True,
                    "vehicle_info_correct": True,
                    "observations_recorded": True,
                    "causes_separated": True,
                    "procedure_reviewed": True,
                    "safety_present": True,
                    "verification_documented": True,
                },
            },
        ).json()
        assert approved["status"] == "approved"

        pdf_meta = c.post(f"/api/guides/{guide['id']}/pdfs", json={"document_mode": "original", "audience": "master"}).json()
        pdf_bytes = c.get(f"/api/pdfs/{pdf_meta['id']}/download").content
        assert hashlib.sha256(pdf_bytes).hexdigest() == pdf_meta["sha256_checksum"]
        assert len(PdfReader(BytesIO(pdf_bytes)).pages) >= 1

        # Apprentice now matches the genuinely approved non-demo guide
        auth_login(c, "mohan_appr", "4455")
        matched = c.post(
            "/api/apprentice/queries",
            json={"trade_id": moto["id"], "language_code": "en", "query_text": "Splendor clutch free play uphill"},
        ).json()
        assert matched["is_refusal"] is False
        assert matched["matched_guide_id"] == guide["id"]
        assert c.get(f"/api/apprentice/pdfs/{pdf_meta['id']}/download").status_code == 200
    reset_db_manager()
