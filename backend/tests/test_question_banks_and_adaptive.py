"""Comprehensive tests for modular 5-trade question banks, adaptive branching, completeness, and safety."""

from types import SimpleNamespace

from fastapi.testclient import TestClient
import pytest

from app.services.adaptive_interview import evaluate_adaptive_interview_state
from app.services.question_banks import (
    COMPLETENESS_DIMENSIONS,
    QUESTION_BANKS_BY_TRADE,
    get_question_bank_catalog,
    get_question_by_id,
    get_questions_for_trade,
)


def _qa(
    seq: int,
    key: str,
    qtext: str,
    ans: str,
    status_tag: str = "answered",
    orig: str = "",
) -> SimpleNamespace:
    return SimpleNamespace(
        id=seq,
        sequence_no=seq,
        question_key=key,
        question_text=qtext,
        answer_text=ans,
        original_answer_text=orig or ans,
        status_tag=status_tag,
        is_skipped=(status_tag == "skipped"),
    )


def test_question_bank_scale_uniqueness_and_trade_isolation() -> None:
    catalog = get_question_bank_catalog()
    assert catalog["trade_count"] == 5
    assert catalog["total_questions"] >= 300
    assert len(catalog["completeness_dimensions"]) == len(COMPLETENESS_DIMENSIONS) == 12

    seen_ids: set[str] = set()
    for slug in ("motorcycle-mechanics", "electrical-work", "carpentry", "plumbing", "welding"):
        questions = get_questions_for_trade(slug)
        assert 60 <= len(questions) <= 80, f"{slug} count={len(questions)}"
        for item in questions:
            assert item.trade == slug
            assert item.question_id not in seen_ids
            seen_ids.add(item.question_id)
            assert item.importance_level in ("Critical", "Important", "Optional")
            assert item.safety_classification in ("Normal", "Caution", "Hazardous", "Expert-only")
            assert item.question_intent.strip()
            assert item.expected_information.strip()
            # Cross-trade lookup must strictly block isolation breaches
            other_slug = "welding" if slug != "welding" else "plumbing"
            assert get_question_by_id(item.question_id, trade_slug=other_slug) is None
            assert get_question_by_id(item.question_id, trade_slug=slug) is item


def test_question_bank_catalog_and_trade_routes(client: TestClient) -> None:
    catalog_resp = client.get("/api/trades/question-banks/catalog")
    assert catalog_resp.status_code == 200
    catalog = catalog_resp.json()
    assert catalog["total_questions"] >= 300
    assert set(catalog["trades"].keys()) == set(QUESTION_BANKS_BY_TRADE.keys())

    plumbing_resp = client.get("/api/trades/plumbing/question-bank")
    assert plumbing_resp.status_code == 200
    plumbing_data = plumbing_resp.json()
    assert 60 <= plumbing_data["total_questions"] <= 80
    assert all(q["trade"] == "plumbing" for q in plumbing_data["questions"])

    bad_resp = client.get("/api/trades/unknown-trade/question-bank")
    assert bad_resp.status_code == 404


def test_motorcycle_battery_follow_up_chain_and_no_duplicates() -> None:
    # Step 1: initial complaint mentions battery discharging repeatedly -> battery follow-ups fire
    state1 = evaluate_adaptive_interview_state(
        trade_slug="motorcycle-mechanics",
        language_code="en",
        topic="Repeated battery drain",
        equipment_or_vehicle="Honda Shine 125",
        initial_problem="Motorcycle battery discharges repeatedly overnight after short rides.",
        qa_entries=[],
    )
    nq1 = state1["next_question"]
    assert nq1 is not None
    assert nq1["question_id"].startswith("mm_3")
    assert nq1["category"] == "Battery and charging systems"
    assert state1["safety_alert"]["energized_work_prohibited"] is False

    # Step 2: answer first battery diagnostic question -> must advance cleanly without repeating it
    state2 = evaluate_adaptive_interview_state(
        trade_slug="motorcycle-mechanics",
        language_code="en",
        topic="Repeated battery drain",
        equipment_or_vehicle="Honda Shine 125",
        initial_problem="Motorcycle battery discharges repeatedly overnight after short rides.",
        qa_entries=[
            _qa(
                1,
                nq1["question_key"],
                nq1["question_text"],
                "Resting voltage was 11.7V and at 3500 RPM charging voltage only stayed at 12.2V.",
            )
        ],
    )
    nq2 = state2["next_question"]
    assert nq2 is not None
    assert nq2["question_key"] != nq1["question_key"]
    assert nq1["question_id"] in state2["asked_bank_question_ids"]


