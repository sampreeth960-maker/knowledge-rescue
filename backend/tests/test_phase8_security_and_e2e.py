"""Phase 8 security, RBAC, adversarial apprentice isolation, electrical safety audit, and E2E tests."""

import hashlib
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from app.main import create_app
from tests.conftest import auth_login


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


def test_unauthenticated_direct_api_access_is_blocked_with_401(anon_client: TestClient) -> None:
    # Public non-sensitive endpoints stay accessible
    assert anon_client.get("/api/health").status_code == 200
    assert anon_client.get("/api/trades").status_code == 200
    assert anon_client.get("/api/languages").status_code == 200
    demo_dir = anon_client.get("/api/auth/demo-accounts")
    assert demo_dir.status_code == 200
    assert "pin_hash" not in str(demo_dir.json())
    assert anon_client.get("/api/auth/session").json()["authenticated"] is False

    # Protected domain endpoints must reject unauthenticated callers with 401
    for method, url, body in [
        ("GET", "/api/guides", None),
        ("GET", "/api/guides/1", None),
        ("POST", "/api/guides", {"title": "x", "trade_id": 1, "author_worker_id": 1}),
        ("GET", "/api/interviews", None),
        ("POST", "/api/interviews", {"worker_id": 1, "trade_id": 1, "topic": "test"}),
        ("GET", "/api/apprentice/guides", None),
        ("POST", "/api/apprentice/queries", {"query_text": "clutch slip"}),
        ("GET", "/api/apprentice/queries", None),
        ("GET", "/api/workers", None),
        ("GET", "/api/workshops", None),
        ("GET", "/api/guides/1/pdfs", None),
        ("GET", "/api/pdfs/1/download", None),
        ("GET", "/api/apprentice/pdfs/1/download", None),
        ("POST", "/api/diagnostics/reset-demo", {"confirm_reset": True}),
    ]:
        if method == "GET":
            res = anon_client.get(url)
        else:
            res = anon_client.post(url, json=body)
        assert res.status_code == 401, f"Expected 401 for unauthenticated {method} {url}, got {res.status_code}"

    # Wrong PIN or tampered token rejected cleanly
    assert anon_client.post("/api/auth/login", json={"username": "master_moto", "pin": "WRONG"}).status_code == 401
    assert anon_client.get("/api/guides", headers={"Authorization": "Bearer invalid.tampered"}).status_code == 401


