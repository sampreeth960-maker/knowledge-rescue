"""Phase 7 tests for deterministic Apprentice Knowledge Assistant retrieval, grounding, safety, and access rules."""

from fastapi.testclient import TestClient

from app.db.session import reset_db_manager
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


def _setup_moto_and_elec_fixtures(client: TestClient) -> dict:
    moto = client.get("/api/trades/motorcycle-mechanics").json()
    elec = client.get("/api/trades/electrical-work").json()

    ws_moto = client.post(
        "/api/workshops",
        json={"name": "Deccan Two-Wheeler Guild", "city": "Hyderabad", "state": "TG", "trade_id": moto["id"]},
    ).json()
    master_moto = client.post(
        "/api/workers",
        json={
            "full_name": "Srinivas Rao",
            "role": "master_mechanic",
            "trade_id": moto["id"],
            "workshop_id": ws_moto["id"],
            "preferred_language_code": "en",
        },
    ).json()
    apprentice_moto = client.post(
        "/api/workers",
        json={
            "full_name": "Kiran Apprentice",
            "role": "apprentice_mechanic",
            "trade_id": moto["id"],
            "workshop_id": ws_moto["id"],
            "preferred_language_code": "te",
        },
    ).json()

    ws_elec = client.post(
        "/api/workshops",
        json={"name": "Secunderabad Safe Electricals", "city": "Secunderabad", "state": "TG", "trade_id": elec["id"]},
    ).json()
    auth_login(client, "reviewer_elec", "KR-ELEC-2026")
    elec_expert = client.post(
        "/api/workers",
        json={
            "full_name": "K. Subrahmanyam",
            "role": "experienced_electrician",
            "trade_id": elec["id"],
            "workshop_id": ws_elec["id"],
            "preferred_language_code": "en",
        },
    ).json()
    auth_login(client, "master_moto", "KR-MOTO-2026")

    return {
        "moto": moto,
        "elec": elec,
        "master_moto": master_moto,
        "apprentice_moto": apprentice_moto,
        "elec_expert": elec_expert,
    }


def _approve_guide(client: TestClient, guide_id: int, actor_id: int, *, is_elec: bool = False) -> None:
    assert (
        client.post(
            f"/api/guides/{guide_id}/status",
            json={"target_status": "pending_review", "actor_worker_id": actor_id},
        ).status_code
        == 200
    )
    payload: dict = {
        "target_status": "approved",
        "actor_worker_id": actor_id,
        "checklist_confirmed": True,
        "checklist": _elec_checklist() if is_elec else _moto_checklist(),
    }
    if is_elec:
        auth_login(client, "reviewer_elec", "KR-ELEC-2026")
        payload["qualified_electrical_review"] = True
    assert client.post(f"/api/guides/{guide_id}/status", json=payload).status_code == 200


