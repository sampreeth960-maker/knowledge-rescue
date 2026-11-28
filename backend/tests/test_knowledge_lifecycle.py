"""Tests for knowledge guide lifecycle, revisions, demo separation, and apprentice access."""

from fastapi.testclient import TestClient

from tests.conftest import auth_login


def _create_master_and_trade(client: TestClient) -> tuple[int, int]:
    trade = client.get("/api/trades/motorcycle-mechanics").json()
    worker_resp = client.post(
        "/api/workers",
        json={
            "full_name": "Harish Verma",
            "role": "master_mechanic",
            "trade_id": trade["id"],
            "preferred_language_code": "hi",
            "years_experience": 20,
            "is_demo": False,
        },
    )
    assert worker_resp.status_code == 201
    return trade["id"], worker_resp.json()["id"]


def test_guide_lifecycle_apprentice_access_and_revision_preservation(
    client: TestClient,
) -> None:
    trade_id, worker_id = _create_master_and_trade(client)

    # 1. Create verified guide (starts as draft)
    create_resp = client.post(
        "/api/guides",
        json={
            "title": "Drum Brake Shoe Replacement & Free-Play Setup",
            "summary": "Verified workshop procedure for rear drum brake servicing.",
            "trade_id": trade_id,
            "author_worker_id": worker_id,
            "language_code": "en",
            "origin_type": "verified_capture",
            "symptoms": ["Squeaking noise on braking", "Spongy rear brake pedal"],
            "tools_required": ["14mm spanner", "17mm axle wrench", "Wire brush"],
            "safety_warnings": ["Never apply grease to brake lining surface"],
            "steps": [
                {
                    "step_number": 1,
                    "instruction": "Remove rear axle nut and inspect drum hub lining.",
                    "check_point": "Check for deep grooves inside drum.",
                }
            ],
        },
    )
    assert create_resp.status_code == 201
    guide = create_resp.json()
    guide_id = guide["id"]
    assert guide["status"] == "draft"
    assert guide["origin_type"] == "verified_capture"
    assert guide["is_demo"] is False
    assert guide["current_revision_number"] == 1
    assert guide["approved_revision_number"] is None

    # 2. Draft guide must NOT be exposed to apprentices
    apprentice_list = client.get("/api/apprentice/guides").json()
    assert all(g["id"] != guide_id for g in apprentice_list)
    apprentice_get_draft = client.get(f"/api/apprentice/guides/{guide_id}")
    assert apprentice_get_draft.status_code == 403

    # 3. Invalid direct transition draft -> approved must fail with 409
    bad_transition = client.post(
        f"/api/guides/{guide_id}/status",
        json={"target_status": "approved", "actor_worker_id": worker_id},
    )
    assert bad_transition.status_code == 409

    # 4. Transition draft -> pending_review (still blocked from apprentice)
    pending_resp = client.post(
        f"/api/guides/{guide_id}/status",
        json={
            "target_status": "pending_review",
            "actor_worker_id": worker_id,
            "notes": "Submitted after workshop verification",
        },
    )
    assert pending_resp.status_code == 200
    assert pending_resp.json()["status"] == "pending_review"
    assert client.get(f"/api/apprentice/guides/{guide_id}").status_code == 403

    # 5. Approve guide -> accessible to apprentice
    approve_resp = client.post(
        f"/api/guides/{guide_id}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": worker_id,
            "notes": "Approved by senior mechanic",
        },
    )
    assert approve_resp.status_code == 200
    approved = approve_resp.json()
    assert approved["status"] == "approved"
    assert approved["approved_revision_number"] == 1

    apprentice_get_approved = client.get(f"/api/apprentice/guides/{guide_id}")
    assert apprentice_get_approved.status_code == 200
    assert apprentice_get_approved.json()["approved_revision"]["revision_number"] == 1

    # 6. Editing an approved guide creates revision 2 (pending_review) without overwriting revision 1
    edit_resp = client.patch(
        f"/api/guides/{guide_id}",
        json={
            "title": "Drum Brake Shoe & Cam Lever Servicing",
            "change_summary": "Added cam lever lubrication caution",
            "edited_by_worker_id": worker_id,
        },
    )
    assert edit_resp.status_code == 200
    edited = edit_resp.json()
    assert edited["current_revision_number"] == 2
    assert edited["approved_revision_number"] == 1
    assert edited["status"] == "pending_review"
    assert edited["approved_revision"]["title"] == "Drum Brake Shoe Replacement & Free-Play Setup"
    assert edited["latest_revision"]["title"] == "Drum Brake Shoe & Cam Lever Servicing"
    assert edited["latest_revision"]["parent_revision_number"] == 1

    revisions = client.get(f"/api/guides/{guide_id}/revisions").json()
    assert len(revisions) == 2
    assert revisions[0]["revision_number"] == 1
    assert revisions[0]["is_published_snapshot"] is True
    assert revisions[0]["title"] == "Drum Brake Shoe Replacement & Free-Play Setup"
    assert revisions[1]["revision_number"] == 2
    assert revisions[1]["parent_revision_number"] == 1
    assert revisions[1]["approval_status_at_revision"] == "pending_review"
    assert revisions[1]["is_published_snapshot"] is False

    # Previous approved revision 1 remains available to apprentices without exposing pending revision 2
    apprentice_during_pending = client.get(f"/api/apprentice/guides/{guide_id}").json()
    assert apprentice_during_pending["title"] == "Drum Brake Shoe Replacement & Free-Play Setup"
    assert apprentice_during_pending["latest_revision"]["revision_number"] == 1

    # 7. Apprentice query only matches verified approved guides
    query_resp = client.post(
        "/api/apprentice/queries",
        json={
            "trade_id": trade_id,
            "language_code": "en",
            "query_text": "drum brake shoe",
        },
    )
    assert query_resp.status_code == 201
    matched_id = query_resp.json()["matched_guide_id"]
    assert matched_id == guide_id
    matched_guide = client.get(f"/api/apprentice/guides/{matched_id}").json()
    assert matched_guide["status"] == "approved"