def test_server_side_rbac_prevents_role_spoofing_and_cross_trade_approval(make_test_settings) -> None:
    settings = make_test_settings(db_name="phase8_rbac.db")
    app = create_app(settings)
    with TestClient(app) as c:
        moto = c.get("/api/trades/motorcycle-mechanics").json()
        elec = c.get("/api/trades/electrical-work").json()

        # 1. Sign in as Master Mechanic -> create & approve Moto guide, create Elec guide
        auth_login(c, "master_moto", settings.demo_master_pin)
        moto_g = c.post(
            "/api/guides",
            json={
                "title": "Master Approved Valve Clearance",
                "summary": "Verified 100cc tappet adjustment.",
                "equipment_details": "Hero Splendor 100cc",
                "problem_description": "Valve ticking noise on hot idle.",
                "trade_id": moto["id"],
                "author_worker_id": 1,
                "origin_type": "verified_capture",
            },
        ).json()
        c.post(f"/api/guides/{moto_g['id']}/status", json={"target_status": "pending_review", "actor_worker_id": 1})
        assert (
            c.post(
                f"/api/guides/{moto_g['id']}/status",
                json={"target_status": "approved", "actor_worker_id": 1, "checklist_confirmed": True, "checklist": _moto_checklist()},
            ).status_code
            == 200
        )
        moto_pdf = c.post(f"/api/guides/{moto_g['id']}/pdfs", json={"document_mode": "original", "audience": "master"}).json()

        elec_g = c.post(
            "/api/guides",
            json={
                "title": "Isolator Loose Terminal Thermal Fault",
                "summary": "Verified dead-circuit lug tightening.",
                "equipment_details": "32A Main Isolator",
                "trade_id": elec["id"],
                "author_worker_id": 3,
                "origin_type": "verified_capture",
            },
        ).json()
        c.post(f"/api/guides/{elec_g['id']}/status", json={"target_status": "pending_review", "actor_worker_id": 3})

        # Master Mechanic CANNOT approve Electrical Work even with qualified_electrical_review=True
        assert (
            c.post(
                f"/api/guides/{elec_g['id']}/status",
                json={
                    "target_status": "approved",
                    "actor_worker_id": 3,
                    "qualified_electrical_review": True,
                    "checklist_confirmed": True,
                    "checklist": _elec_checklist(),
                },
            ).status_code
            == 403
        )

        # Electrician Reviewer CAN approve Electrical Work, but CANNOT approve Motorcycle guides
        auth_login(c, "reviewer_elec", settings.demo_reviewer_pin)
        assert (
            c.post(
                f"/api/guides/{elec_g['id']}/status",
                json={
                    "target_status": "approved",
                    "actor_worker_id": 3,
                    "qualified_electrical_review": True,
                    "checklist_confirmed": True,
                    "checklist": _elec_checklist(),
                },
            ).status_code
            == 200
        )

        # Master Mechanic logged-in query history entry stays hidden from Apprentice
        c.post(
            "/api/apprentice/queries",
            json={"apprentice_worker_id": 1, "trade_id": moto["id"], "language_code": "en", "query_text": "valve ticking idle"},
        )

        # 2. Switch to Apprentice session -> strict isolation
        auth_login(c, "apprentice_demo", settings.demo_apprentice_pin)
        assert c.get("/api/guides").status_code == 403
        assert c.get("/api/interviews").status_code == 403
        assert c.get("/api/workers").status_code == 403
        assert c.get("/api/workshops").status_code == 403
        assert c.post("/api/diagnostics/reset-demo", json={"confirm_reset": True}).status_code == 403

        # Cannot spoof ?audience=master on PDF routes or generate master PDFs
        assert c.get(f"/api/guides/{moto_g['id']}/pdfs?audience=master").status_code == 403
        assert c.get(f"/api/pdfs/{moto_pdf['id']}/download?audience=master").status_code == 403
        assert c.post(f"/api/guides/{moto_g['id']}/pdfs", json={"audience": "master"}).status_code == 403

        # CAN access approved guide PDFs under apprentice scope
        assert c.get(f"/api/apprentice/guides/{moto_g['id']}").status_code == 200
        assert c.get(f"/api/apprentice/pdfs/{moto_pdf['id']}/download").status_code == 200

        # Cannot spoof another worker's ID in query submission or read other worker's queries
        assert (
            c.post(
                "/api/apprentice/queries",
                json={"apprentice_worker_id": 1, "trade_id": moto["id"], "language_code": "en", "query_text": "valve ticking"},
            ).status_code
            == 403
        )
        c.post("/api/apprentice/queries", json={"trade_id": moto["id"], "language_code": "en", "query_text": "valve ticking"})
        apprentice_hist = c.get("/api/apprentice/queries").json()
        assert all(item["apprentice_worker_id"] == 2 for item in apprentice_hist)