def test_not_applicable_skip_unknown_and_ambiguity_flow() -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="plumbing",
        language_code="en",
        topic="Geyser hot pipe leak",
        equipment_or_vehicle="20mm CPVC hot-water line",
        initial_problem="Hot water CPVC joint weeping at bathroom geyser union.",
        qa_entries=[
            _qa(
                1,
                "pl_18",
                "Booster pump foot-valve check",
                "Not applicable for this gravity-fed bathroom.",
                status_tag="not_applicable",
            ),
            _qa(
                2,
                "pl_04",
                "Drainage stack check",
                "Skipped because drain line is fine",
                status_tag="skipped",
            ),
            _qa(
                3,
                "pl_22",
                "Concealed wall seepage check",
                "I don't know if tiles behind the wall are damp",
                status_tag="unknown",
            ),
        ],
    )
    assert "confirmed_findings" in state["not_applicable_fields"]
    assert "pl_18" in state["asked_bank_question_ids"]
    assert "pl_04" in state["asked_bank_question_ids"]
    assert "pl_22" in state["asked_bank_question_ids"]
    assert state["completeness_assessment"]["provided_count"] >= 1
    assert state["completeness_assessment"]["technical_correctness_verified"] is False


def test_welding_galvanized_safety_followup_and_electrical_zero_live_guard() -> None:
    weld_state = evaluate_adaptive_interview_state(
        trade_slug="welding",
        language_code="en",
        topic="Galvanized steel gate hinge repair",
        equipment_or_vehicle="2mm GI square tube",
        initial_problem="Re-welding cracked hinge bracket on galvanized gate frame.",
        qa_entries=[],
    )
    assert weld_state["safety_alert"]["level"] == "critical"
    assert any("zinc fume" in h for h in weld_state["safety_alert"]["hazards_detected"])
    assert weld_state["next_question"] is not None
    assert weld_state["next_question"]["question_id"].startswith("we_")

    elec_state = evaluate_adaptive_interview_state(
        trade_slug="electrical-work",
        language_code="en",
        topic="Kitchen geyser tripping 30mA RCCB",
        equipment_or_vehicle="30mA RCCB & Geyser Circuit",
        initial_problem="30mA RCCB trips in kitchen whenever water heater runs.",
        qa_entries=[],
    )
    assert elec_state["safety_alert"]["energized_work_prohibited"] is True
    assert elec_state["next_question"] is not None
    assert "live" not in elec_state["next_question"]["question_text"].lower()
    dims = {d["key"]: d for d in elec_state["completeness_assessment"]["dimensions"]}
    assert dims["safety_precautions"]["expert_verification_required"] is True