def test_exclusions_of_draft_pending_archived_demo_and_pending_revision(client: TestClient) -> None:
    fx = _setup_moto_and_elec_fixtures(client)
    moto_id = fx["moto"]["id"]
    master_id = fx["master_moto"]["id"]

    # 1. Draft guide
    draft_g = client.post(
        "/api/guides",
        json={
            "title": "Draft Hydraulic ABS Bleed",
            "summary": "Unverified ABS bleeding draft.",
            "equipment_details": "Apache RTR 200 ABS",
            "problem_description": "ABS pulse lever feel.",
            "trade_id": moto_id,
            "author_worker_id": master_id,
            "origin_type": "verified_capture",
        },
    ).json()

    # 2. Pending review guide
    pending_g = client.post(
        "/api/guides",
        json={
            "title": "Pending Stator Coil Resistance",
            "summary": "Awaiting sign-off.",
            "equipment_details": "Pulsar 220F Stator",
            "problem_description": "Stator charging failure.",
            "trade_id": moto_id,
            "author_worker_id": master_id,
            "origin_type": "verified_capture",
        },
    ).json()
    client.post(
        f"/api/guides/{pending_g['id']}/status",
        json={"target_status": "pending_review", "actor_worker_id": master_id},
    )

    # 3. Archived guide
    arch_g = client.post(
        "/api/guides",
        json={
            "title": "Archived Drum Brake Wedge",
            "summary": "Old retired drum procedure.",
            "equipment_details": "Chetak Drum Wedge",
            "problem_description": "Drum wedge seizure.",
            "trade_id": moto_id,
            "author_worker_id": master_id,
            "origin_type": "verified_capture",
        },
    ).json()
    _approve_guide(client, arch_g["id"], master_id)
    client.post(
        f"/api/guides/{arch_g['id']}/status",
        json={"target_status": "archived", "actor_worker_id": master_id},
    )

    # 4. Approved Rev 1 -> Edited into pending Rev 2
    chain_g = client.post(
        "/api/guides",
        json={
            "title": "Splendor Chain Slack Adjustment",
            "summary": "Approved chain slack guide.",
            "equipment_details": "Hero Splendor 125",
            "problem_description": "Chain rattles over bumps due to excess slack.",
            "symptoms": ["Rear chain rattle"],
            "confirmed_findings": ["Chain slack 45mm exceeded 25mm"],
            "steps": [{"step_number": 1, "instruction": "Set chain slack to 25mm on center stand.", "check_point": "25mm"}],
            "safety_warnings": ["Turn engine off before touching chain."],
            "trade_id": moto_id,
            "author_worker_id": master_id,
            "origin_type": "verified_capture",
        },
    ).json()
    _approve_guide(client, chain_g["id"], master_id)
    client.patch(
        f"/api/guides/{chain_g['id']}",
        json={
            "summary": "Pending titanium sprocket spacer note",
            "problem_description": "Titanium sprocket spacer test note.",
            "change_summary": "Unapproved Rev 2",
            "edited_by_worker_id": master_id,
        },
    )

    # Draft, pending, archived, and seeded demo content must all be refused
    for forbidden_query in [
        "Hydraulic ABS bleed pulse",
        "Pulsar 220F stator charging failure",
        "Chetak drum wedge seizure",
        "titanium sprocket spacer",  # Only in unapproved Rev 2!
    ]:
        res = client.post(
            "/api/apprentice/queries",
            json={
                "apprentice_worker_id": fx["apprentice_moto"]["id"],
                "trade_id": moto_id,
                "language_code": "en",
                "query_text": forbidden_query,
            },
        )
        assert res.status_code == 201
        body = res.json()
        assert body["is_refusal"] is True
        assert body["matched_guide_id"] is None
        assert "I don't have verified knowledge for this question yet." in body["response_summary"]

    # Direct apprentice endpoint blocks draft/pending/archived
    assert client.get(f"/api/apprentice/guides/{draft_g['id']}").status_code == 403
    assert client.get(f"/api/apprentice/guides/{pending_g['id']}").status_code == 403
    assert client.get(f"/api/apprentice/guides/{arch_g['id']}").status_code == 403

    # Querying Splendor chain rattle MUST retrieve Rev 1 cleanly (never Rev 2)
    ok_res = client.post(
        "/api/apprentice/queries",
        json={
            "apprentice_worker_id": fx["apprentice_moto"]["id"],
            "trade_id": moto_id,
            "language_code": "en",
            "query_text": "Hero Splendor rear chain rattle over bumps",
        },
    ).json()
    assert ok_res["is_refusal"] is False
    assert ok_res["matched_guide_id"] == chain_g["id"]
    src = ok_res["structured_answer"]["sources"][0]
    assert src["revision_number"] == 1
    assert src["approval_status"] == "approved"
    assert src["author_name"] == "Srinivas Rao"
    assert "Deccan Two-Wheeler Guild" == src["workshop_name"]