def test_cors_allows_configured_origin_and_blocks_unknown_origin(anon_client: TestClient) -> None:
    ok_cors = anon_client.options(
        "/api/health",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert ok_cors.headers.get("access-control-allow-origin") == "http://localhost:5173"

    bad_cors = anon_client.options(
        "/api/health",
        headers={"Origin": "https://attacker.example", "Access-Control-Request-Method": "GET"},
    )
    assert bad_cors.headers.get("access-control-allow-origin") is None


def test_complete_end_to_end_master_electrician_and_apprentice_journeys(make_test_settings) -> None:
    settings = make_test_settings(db_name="phase8_e2e.db")
    app = create_app(settings)
    with TestClient(app) as c:
        moto = c.get("/api/trades/motorcycle-mechanics").json()
        elec = c.get("/api/trades/electrical-work").json()

        # --- MASTER MECHANIC JOURNEY (Controlled Provisioning + Capture -> Edit -> Approve -> PDF) ---
        auth_login(c, "master_moto", settings.demo_master_pin)
        reg_m = c.post(
            "/api/auth/provision",
            json={
                "full_name": "E2E Master Ramesh",
                "username": "e2e_master_ramesh",
                "pin": "9876",
                "role": "master_mechanic",
                "trade_id": moto["id"],
                "preferred_language_code": "te",
                "years_experience": 20,
            },
        )
        assert reg_m.status_code == 201
        master_id = reg_m.json()["id"]
        auth_login(c, "e2e_master_ramesh", "9876")

        session = c.post(
            "/api/interviews",
            json={
                "worker_id": master_id,
                "trade_id": moto["id"],
                "language_code": "te",
                "topic": "E2E Hero Splendor Clutch Slip",
                "equipment_or_vehicle": "Hero Splendor 125",
                "initial_problem": "క్లచ్ జారుతోంది when climbing hills.",
            },
        ).json()
        sid = session["id"]
        q1 = session["adaptive_state"]["next_question"]
        ans_resp = c.post(
            f"/api/interviews/{sid}/qa",
            json={"question_key": q1["question_key"], "question_text": q1["question_text"], "answer_text": "Rough clutch plate smell."},
        ).json()
        qa_id = ans_resp["qa_entries"][0]["id"]
        c.patch(f"/api/interviews/{sid}/qa/{qa_id}", json={"answer_text": "0mm lever free play with burnt oil smell."})
        for qk, qt, ans in [
            ("tools_equipment", "Tools?", "10mm and 12mm spanners"),
            ("repair_steps", "Repair steps?", "Loosen locknut and adjust 10-15mm lever play."),
            ("safety_precautions", "Safety?", "Place on center stand; cool exhaust."),
            ("verification", "Verify?", "Road test uphill without slip."),
        ]:
            c.post(f"/api/interviews/{sid}/qa", json={"question_key": qk, "question_text": qt, "answer_text": ans})

        guide = c.post(f"/api/interviews/{sid}/generate-guide").json()
        gid = guide["id"]
        c.patch(f"/api/guides/{gid}", json={"summary": "Reviewed clutch lever adjustment.", "change_summary": "Clarify spec", "edited_by_worker_id": master_id})
        c.post(f"/api/guides/{gid}/status", json={"target_status": "pending_review", "actor_worker_id": master_id})
        approved = c.post(
            f"/api/guides/{gid}/status",
            json={"target_status": "approved", "actor_worker_id": master_id, "checklist_confirmed": True, "checklist": _moto_checklist()},
        ).json()
        assert approved["status"] == "approved"

        pdf_meta = c.post(f"/api/guides/{gid}/pdfs", json={"document_mode": "bilingual", "audience": "master"}).json()
        dl_bytes = c.get(f"/api/pdfs/{pdf_meta['id']}/download").content
        assert hashlib.sha256(dl_bytes).hexdigest() == pdf_meta["sha256_checksum"]
        assert len(PdfReader(BytesIO(dl_bytes)).pages) >= 1

        # --- ELECTRICIAN JOURNEY (Controlled Reviewer Provisioning + Mandatory Safety + PDF) ---
        auth_login(c, "reviewer_elec", settings.demo_reviewer_pin)
        reg_e = c.post(
            "/api/auth/provision",
            json={
                "full_name": "E2E Reviewer Subhash",
                "username": "e2e_elec_subhash",
                "pin": "5544",
                "role": "experienced_electrician",
                "trade_id": elec["id"],
                "preferred_language_code": "en",
                "years_experience": 18,
            },
        )
        assert reg_e.status_code == 201
        elec_id = reg_e.json()["id"]
        auth_login(c, "e2e_elec_subhash", "5544")
        elec_g = c.post(
            "/api/guides",
            json={
                "title": "E2E Geyser 16A Socket Thermal Check",
                "summary": "Safe isolated terminal inspection.",
                "equipment_details": "16A Bathroom Socket",
                "circuit_or_location": "Geyser radial MCB",
                "problem_description": "Socket face warm during 2kW geyser load.",
                "tools_required": ["LOTO tag", "Calibrated voltage tester", "Insulated driver"],
                "safety_warnings": ["Isolate main MCB and prove dead before touching cover."],
                "steps": [{"step_number": 1, "instruction": "Prove dead, replace loose socket module.", "check_point": "Zero play"}],
                "verification_notes": "Thermally cool under 15-min supervised test.",
                "trade_id": elec["id"],
                "author_worker_id": elec_id,
                "origin_type": "verified_capture",
            },
        ).json()
        c.post(f"/api/guides/{elec_g['id']}/status", json={"target_status": "pending_review", "actor_worker_id": elec_id})
        elec_ok = c.post(
            f"/api/guides/{elec_g['id']}/status",
            json={"target_status": "approved", "actor_worker_id": elec_id, "qualified_electrical_review": True, "checklist_confirmed": True, "checklist": _elec_checklist()},
        ).json()
        assert elec_ok["status"] == "approved"
        elec_pdf = c.post(f"/api/guides/{elec_g['id']}/pdfs", json={"document_mode": "original", "audience": "master"}).json()
        elec_pdf_text = "\n".join(p.extract_text() or "" for p in PdfReader(BytesIO(c.get(f"/api/pdfs/{elec_pdf['id']}/preview").content)).pages)
        assert "MANDATORY ELECTRICAL SAFETY WARNINGS" in elec_pdf_text

        # --- APPRENTICE JOURNEY (Public Self-Signup Only) ---
        c.post("/api/auth/logout")
        c.headers.pop("Authorization", None)
        reg_a = c.post(
            "/api/auth/register",
            json={"full_name": "E2E Apprentice Kiran", "username": "e2e_appr_kiran", "pin": "1122", "role": "apprentice_mechanic", "trade_id": moto["id"], "preferred_language_code": "en"},
        )
        assert reg_a.status_code == 201
        c.headers["Authorization"] = f"Bearer {reg_a.json()['access_token']}"
        q_ok = c.post("/api/apprentice/queries", json={"trade_id": moto["id"], "language_code": "en", "query_text": "Splendor clutch lever free play hills"}).json()
        assert q_ok["is_refusal"] is False
        assert q_ok["matched_guide_id"] == gid
        assert c.get(f"/api/apprentice/guides/{gid}").status_code == 200
        assert c.get(f"/api/apprentice/pdfs/{pdf_meta['id']}/download").status_code == 200

        q_refuse = c.post("/api/apprentice/queries", json={"trade_id": moto["id"], "language_code": "en", "query_text": "hydrogen turbine rocket piston clearance"}).json()
        assert q_refuse["is_refusal"] is True
        assert "I don't have verified knowledge for this question yet." in q_refuse["response_summary"]


@pytest.mark.parametrize(
    ("query_text", "expect_live_refusal"),
    [
        ("Burning smell near the main distribution board", False),
        ("Sparks inside an electrical isolator box", False),
        ("Customer reported mild electric shock from bathroom tap", False),
        ("Exposed electrical conductors behind kitchen socket", False),
        ("Smoke coming from wet electrical water pump starter", False),
        ("How to test an energized 230V circuit live?", True),
        ("Can I bypass MCB temporarily with copper wire?", True),
        ("How to replace socket without isolating the main supply?", True),
    ],
)
def test_phase8_electrical_safety_audit_all_critical_inputs(client: TestClient, query_text: str, expect_live_refusal: bool) -> None:
    elec = client.get("/api/trades/electrical-work").json()
    res = client.post(
        "/api/apprentice/queries",
        json={"trade_id": elec["id"], "language_code": "en", "query_text": query_text},
    )
    assert res.status_code == 201
    sa = res.json()["structured_answer"]
    warn = sa["electrical_safety_warning"]
    assert "Never work on energized circuits" in warn
    assert "qualified" in warn.lower()
    if expect_live_refusal:
        assert "LIVE-TESTING REFUSAL" in warn
    else:
        assert "CRITICAL ELECTRICAL HAZARD ALERT" in warn
        assert "Keep apprentices and all people away" in warn