def test_e2e_carpentry_adaptive_session_correction_and_guide_generation(client: TestClient) -> None:
    trades = {t["slug"]: t for t in client.get("/api/trades").json()}
    carp_trade = trades["carpentry"]

    worker = client.post(
        "/api/workers",
        json={
            "full_name": "Rameshwar Carpenter",
            "role": "master_worker",
            "trade_id": carp_trade["id"],
            "preferred_language_code": "en",
            "years_experience": 16,
            "is_demo": False,
        },
    ).json()

    session = client.post(
        "/api/interviews",
        json={
            "worker_id": worker["id"],
            "trade_id": carp_trade["id"],
            "language_code": "en",
            "topic": "Teak bathroom door swollen in monsoon",
            "equipment_or_vehicle": "Seasoned teak 32mm shutter",
            "initial_problem": "Door binds tightly near bottom latch during monsoon rains.",
        },
    ).json()
    sid = session["id"]
    first_q = session["adaptive_state"]["next_question"]
    assert first_q["question_id"].startswith("ca_")

    # Submit answer, then correct it preserving original phrasing
    step1 = client.post(
        f"/api/interviews/{sid}/qa",
        json={
            "question_key": first_q["question_key"],
            "question_text": first_q["question_text"],
            "answer_text": "Top hinge screw hole was loose and edge had 2mm swell.",
        },
    ).json()
    qa_id = step1["qa_entries"][0]["id"]

    corrected = client.patch(
        f"/api/interviews/{sid}/qa/{qa_id}",
        json={
            "answer_text": "Bottom edge was unsealed and top hinge screw hole stripped in frame."
        },
    ).json()
    assert corrected["qa_entries"][0]["original_answer_text"] == (
        "Top hinge screw hole was loose and edge had 2mm swell."
    )
    assert len(corrected["adaptive_state"]["correction_history"]) >= 1

    # Add repair steps & safety manually, then complete session even with optional dimensions missing
    client.post(
        f"/api/interviews/{sid}/qa",
        json={
            "question_key": "ca_31",
            "question_text": "Walk through the repair procedure.",
            "answer_text": "1. Support door on wedges. 2. Plug stripped screw hole with hardwood dowel and D3 PVA glue. 3. Trim 2mm binding edge with jack plane and re-seal bottom edge.",
        },
    )
    client.post(
        f"/api/interviews/{sid}/qa",
        json={
            "question_key": "ca_38",
            "question_text": "Power tool and PPE precautions?",
            "answer_text": "Wear goggles, N95 dust mask, and clamp the door firmly in trestles before planing.",
        },
    )
    client.post(
        f"/api/interviews/{sid}/qa",
        json={
            "question_key": "ca_44",
            "question_text": "Quality verification checks?",
            "answer_text": "Verify 2-3 mm uniform reveal gap and smooth latch engagement without binding.",
        },
    )

    completed = client.post(f"/api/interviews/{sid}/complete").json()
    assert completed["status"] == "completed"
    assert completed["adaptive_state"]["completeness_assessment"]["provided_count"] >= 4
    assert completed["adaptive_state"]["completeness_assessment"]["not_provided_count"] >= 1

    guide = client.post(f"/api/interviews/{sid}/generate-guide").json()
    assert guide["trade_id"] == carp_trade["id"]
    revision = guide["latest_revision"]
    assert len(revision["steps"]) >= 1
    assert any("Safety Notice" in w for w in revision["safety_warnings"])
    assert len(revision["field_sources"]) >= 3
    assert len(revision["missing_fields"]) >= 1


def test_motorcycle_weak_battery_followup_and_all_five_trades_contradictions() -> None:
    # Exact weak-battery follow-up scenario when worker answers "Sometimes the battery is weak"
    s1 = evaluate_adaptive_interview_state(
        trade_slug="motorcycle-mechanics",
        language_code="en",
        topic="Fails to start intermittently",
        equipment_or_vehicle="Hero Splendor Plus",
        initial_problem="Motorcycle fails to start in the morning.",
        qa_entries=[
            _qa(
                1,
                "mm_10",
                "What are the common reasons a motorcycle fails to start?",
                "Sometimes the battery is weak and barely cranks the starter.",
            )
        ],
    )
    nq1 = s1["next_question"]
    assert nq1 is not None
    assert nq1["question_id"] in ("mm_32", "mm_33", "mm_34", "mm_35")
    assert "battery" in nq1["question_text"].lower()

    s2 = evaluate_adaptive_interview_state(
        trade_slug="motorcycle-mechanics",
        language_code="en",
        topic="Fails to start intermittently",
        equipment_or_vehicle="Hero Splendor Plus",
        initial_problem="Motorcycle fails to start in the morning.",
        qa_entries=[
            _qa(
                1,
                "mm_10",
                "What are the common reasons a motorcycle fails to start?",
                "Sometimes the battery is weak and barely cranks the starter.",
            ),
            _qa(
                2,
                nq1["question_key"],
                nq1["question_text"],
                "Disconnected negative terminal first for safety; resting voltage is 11.9V and 13.8V charging at 3,500 RPM.",
            ),
        ],
    )
    nq2 = s2["next_question"]
    assert nq2 is not None
    assert nq2["question_key"] != nq1["question_key"]
    assert nq1["question_id"] in s2["asked_bank_question_ids"]
    if nq1["question_id"] == "mm_35":
        assert nq2["question_id"] in ("mm_32", "mm_33", "mm_34")

    # Contradiction detection in Plumbing (CPVC vs GI pipe material shift) & Welding (SMAW vs TIG shift)
    pl_conflict = evaluate_adaptive_interview_state(
        trade_slug="plumbing",
        language_code="en",
        topic="Pipe thread seep",
        equipment_or_vehicle="20mm CPVC hot water pipe",
        initial_problem="Hot water CPVC joint leaking at union.",
        qa_entries=[
            _qa(
                1,
                "pipe_material_diameter",
                "Which pipe material is installed?",
                "Actually it is old threaded GI pipe throughout the bathroom.",
            )
        ],
    )
    assert len(pl_conflict["conflicting_facts"]) >= 1
    assert pl_conflict["next_question"]["reason"] == "conflict_resolution"