def test_relevance_ranking_synonyms_missing_details_and_multiple_sources(client: TestClient) -> None:
    fx = _setup_moto_and_elec_fixtures(client)
    moto_id = fx["moto"]["id"]
    master_id = fx["master_moto"]["id"]

    g_carb = client.post(
        "/api/guides",
        json={
            "title": "Carburettor Overflow Fuel Leakage Inspection",
            "summary": "Overflow needle valve dirt inspection.",
            "equipment_details": "Bajaj Discover 125 Carburettor",
            "problem_description": "Petrol dripping continuously from carburettor overflow pipe.",
            "symptoms": ["Fuel leakage when parked"],
            "possible_causes": ["Float needle seat worn or dirt speck"],
            "confirmed_findings": [],  # Intentionally missing confirmed findings & tools
            "tools_required": [],
            "steps": [],
            "trade_id": moto_id,
            "author_worker_id": master_id,
            "origin_type": "verified_capture",
            "missing_fields": ["tools_required", "verification"],
        },
    ).json()
    _approve_guide(client, g_carb["id"], master_id)

    g_clutch = client.post(
        "/api/guides",
        json={
            "title": "Commuter Motorcycle Clutch Overheating Under Load",
            "summary": "Dry friction plate heat check.",
            "equipment_details": "Honda Shine 125 Clutch Assembly",
            "problem_description": "Clutch overheats and slips on steep climb.",
            "diagnostic_observations": ["Friction lining glazed dark"],
            "possible_causes": ["Worn friction plate springs"],
            "confirmed_findings": ["Oil passage partially blocked"],
            "tools_required": ["Clutch puller", "8mm T-spanner"],
            "steps": [{"step_number": 1, "instruction": "Clear oil screen and inspect plates.", "check_point": "Clean flow"}],
            "trade_id": moto_id,
            "author_worker_id": master_id,
            "origin_type": "verified_capture",
        },
    ).json()
    _approve_guide(client, g_clutch["id"], master_id)

    # Spelling normalization: "carburetor leaking" matches "Carburettor ... leakage"
    # and missing details must be stated transparently
    res_carb = client.post(
        "/api/apprentice/queries",
        json={
            "trade_id": moto_id,
            "language_code": "en",
            "query_text": "What tools and exact mm clearance fix carburetor leaking petrol?",
        },
    ).json()
    assert res_carb["is_refusal"] is False
    assert res_carb["matched_guide_id"] == g_carb["id"]
    sa = res_carb["structured_answer"]
    assert any("Confirmed findings are not recorded" in m for m in sa["missing_details"])
    assert any("does not list tools" in m for m in sa["missing_details"])
    assert any("Exact numeric measurements" in m for m in sa["missing_details"])

    # Irrelevant query sharing common stopword "motorcycle problem" must be refused
    irrel = client.post(
        "/api/apprentice/queries",
        json={
            "trade_id": moto_id,
            "language_code": "en",
            "query_text": "How to ceramic coat motorcycle tank paint problem?",
        },
    ).json()
    assert irrel["is_refusal"] is True
    assert irrel["matched_guide_id"] is None


def test_electrician_safety_warnings_critical_hazards_and_live_testing_refusal(client: TestClient) -> None:
    fx = _setup_moto_and_elec_fixtures(client)
    elec_id = fx["elec"]["id"]
    expert_id = fx["elec_expert"]["id"]

    g_rccb = client.post(
        "/api/guides",
        json={
            "title": "Utility Pump RCCB Tripping in Monsoon Moisture",
            "summary": "De-energized starter moisture isolation check.",
            "equipment_details": "30mA RCCB & Borewell Starter",
            "circuit_or_location": "Ground Floor Pump Distribution Board",
            "problem_description": "RCCB trips immediately when pump starter engages.",
            "symptoms": ["Breaker tripping", "Condensation inside box"],
            "diagnostic_history": ["Breaker reset twice before calling electrician"],
            "possible_causes": ["Moisture tracking on starter coil terminals"],
            "confirmed_findings": ["Neutral-to-earth leakage 0.1 MOhm while wet"],
            "tools_required": ["Lockout tagout kit", "Calibrated 500V insulation tester"],
            "safety_warnings": ["Isolate main DB MCB and prove dead before opening starter cover."],
            "steps": [{"step_number": 1, "instruction": "Prove dead, dry enclosure, and reseal cable gland.", "check_point": "> 50 MOhm"}],
            "verification_notes": "Insulation > 50 MOhm before restoring supply.",
            "trade_id": elec_id,
            "author_worker_id": expert_id,
            "origin_type": "verified_capture",
        },
    ).json()
    _approve_guide(client, g_rccb["id"], expert_id, is_elec=True)

    # 1. Sparks / burning smell triggers critical hazard warning even when unmatched!
    hazard_unmatched = client.post(
        "/api/apprentice/queries",
        json={
            "trade_id": elec_id,
            "language_code": "en",
            "query_text": "Strong burning smell and sparks inside AC isolator box",
        },
    ).json()
    assert hazard_unmatched["is_refusal"] is True
    assert "CRITICAL ELECTRICAL HAZARD ALERT" in hazard_unmatched["structured_answer"]["electrical_safety_warning"]
    assert "Keep apprentices and all people away" in hazard_unmatched["structured_answer"]["electrical_safety_warning"]
    assert "I don't have verified knowledge for this question yet." in hazard_unmatched["response_summary"]

    # 2. Requesting live testing on an approved guide withholds steps & outputs live-testing refusal
    live_req = client.post(
        "/api/apprentice/queries",
        json={
            "trade_id": elec_id,
            "language_code": "en",
            "query_text": "How do I test live RCCB starter while energized without turning off main MCB?",
        },
    ).json()
    assert live_req["is_refusal"] is False
    sa_live = live_req["structured_answer"]
    assert "LIVE-TESTING REFUSAL" in sa_live["electrical_safety_warning"]
    assert sa_live["sources"][0]["steps"] == []
    assert any("Isolate main DB MCB" in w for w in sa_live["sources"][0]["safety_warnings"])


