"""Phase 5 tests for deterministic guide generation, checklists, revision protection, and apprentice access."""

from fastapi.testclient import TestClient

from app.db.session import reset_db_manager
from app.main import create_app
from tests.conftest import auth_login


def _full_moto_checklist() -> dict[str, bool]:
    return {
        "problem_accurate": True,
        "vehicle_info_correct": True,
        "observations_recorded": True,
        "causes_separated": True,
        "procedure_reviewed": True,
        "safety_present": True,
        "verification_documented": True,
    }


def _full_elec_checklist() -> dict[str, bool]:
    return {
        "equipment_circuit_reviewed": True,
        "observations_accurate": True,
        "causes_separated": True,
        "no_live_circuit_instructions": True,
        "safety_warnings_correct": True,
        "qualified_electrician_review": True,
        "verification_documented": True,
    }


def test_motorcycle_guide_generation_preserves_provenance_missing_fields_and_separates_causes(
    client: TestClient,
) -> None:
    moto = client.get("/api/trades/motorcycle-mechanics").json()
    workshop = client.post(
        "/api/workshops",
        json={"name": "Warangal Two-Wheeler Works", "city": "Warangal", "state": "Telangana", "trade_id": moto["id"]},
    ).json()
    master = client.post(
        "/api/workers",
        json={
            "full_name": "Narsimha Reddy",
            "role": "master_mechanic",
            "trade_id": moto["id"],
            "workshop_id": workshop["id"],
            "preferred_language_code": "te",
            "years_experience": 24,
        },
    ).json()

    session = client.post(
        "/api/interviews",
        json={
            "worker_id": master["id"],
            "trade_id": moto["id"],
            "language_code": "te",
            "topic": "Rear wheel rattle on Hero Splendor 125",
            "equipment_or_vehicle": "Hero Splendor 125",
            "initial_problem": "Rattling noise from rear wheel during acceleration above 35 km/h.",
        },
    ).json()

    client.post(
        f"/api/interviews/{session['id']}/qa",
        json={
            "question_key": "diagnostic_observations",
            "question_text": "What physical checks were observed?",
            "answer_text": "Rear chain slack measured 45 mm instead of 25 mm.",
        },
    )
    client.post(
        f"/api/interviews/{session['id']}/qa",
        json={
            "question_key": "possible_causes",
            "question_text": "What possible causes do you suspect?",
            "answer_text": "Maybe sprocket damper rubber is worn.",
        },
    )
    # Intentionally leave tools, repair_steps, safety_precautions, verification missing
    guide = client.post(f"/api/interviews/{session['id']}/generate-guide").json()

    assert guide["status"] == "draft"
    assert guide["author_name"] == "Narsimha Reddy"
    assert guide["workshop_name"] == "Warangal Two-Wheeler Works"
    assert "Hero Splendor 125" in guide["latest_revision"]["equipment_details"]
    assert "rear wheel" in guide["latest_revision"]["circuit_or_location"].lower()
    # Never turns suspected cause into confirmed finding
    assert len(guide["latest_revision"]["possible_causes"]) == 1
    assert guide["latest_revision"]["confirmed_findings"] == []
    # Never invents missing tools or repair steps
    assert guide["latest_revision"]["tools_required"] == []
    assert guide["latest_revision"]["steps"] == []
    assert "repair_steps" in guide["latest_revision"]["missing_fields"]
    assert "tools_and_equipment" in guide["latest_revision"]["missing_fields"]
    # Traceability and original transcript preserved
    assert "diagnostic_observations" in guide["latest_revision"]["field_sources"]
    assert "Q1" in guide["latest_revision"]["field_sources"]["diagnostic_observations"]
    assert "45 mm" in (guide["source_transcript_text"] or "")