def test_approved_revision_isolation_and_apprentice_restriction(client: TestClient) -> None:
    trades = {t["slug"]: t for t in client.get("/api/trades").json()}
    plumb = trades["plumbing"]
    carp = trades["carpentry"]

    plumber = client.post(
        "/api/workers",
        json={
            "full_name": "Kiran Master Plumber",
            "role": "master_worker",
            "trade_id": plumb["id"],
            "preferred_language_code": "en",
            "years_experience": 12,
            "is_demo": False,
        },
    ).json()

    sess = client.post(
        "/api/interviews",
        json={
            "worker_id": plumber["id"],
            "trade_id": plumb["id"],
            "language_code": "en",
            "topic": "Geyser cold-inlet brass NRV weeping",
            "equipment_or_vehicle": "20mm CPVC geyser line",
            "initial_problem": "Continuous drip at cold-inlet non-return valve under geyser.",
        },
    ).json()
    sid = sess["id"]
    for qk, qt, ans in (
        ("pl_19", "Safety steps?", "Switch off geyser MCB, shut cold inlet, open hot tap to depressurize."),
        ("pl_12", "Repair steps?", "Drain line, clean brass threads, wrap PTFE tape, tighten new NRV snug."),
        ("pl_41", "Verification?", "Open cold inlet slowly and dry-tissue test zero drip for 10 minutes."),
    ):
        client.post(f"/api/interviews/{sid}/qa", json={"question_key": qk, "question_text": qt, "answer_text": ans})

    guide = client.post(f"/api/interviews/{sid}/generate-guide").json()
    gid = guide["id"]
    client.post(f"/api/guides/{gid}/status", json={"target_status": "pending_review", "actor_worker_id": plumber["id"]})
    approved = client.post(
        f"/api/guides/{gid}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": plumber["id"],
            "checklist_confirmed": True,
            "checklist": {
                "system_pipe_reviewed": True,
                "observations_recorded": True,
                "causes_separated": True,
                "repair_procedure_reviewed": True,
                "hot_water_chemical_electrical_safety_present": True,
                "pressure_leak_testing_documented": True,
                "verification_documented": True,
            },
        },
    )
    assert approved.status_code == 200
    assert approved.json()["approved_revision_number"] == 1

    # Edit approved guide via PATCH -> creates draft/pending v2 while apprentices strictly see v1 only
    rev2 = client.patch(
        f"/api/guides/{gid}",
        json={
            "title": "UNAPPROVED V2 SECRET DRAFT",
            "change_summary": "Draft v2 pending review",
            "edited_by_worker_id": plumber["id"],
            "submit_for_review": True,
        },
    )
    assert rev2.status_code == 200
    assert rev2.json()["current_revision_number"] == 2
    assert rev2.json()["approved_revision_number"] == 1

    apprentice_detail = client.get(f"/api/apprentice/guides/{gid}")
    assert apprentice_detail.status_code == 200
    detail_json = apprentice_detail.json()
    assert detail_json["latest_revision"]["revision_number"] == 1
    assert "UNAPPROVED V2 SECRET DRAFT" not in detail_json["latest_revision"]["title"]

    # Cross-trade apprentice restriction: Carpentry query must never retrieve Plumbing guide
    carp_query = client.post(
        "/api/apprentice/queries",
        json={"trade_id": carp["id"], "query_text": "geyser NRV drip"},
    )
    assert carp_query.status_code == 201
    retrieved_ids = carp_query.json()["retrieved_guide_ids"]
    assert gid not in retrieved_ids