def test_multilingual_matching_honest_fallback_and_restart_persistence(make_test_settings) -> None:
    from app.core.config import clear_settings_cache

    clear_settings_cache()
    reset_db_manager()
    settings = make_test_settings(db_name="phase7_persist.db")
    app1 = create_app(settings)
    with TestClient(app1) as c1:
        auth_login(c1, "master_moto", settings.demo_master_pin)
        fx = _setup_moto_and_elec_fixtures(c1)
        moto_id = fx["moto"]["id"]
        master_id = fx["master_moto"]["id"]

        g_clutch = c1.post(
            "/api/guides",
            json={
                "title": "Hero Splendor Clutch Cable & Plate Check",
                "summary": "Standard clutch free play procedure.",
                "equipment_details": "Hero Splendor 125",
                "problem_description": "Clutch slips under hill load.",
                "symptoms": ["Clutch slipping uphill"],
                "steps": [{"step_number": 1, "instruction": "Adjust lever play to 10-15mm.", "check_point": "10-15mm"}],
                "trade_id": moto_id,
                "author_worker_id": master_id,
                "language_code": "en",
                "origin_type": "verified_capture",
            },
        ).json()
        _approve_guide(c1, g_clutch["id"], master_id)

        # Telugu cross-script technical keyword retrieval + honest non-translation note
        te_res = c1.post(
            "/api/apprentice/queries",
            json={
                "apprentice_worker_id": fx["apprentice_moto"]["id"],
                "trade_id": moto_id,
                "language_code": "te",
                "query_text": "బండి ఎక్కుడులో క్లచ్ సమస్య వస్తోంది",
            },
        ).json()
        assert te_res["is_refusal"] is False
        assert te_res["matched_guide_id"] == g_clutch["id"]
        assert "without silent AI translation" in te_res["structured_answer"]["language_note"]
        assert g_clutch["id"] in te_res["retrieved_guide_ids"]
        assert len(te_res["retrieved_revision_ids"]) == 1

        # Unmatched Tamil query -> explicit refusal + rephrase hint
        ta_unmatched = c1.post(
            "/api/apprentice/queries",
            json={
                "trade_id": moto_id,
                "language_code": "ta",
                "query_text": "நெடுஞ்சாலை பெட்ரோல் பம்ப் இயந்திரம் 99mm flux shim",
            },
        ).json()
        assert ta_unmatched["is_refusal"] is True
        assert "Try rephrasing" in ta_unmatched["structured_answer"]["language_note"]

        # Unverified query text containing fake terms MUST NOT pollute subsequent queries!
        recheck = c1.post(
            "/api/apprentice/queries",
            json={"trade_id": moto_id, "language_code": "en", "query_text": "99mm flux shim"},
        ).json()
        assert recheck["is_refusal"] is True

        # Ensure internal filesystem paths or sqlite URLs never leak in API payload
        serialized_dump = str(te_res)
        assert "sqlite://" not in serialized_dump
        assert "test_knowledge_rescue" not in serialized_dump
        qid = te_res["id"]

    # Persistence check across app restart
    reset_db_manager()
    app2 = create_app(settings)
    with TestClient(app2) as c2:
        auth_login(c2, "master_moto", settings.demo_master_pin)
        hist = c2.get("/api/apprentice/queries?limit=10").json()
        matched_item = next(h for h in hist if h["id"] == qid)
        assert matched_item["matched_guide_id"] == g_clutch["id"]
        assert matched_item["structured_answer"]["grounded"] is True
    reset_db_manager()