def test_demo_vs_verified_filtering(client: TestClient) -> None:
    demo_only = client.get("/api/guides?origin_type=demo_sample").json()
    assert len(demo_only) >= 1
    assert all(g["is_demo"] is True for g in demo_only)

    # Demonstration guides must never be returned by apprentice knowledge endpoints
    apprentice_list = client.get("/api/apprentice/guides").json()
    assert all(g["is_demo"] is False and g["origin_type"] == "verified_capture" for g in apprentice_list)
    demo_id = demo_only[0]["id"]
    assert client.get(f"/api/apprentice/guides/{demo_id}").status_code == 403


def test_electrician_requires_qualified_review_and_refusal_when_unmatched(
    client: TestClient,
) -> None:
    elec_trade = client.get("/api/trades/electrical-work").json()
    auth_login(client, "reviewer_elec", "KR-ELEC-2026")
    elec_worker = client.post(
        "/api/workers",
        json={
            "full_name": "Karthik Subramanian",
            "role": "experienced_electrician",
            "trade_id": elec_trade["id"],
            "preferred_language_code": "ta",
            "years_experience": 14,
            "is_demo": False,
        },
    ).json()
    auth_login(client, "master_moto", "KR-MOTO-2026")

    guide = client.post(
        "/api/guides",
        json={
            "title": "Submersible Starter Capacitor Replacement",
            "summary": "Verified single-phase starter box capacitor check.",
            "equipment_details": "230V Borewell DOL Starter",
            "trade_id": elec_trade["id"],
            "author_worker_id": elec_worker["id"],
            "language_code": "en",
            "origin_type": "verified_capture",
        },
    ).json()

    client.post(
        f"/api/guides/{guide['id']}/status",
        json={"target_status": "pending_review", "actor_worker_id": elec_worker["id"]},
    )

    unqualified = client.post(
        f"/api/guides/{guide['id']}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": elec_worker["id"],
            "qualified_electrical_review": False,
        },
    )
    assert unqualified.status_code == 403

    auth_login(client, "reviewer_elec", "KR-ELEC-2026")
    qualified = client.post(
        f"/api/guides/{guide['id']}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": elec_worker["id"],
            "qualified_electrical_review": True,
            "checklist_confirmed": True,
        },
    )
    assert qualified.status_code == 200
    assert qualified.json()["status"] == "approved"

    unmatched_query = client.post(
        "/api/apprentice/queries",
        json={
            "trade_id": elec_trade["id"],
            "language_code": "en",
            "query_text": "transformer oil dielectric breakdown voltage",
        },
    )
    assert unmatched_query.status_code == 201
    assert unmatched_query.json()["matched_guide_id"] is None
    assert "Refusal" in unmatched_query.json()["response_summary"]
    assert "energized circuits" in unmatched_query.json()["response_summary"]