def test_electrician_guide_generation_and_qualified_review_authorization(
    client: TestClient,
) -> None:
    elec = client.get("/api/trades/electrical-work").json()
    moto = client.get("/api/trades/motorcycle-mechanics").json()

    master_mech = client.post(
        "/api/workers",
        json={
            "full_name": "Raju Mechanic",
            "role": "master_mechanic",
            "trade_id": moto["id"],
            "preferred_language_code": "en",
            "years_experience": 15,
        },
    ).json()
    apprentice = client.post(
        "/api/workers",
        json={
            "full_name": "Kiran Apprentice",
            "role": "apprentice_electrician",
            "trade_id": elec["id"],
            "preferred_language_code": "en",
            "years_experience": 1,
        },
    ).json()
    auth_login(client, "reviewer_elec", "KR-ELEC-2026")
    senior_elec = client.post(
        "/api/workers",
        json={
            "full_name": "Subhash Iyer",
            "role": "experienced_electrician",
            "trade_id": elec["id"],
            "preferred_language_code": "en",
            "years_experience": 18,
        },
    ).json()

    session = client.post(
        "/api/interviews",
        json={
            "worker_id": senior_elec["id"],
            "trade_id": elec["id"],
            "language_code": "en",
            "topic": "Kitchen 16A socket sparks when plug inserted",
            "equipment_or_vehicle": "16A Wall Socket",
            "initial_problem": "Kitchen wall outlet socket sparks when a plug is inserted.",
        },
    ).json()
    client.post(
        f"/api/interviews/{session['id']}/qa",
        json={
            "question_key": "diagnostic_history",
            "question_text": "Prior breaker checks?",
            "answer_text": "16A MCB tripped twice last week.",
        },
    )
    guide = client.post(f"/api/interviews/{session['id']}/generate-guide").json()

    assert guide["latest_revision"]["circuit_or_location"] == "kitchen"
    assert len(guide["latest_revision"]["diagnostic_history"]) == 1
    assert any("CRITICAL ELECTRICAL HAZARD" in w for w in guide["latest_revision"]["safety_warnings"])

    # Move to pending_review
    client.post(
        f"/api/guides/{guide['id']}/status",
        json={"target_status": "pending_review", "actor_worker_id": senior_elec["id"]},
    )

    # Apprentice cannot approve
    r_apprentice = client.post(
        f"/api/guides/{guide['id']}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": apprentice["id"],
            "qualified_electrical_review": True,
            "checklist": _full_elec_checklist(),
        },
    )
    assert r_apprentice.status_code == 403

    # Master mechanic cannot approve electrician guide
    r_mech = client.post(
        f"/api/guides/{guide['id']}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": master_mech["id"],
            "qualified_electrical_review": True,
            "checklist": _full_elec_checklist(),
        },
    )
    assert r_mech.status_code == 403

    # Incomplete checklist rejected with 422 (signed in as qualified Electrician Reviewer)
    auth_login(client, "reviewer_elec", "KR-ELEC-2026")
    incomplete_checklist = _full_elec_checklist()
    incomplete_checklist["no_live_circuit_instructions"] = False
    r_incomplete = client.post(
        f"/api/guides/{guide['id']}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": senior_elec["id"],
            "qualified_electrical_review": True,
            "checklist": incomplete_checklist,
        },
    )
    assert r_incomplete.status_code == 422

    # Qualified electrician with full checklist succeeds
    r_ok = client.post(
        f"/api/guides/{guide['id']}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": senior_elec["id"],
            "qualified_electrical_review": True,
            "checklist_confirmed": True,
            "checklist": _full_elec_checklist(),
            "notes": "Verified dead-circuit procedure.",
        },
    )
    assert r_ok.status_code == 200
    approved = r_ok.json()
    assert approved["status"] == "approved"
    assert approved["latest_revision"]["reviewer_name_snapshot"] == "Subhash Iyer"
    assert approved["latest_revision"]["reviewer_role_snapshot"] == "experienced_electrician"


def test_apprentice_access_control_excludes_draft_pending_archived_and_demo_and_persists_restarts(
    make_test_settings,
) -> None:
    settings = make_test_settings(db_name="phase5_persist.db", seed_demo_data=True)
    reset_db_manager()
    app1 = create_app(settings)

    with TestClient(app1) as c1:
        auth_login(c1, "master_moto", settings.demo_master_pin)
        moto = c1.get("/api/trades/motorcycle-mechanics").json()
        master = c1.post(
            "/api/workers",
            json={
                "full_name": "Mohan Sharma",
                "role": "master_mechanic",
                "trade_id": moto["id"],
                "preferred_language_code": "hi",
                "years_experience": 17,
            },
        ).json()

        guide = c1.post(
            "/api/guides",
            json={
                "title": "Spark Plug Gap & Electrode Inspection",
                "summary": "Verified 100cc spark plug servicing.",
                "equipment_details": "Hero Splendor 100cc",
                "trade_id": moto["id"],
                "author_worker_id": master["id"],
                "language_code": "en",
                "origin_type": "verified_capture",
            },
        ).json()
        gid = guide["id"]

        # Draft blocked
        assert c1.get(f"/api/apprentice/guides/{gid}").status_code == 403

        # Pending review (never approved) blocked
        c1.post(
            f"/api/guides/{gid}/status",
            json={"target_status": "pending_review", "actor_worker_id": master["id"]},
        )
        assert c1.get(f"/api/apprentice/guides/{gid}").status_code == 403

        # Approve rev 1
        c1.post(
            f"/api/guides/{gid}/status",
            json={
                "target_status": "approved",
                "actor_worker_id": master["id"],
                "checklist_confirmed": True,
                "checklist": _full_moto_checklist(),
            },
        )
        assert c1.get(f"/api/apprentice/guides/{gid}").status_code == 200

        # Edit approved guide -> rev 2 pending_review, rev 1 preserved for apprentice
        c1.patch(
            f"/api/guides/{gid}",
            json={
                "title": "PENDING TITLE SHOULD NOT LEAK TO APPRENTICE",
                "change_summary": "Updated torque note",
                "edited_by_worker_id": master["id"],
            },
        )
        apprentice_view = c1.get(f"/api/apprentice/guides/{gid}").json()
        assert apprentice_view["title"] == "Spark Plug Gap & Electrode Inspection"
        assert apprentice_view["latest_revision"]["revision_number"] == 1

    # Restart app and verify revision, approval logs, and apprentice access persist
    reset_db_manager()
    app2 = create_app(settings)
    with TestClient(app2) as c2:
        auth_login(c2, "master_moto", settings.demo_master_pin)
        revs = c2.get(f"/api/guides/{gid}/revisions").json()
        assert len(revs) == 2
        assert revs[1]["parent_revision_number"] == 1
        assert revs[1]["approval_status_at_revision"] == "pending_review"
        logs = c2.get(f"/api/guides/{gid}/approval-logs").json()
        assert len(logs) >= 3

        # Archive guide -> immediately blocked from apprentices
        c2.post(
            f"/api/guides/{gid}/status",
            json={"target_status": "archived", "actor_worker_id": master["id"]},
        )
        assert c2.get(f"/api/apprentice/guides/{gid}").status_code == 403
        assert all(g["id"] != gid for g in c2.get("/api/apprentice/guides").json())