def test_guide_detail_draft_pending_approved_and_missing_404(client: TestClient) -> None:
    """Verify Guide detail works across draft, pending_review, approved states and returns 404 for nonexistent IDs."""
    moto = client.get("/api/trades/motorcycle-mechanics").json()
    workers = client.get("/api/workers").json()
    master_id = next(w["id"] for w in workers if "apprentice" not in w["role"])

    draft = client.post(
        "/api/guides",
        json={
            "title": "Tappet Noise Clearance Verification",
            "summary": "Cold engine valve clearance check.",
            "equipment_details": "125cc Commuter",
            "trade_id": moto["id"],
            "author_worker_id": master_id,
            "origin_type": "verified_capture",
        },
    )
    assert draft.status_code == 201
    gid = draft.json()["id"]

    # Draft
    r_draft = client.get(f"/api/guides/{gid}")
    assert r_draft.status_code == 200
    assert r_draft.json()["status"] == "draft"
    assert len(client.get(f"/api/guides/{gid}/revisions").json()) == 1

    # Pending review
    client.post(f"/api/guides/{gid}/status", json={"target_status": "pending_review", "actor_worker_id": master_id})
    r_pending = client.get(f"/api/guides/{gid}")
    assert r_pending.status_code == 200
    assert r_pending.json()["status"] == "pending_review"

    # Approved
    client.post(
        f"/api/guides/{gid}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": master_id,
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
    )
    r_approved = client.get(f"/api/guides/{gid}")
    assert r_approved.status_code == 200
    assert r_approved.json()["status"] == "approved"
    assert r_approved.json()["approved_revision_number"] == 1

    # Nonexistent IDs -> clean 404, never 500
    missing_master = client.get("/api/guides/999999")
    assert missing_master.status_code == 404
    assert missing_master.json()["error"]["code"] == "not_found"

    missing_appr = client.get("/api/apprentice/guides/999999")
    assert missing_appr.status_code == 404
    assert missing_appr.json()["error"]["code"] == "not_found"


def test_approval_mandatory_vs_optional_checklist_and_error_preserves_status(
    client: TestClient,
) -> None:
    """Verify mandatory vs optional checklist items, error status preservation, and explicit Return to Draft."""
    moto_trade = client.get("/api/trades/motorcycle-mechanics").json()
    workers = client.get("/api/workers").json()
    master_id = next(w["id"] for w in workers if "apprentice" not in w["role"])

    created = client.post(
        "/api/guides",
        json={
            "trade_id": moto_trade["id"],
            "language_code": "en",
            "title": "Cold-start misfire guide",
            "summary": "Diagnostic checklist for cold-start misfire.",
            "equipment_details": "125cc commuter bike",
            "problem_description": "Engine misfires on cold start.",
            "safety_warnings": ["Turn off fuel tap before opening lines."],
            "steps": [{"step_number": 1, "title": "Inspect spark plug", "instruction": "Check gap."}],
            "author_worker_id": master_id,
            "origin_type": "verified_capture",
            "is_demo": False,
        },
    ).json()
    gid = created["id"]

    # Transition Draft -> Pending Review
    r_pending = client.post(
        f"/api/guides/{gid}/status",
        json={"target_status": "pending_review", "actor_worker_id": master_id},
    )
    assert r_pending.status_code == 200
    assert r_pending.json()["status"] == "pending_review"

    # Failed approval (missing mandatory safety_present) -> 422, status remains pending_review (NOT draft)
    r_bad = client.post(
        f"/api/guides/{gid}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": master_id,
            "checklist_confirmed": False,
            "checklist": {
                "problem_accurate": True,
                "vehicle_info_correct": True,
                "observations_recorded": True,
                "causes_separated": True,
                "procedure_reviewed": True,
                "safety_present": False,
                "verification_documented": False,
            },
        },
    )
    assert r_bad.status_code == 422
    after_fail = client.get(f"/api/guides/{gid}").json()
    assert after_fail["status"] == "pending_review"
    assert len(client.get(f"/api/guides/{gid}/revisions").json()) == 1

    # Explicit Return to Draft works when requested, then back to pending_review
    r_draft = client.post(
        f"/api/guides/{gid}/status",
        json={"target_status": "draft", "actor_worker_id": master_id, "notes": "Needs extra detail"},
    )
    assert r_draft.status_code == 200
    assert r_draft.json()["status"] == "draft"
    client.post(
        f"/api/guides/{gid}/status",
        json={"target_status": "pending_review", "actor_worker_id": master_id},
    )

    # All 6 mandatory items checked with optional verification_documented=False -> 200 Approved
    r_ok = client.post(
        f"/api/guides/{gid}/status",
        json={
            "target_status": "approved",
            "checklist_confirmed": True,
            "notes": "Verified core safety and repair steps.",
            "checklist": {
                "problem_accurate": True,
                "vehicle_info_correct": True,
                "observations_recorded": True,
                "causes_separated": True,
                "procedure_reviewed": True,
                "safety_present": True,
                "verification_documented": False,
            },
        },
    )
    assert r_ok.status_code == 200
    approved = r_ok.json()
    assert approved["status"] == "approved"
    assert approved["approved_by_worker_id"] == master_id
    assert approved["approved_at"] is not None
    assert approved["approved_revision_number"] == 1
    assert len(client.get(f"/api/guides/{gid}/revisions").json()) == 1

    # Approved guide becomes visible to Apprentice View
    appr_guides = client.get(f"/api/apprentice/guides?trade_id={moto_trade['id']}").json()
    assert any(g["id"] == gid for g in appr_guides)

