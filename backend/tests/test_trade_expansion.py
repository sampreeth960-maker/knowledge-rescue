"""Phase 9/Trade-Expansion tests: worker-derived interview trades + Carpentry, Plumbing, and Welding E2E."""

import hashlib
from io import BytesIO
import sqlite3

from fastapi.testclient import TestClient
from pypdf import PdfReader
import pytest

from app.core.auth import login_rate_limiter
from app.core.config import Settings
from app.db.init_db import init_database
from app.db.session import DatabaseManager, get_db_manager, reset_db_manager
from app.main import create_app
from tests.conftest import auth_login


def _checklist_for_trade(slug: str) -> dict[str, bool]:
    checklists = {
        "carpentry": {
            "work_wood_dimensions_reviewed": True,
            "joint_construction_checked": True,
            "observations_recorded": True,
            "causes_separated": True,
            "procedure_finishing_reviewed": True,
            "power_tool_dust_ppe_present": True,
            "verification_documented": True,
        },
        "plumbing": {
            "system_pipe_reviewed": True,
            "observations_recorded": True,
            "causes_separated": True,
            "repair_procedure_reviewed": True,
            "hot_water_chemical_electrical_safety_present": True,
            "pressure_leak_testing_documented": True,
            "verification_documented": True,
        },
        "welding": {
            "material_thickness_position_reviewed": True,
            "process_filler_reviewed": True,
            "observations_recorded": True,
            "causes_separated": True,
            "arc_fire_fume_cylinder_safety_present": True,
            "procedure_finishing_reviewed": True,
            "verification_documented": True,
        },
    }
    return checklists[slug]


def test_all_five_trades_active_and_legacy_db_upgrades_planned_trades(make_test_settings) -> None:
    """Fresh boot and existing SQLite upgrade both expose all 5 operational trades."""
    login_rate_limiter.reset_all()
    settings = make_test_settings(db_name="legacy_trade_upgrade.db", seed_demo_data=False)
    db_file = settings.database_url.removeprefix("sqlite:///")

    # Simulate an older DB where plumbing/carpentry/welding were inactive/planned
    mgr1 = DatabaseManager(settings)
    init_database(mgr1, settings)
    mgr1.dispose()

    conn = sqlite3.connect(db_file)
    conn.execute(
        "UPDATE trade_categories SET is_active = 0, pilot_status = 'planned' "
        "WHERE slug IN ('plumbing', 'carpentry', 'welding')"
    )
    conn.commit()
    conn.close()

    reset_db_manager()
    app = create_app(settings)
    with TestClient(app) as c:
        trades = c.get("/api/trades").json()
        by_slug = {t["slug"]: t for t in trades}
        for slug in ("motorcycle-mechanics", "electrical-work", "carpentry", "plumbing", "welding"):
            assert by_slug[slug]["is_active"] is True
            assert by_slug[slug]["pilot_status"] != "planned"
            assert len(by_slug[slug]["default_prompts"]) >= 4
    reset_db_manager()


def test_single_master_can_run_interviews_across_all_five_trades_and_migrate_rajesh_sharma(
    make_test_settings,
) -> None:
    """Single Master can document all 5 trades independently while legacy Rajesh Sharma demo label is isolated cleanly."""
    login_rate_limiter.reset_all()
    settings = make_test_settings(db_name="multi_trade_master.db", seed_demo_data=False)
    mgr = DatabaseManager(settings)
    init_database(mgr, settings)

    # Simulate an existing Round 2 DB with seeded 'Rajesh Sharma (Master Mechanic)' demo_master & a historical interview
    with mgr.create_session() as db:
        from app.models.interview import InterviewSession
        from app.models.trade import TradeCategory
        from app.models.worker import WorkerProfile

        moto_row = db.query(TradeCategory).filter(TradeCategory.slug == "motorcycle-mechanics").one()
        legacy_master = WorkerProfile(
            username="demo_master",
            pin_hash="pbkdf2_sha256$salt$deadbeef",
            full_name="Rajesh Sharma (Master Mechanic)",
            role="master_mechanic",
            trade_id=moto_row.id,
            preferred_language_code="en",
            years_experience=18,
            is_demo=True,
            is_active=True,
        )
        db.add(legacy_master)
        db.flush()
        hist = InterviewSession(
            worker_id=legacy_master.id,
            trade_id=moto_row.id,
            language_code="en",
            topic="Historical Cold-Start Misfire",
            equipment_or_vehicle="Hero Splendor",
            initial_problem="Historical cold start issue.",
            status="in_progress",
            capture_mode="text_fallback",
            is_demo=False,
        )
        db.add(hist)
        db.commit()
    mgr.dispose()

    reset_db_manager()
    app = create_app(settings)
    with TestClient(app) as client:
        # Login via Round 2 / PIN auth check -> legacy 'Rajesh Sharma' demo label isolated, historical interview intact!
        with get_db_manager(settings).create_session() as db:
            from app.models.worker import WorkerProfile

            w = db.query(WorkerProfile).filter(WorkerProfile.username == "demo_master").one()
            assert "rajesh sharma" not in w.full_name.lower()

        from app.core.auth import AuthPrincipal, create_session_token
        from app.models.worker import WorkerProfile as WP

        with get_db_manager(settings).create_session() as db:
            dm = db.query(WP).filter(WP.username == "demo_master").one()
            token = create_session_token(
                AuthPrincipal(
                    worker_id=dm.id,
                    username="demo_master",
                    full_name=dm.full_name,
                    worker_role="master_mechanic",
                    auth_role="master_mechanic",
                    trade_id=dm.trade_id,
                    trade_slug="motorcycle-mechanics",
                    is_demo=True,
                ),
                settings,
            )
        client.headers["Authorization"] = f"Bearer {token}"

        # Historical interview remains accessible cleanly
        history = client.get("/api/interviews").json()
        assert any(item["topic"] == "Historical Cold-Start Misfire" for item in history)

        trades = {t["slug"]: t for t in client.get("/api/trades").json()}
        five_slugs = [
            "motorcycle-mechanics",
            "electrical-work",
            "carpentry",
            "plumbing",
            "welding",
        ]
        master_display = "Venkat Rao"
        created_by_slug = {}

        # Same Master Name conducts interviews across all 5 trades independently
        for slug in five_slugs:
            t = trades[slug]
            sess = client.post(
                "/api/interviews",
                json={
                    "master_name": master_display,
                    "trade_id": t["id"],
                    "language_code": "en",
                    "topic": f"{t['name']} workshop diagnostic checklist",
                    "equipment_or_vehicle": f"{slug} unit",
                    "initial_problem": f"Field fault observed during {t['name']} operation.",
                },
            )
            assert sess.status_code == 201, f"Failed creating interview for {slug}: {sess.text}"
            body = sess.json()
            assert body["trade_id"] == t["id"]
            assert body["master_name"] == master_display
            assert body["adaptive_state"]["trade_slug"] == slug
            assert body["adaptive_state"]["next_question"] is not None
            created_by_slug[slug] = body

        # Distinct trade-specific question banks are loaded per session
        first_questions = {slug: body["adaptive_state"]["next_question"]["question_text"] for slug, body in created_by_slug.items()}
        assert len(set(first_questions.values())) == 5

        # Complete -> generate guide -> verify master_name provenance & trade assignment & electrical approval lock
        for slug, body in created_by_slug.items():
            q = body["adaptive_state"]["next_question"]
            client.post(
                f"/api/interviews/{body['id']}/qa",
                json={
                    "question_key": q["question_key"],
                    "question_text": q["question_text"],
                    "answer_text": f"Verified field observation for {slug}.",
                },
            )
            guide = client.post(f"/api/interviews/{body['id']}/generate-guide").json()
            assert guide["trade_id"] == trades[slug]["id"]
            assert guide["author_name"] == master_display

            # Electrical guide approval remains blocked for Master Mechanic
            client.post(
                f"/api/guides/{guide['id']}/status",
                json={"target_status": "pending_review", "actor_worker_id": body["worker_id"]},
            )
            if slug == "electrical-work":
                elec_try = client.post(
                    f"/api/guides/{guide['id']}/status",
                    json={
                        "target_status": "approved",
                        "actor_worker_id": body["worker_id"],
                        "qualified_electrical_review": True,
                        "checklist_confirmed": True,
                        "checklist": {
                            "equipment_circuit_reviewed": True,
                            "observations_accurate": True,
                            "causes_separated": True,
                            "no_live_circuit_instructions": True,
                            "safety_warnings_correct": True,
                            "qualified_electrician_review": True,
                            "verification_documented": True,
                        },
                    },
                )
                assert elec_try.status_code == 403
    reset_db_manager()


@pytest.mark.parametrize(
    ("trade_slug", "equip_input", "topic", "initial_problem", "qa_turns", "correct_idx", "corrected_ans", "query_ok", "query_bad", "hazard_kw", "expected_doc_type"),
    [
        (
            "carpentry",
            "35mm Seasoned Teak Shutter",
            "Swollen teak main door binding at latch",
            "Teak door shutter binds and rubs on the latch frame after monsoon rain.",
            [
                ("work_type", "Door shutter refitting and latch relief planing"),
                ("dimensions_measurements", "35mm thickness, 3mm latch edge binding gap"),
                ("joint_construction", "Mortise and tenon rail joint with 4-inch brass butt hinges"),
                ("symptoms", "Swollen edge rubbing latch frame with 1mm squeak play"),
                ("diagnostic_observations", "Confirmed frame plumb on spirit level; stile swollen 2mm"),
                ("possible_causes", "Maybe unsealed top grain absorbed damp air"),
                ("confirmed_findings", "Confirmed edge swelling along untreated latch rebate"),
                ("tools_and_equipment", "Hand jack planer, try square, N95 dust mask, safety goggles, bar clamps"),
                ("work_steps", "Clamp shutter securely on bench; plane 2mm off latch stile keeping blade guard and push posture safe"),
                ("finishing_treatment", "Sand 120 to 220 grit and seal raw planed edge with wood primer and melamine polish"),
                ("safety_precautions", "Wear safety goggles, ear protection, and dust mask; keep fingers clear of cutter and verify no live wire near frame"),
                ("post_work_verification", "Verify smooth closing swing and uniform 3mm clearance gap"),
            ],
            2,
            "35mm thickness, 2.5mm latch binding gap confirmed on latch side",
            "swollen teak door shutter binding latch clearance melamine",
            "hydraulic aviation landing gear overhaul",
            "mdf dust",
            "carpentry_guide",
        ),
        (
            "plumbing",
            "20mm CPVC hot-water pipe",
            "Slow seep at bathroom 20mm CPVC hot-water geyser elbow",
            "Hot water line joint near bathroom geyser slowly seeps behind brass elbow.",
            [
                ("plumbing_system_location", "Bathroom overhead geyser wall drop shaft"),
                ("supply_drainage_type", "Hot water supply line from electric geyser"),
                ("fittings_components", "20mm CPVC brass elbow and angle cock isolation valve"),
                ("symptoms", "Continuous warm drip around brass thread insert"),
                ("diagnostic_observations", "Closed isolation valve and drained hot line before checking"),
                ("possible_causes", "Maybe cracked brass transition thread from overtightening"),
                ("confirmed_findings", "Confirmed hairline split in old Teflon-wrapped brass elbow adapter"),
                ("tools_and_equipment", "CPVC pipe cutter, chamfer tool, CPVC solvent cement, Teflon tape, pipe wrench"),
                ("repair_steps", "Shut geyser electrical MCB and main valve, cool and drain line, cut out cracked elbow, chamfer, prime, and solvent weld new 20mm CPVC brass elbow"),
                ("safety_precautions", "Cool hot water pressure before opening, wear gloves for solvent fumes, and isolate geyser electrical breaker before wet plumbing work"),
                ("testing_verification", "Wait cure time, open supply slowly, and verify bone-dry tissue check under full pressure"),
            ],
            1,
            "Hot water geyser supply line isolated and depressurized",
            "20mm CPVC brass elbow geyser hot water seepage repair",
            "aircraft turbine blade metallurgy",
            "manhole sewer gas",
            "plumbing_guide",
        ),
        (
            "welding",
            "3mm MS Square Tube",
            "Porosity and undercut on 3mm MS gate frame fillet weld",
            "Fillet joint on mild steel gate frame shows pinhole porosity and corner distortion.",
            [
                ("fabrication_task", "Gate frame corner fabrication and gusset reinforcement"),
                ("joint_position", "Fillet T-joint welded in flat 1F and vertical 3G position"),
                ("welding_process_equipment", "SMAW stick arc welding at 95 Amps DC electrode positive"),
                ("electrode_filler", "E6013 3.15mm mild steel rutile electrode"),
                ("symptoms", "Surface porosity pinholes and slight frame bow distortion"),
                ("diagnostic_observations", "Mill scale and cutting oil residue found inside root corner"),
                ("possible_causes", "Maybe oily mill scale and damp electrodes caused gas pockets"),
                ("confirmed_findings", "Confirmed oil contamination and moisture in unbaked rods"),
                ("tools_and_equipment", "Angle grinder, chipping hammer, wire brush, welding clamps, try square, fire blanket"),
                ("work_steps", "Grind mill scale bright metal, clamp gate square in jig, tack opposite corners to control distortion, deposit root and fill passes, deslag completely"),
                ("finishing_quality_checks", "Chip slag clean, inspect bead with wire brush for zero cracks, verify 90-degree squareness, apply red oxide primer"),
                ("safety_precautions", "Wear shade 11 welding helmet, leather apron and gloves, clear flammables 10m with CO2 extinguisher, extract welding fumes, chain gas cylinders upright"),
            ],
            3,
            "SMAW stick welding at 95 Amps DCEP verified on MS gate",
            "MS square tube gate frame fillet E6013 porosity distortion",
            "nuclear reactor core cooling rod",
            "galvanized zinc fume",
            "welding_guide",
        ),
    ],
)
def test_new_trade_complete_end_to_end_workflow(
    make_test_settings,
    trade_slug: str,
    equip_input: str,
    topic: str,
    initial_problem: str,
    qa_turns: list[tuple[str, str]],
    correct_idx: int,
    corrected_ans: str,
    query_ok: str,
    query_bad: str,
    hazard_kw: str,
    expected_doc_type: str,
) -> None:
    """Verify Carpentry, Plumbing, and Welding end-to-end across all requirements."""
    login_rate_limiter.reset_all()
    settings = make_test_settings(db_name=f"trade_{trade_slug}.db", seed_demo_data=True)
    app = create_app(settings)

    with TestClient(app) as c:
        trades = {t["slug"]: t for t in c.get("/api/trades").json()}
        trade = trades[trade_slug]

        # 1. Public apprentice self-signup assigned cleanly to this trade
        appr = c.post(
            "/api/auth/register",
            json={
                "full_name": f"Apprentice {trade_slug}",
                "username": f"appr_{trade_slug}",
                "pin": "2244",
                "role": "apprentice",
                "trade_id": trade["id"],
                "preferred_language_code": "en",
            },
        )
        assert appr.status_code == 201
        assert appr.json()["user"]["auth_role"] == "apprentice"
        assert appr.json()["user"]["trade_slug"] == trade_slug

        # 2. Controlled senior provisioning by master_moto -> master_worker for this trade
        auth_login(c, "master_moto", settings.demo_master_pin)
        senior = c.post(
            "/api/auth/provision",
            json={
                "full_name": f"Senior {trade['name']} Lead",
                "username": f"lead_{trade_slug}",
                "pin": "8899",
                "role": "master_worker",
                "trade_id": trade["id"],
                "preferred_language_code": "en",
                "years_experience": 15,
            },
        )
        assert senior.status_code == 201
        senior_id = senior.json()["id"]

        auth_login(c, f"lead_{trade_slug}", "8899")
        # 3. Create interview omitting trade_id -> derives trade from senior worker
        sess = c.post(
            "/api/interviews",
            json={
                "worker_id": senior_id,
                "language_code": "en",
                "topic": topic,
                "equipment_or_vehicle": equip_input,
                "initial_problem": initial_problem,
            },
        )
        assert sess.status_code == 201
        sess_data = sess.json()
        sid = sess_data["id"]
        assert sess_data["trade_id"] == trade["id"]
        assert sess_data["adaptive_state"]["trade_slug"] == trade_slug
        assert sess_data["adaptive_state"]["safety_alert"]["level"] in ("standard", "critical")

        # 4. Adaptive Q&A turns + answer correction + duplicate prevention
        for key, ans in qa_turns:
            cur = c.get(f"/api/interviews/{sid}").json()
            nq = cur["adaptive_state"]["next_question"]
            resp = c.post(
                f"/api/interviews/{sid}/qa",
                json={"question_key": key, "question_text": (nq or {}).get("question_text", key), "answer_text": ans},
            )
            assert resp.status_code == 201
            # Never repeat a question just answered
            next_q_after = resp.json()["adaptive_state"]["next_question"]
            if next_q_after is not None:
                assert next_q_after["question_key"] != key

        after_qa = c.get(f"/api/interviews/{sid}").json()
        qa_id = after_qa["qa_entries"][correct_idx]["id"]
        orig_text = after_qa["qa_entries"][correct_idx]["answer_text"]
        patched = c.patch(f"/api/interviews/{sid}/qa/{qa_id}", json={"answer_text": corrected_ans})
        assert patched.status_code == 200
        assert patched.json()["qa_entries"][correct_idx]["original_answer_text"] == orig_text
        assert len(patched.json()["adaptive_state"]["correction_history"]) >= 1

        # 5. Generate draft knowledge guide & verify trade_metadata + cause separation + hazard safety
        guide_resp = c.post(f"/api/interviews/{sid}/generate-guide")
        assert guide_resp.status_code == 201
        guide = guide_resp.json()
        gid = guide["id"]
        assert guide["trade_slug"] == trade_slug
        assert guide["origin_type"] == "verified_capture"
        assert guide["is_demo"] is False
        assert len(guide["latest_revision"]["trade_metadata"]) >= 2
        assert len(guide["latest_revision"]["possible_causes"]) >= 1
        assert len(guide["latest_revision"]["confirmed_findings"]) >= 1
        assert len(guide["latest_revision"]["safety_warnings"]) >= 1

        # 6. Review & Approval checklist validation
        c.post(f"/api/guides/{gid}/status", json={"target_status": "pending_review", "actor_worker_id": senior_id})
        bad_check = c.post(
            f"/api/guides/{gid}/status",
            json={"target_status": "approved", "actor_worker_id": senior_id, "checklist_confirmed": False, "checklist": {"verification_documented": False}},
        )
        assert bad_check.status_code == 422

        ok_approve = c.post(
            f"/api/guides/{gid}/status",
            json={
                "target_status": "approved",
                "actor_worker_id": senior_id,
                "checklist_confirmed": True,
                "checklist": _checklist_for_trade(trade_slug),
            },
        )
        assert ok_approve.status_code == 200
        assert ok_approve.json()["status"] == "approved"

        # 7. PDF Generation & Verification
        pdf_meta = c.post(f"/api/guides/{gid}/pdfs", json={"document_mode": "original", "audience": "master"}).json()
        assert pdf_meta["document_type"] == expected_doc_type
        pdf_bytes = c.get(f"/api/pdfs/{pdf_meta['id']}/download").content
        assert hashlib.sha256(pdf_bytes).hexdigest() == pdf_meta["sha256_checksum"]
        pdf_text = "\n".join(p.extract_text() or "" for p in PdfReader(BytesIO(pdf_bytes)).pages)
        assert "APPROVED FIELD KNOWLEDGE GUIDE" in pdf_text
        assert equip_input in pdf_text or topic[:25] in pdf_text

        # 8. Apprentice retrieval (isolated to approved guide of this trade + refusal + hazard alert)
        auth_login(c, f"appr_{trade_slug}", "2244")
        apprentice_guides = c.get(f"/api/apprentice/guides?trade_id={trade['id']}").json()
        assert [g["id"] for g in apprentice_guides] == [gid]

        matched_q = c.post(
            "/api/apprentice/queries",
            json={"trade_id": trade["id"], "language_code": "en", "query_text": query_ok},
        ).json()
        assert matched_q["is_refusal"] is False
        assert matched_q["matched_guide_id"] == gid
        assert matched_q["structured_answer"]["trade_safety_warning"]
        assert len(matched_q["structured_answer"]["sources"][0]["trade_metadata"]) >= 2

        # Unsupported query triggers clean trade refusal
        refused_q = c.post(
            "/api/apprentice/queries",
            json={"trade_id": trade["id"], "language_code": "en", "query_text": query_bad},
        ).json()
        assert refused_q["is_refusal"] is True
        assert "I don't have verified knowledge for this question yet." in refused_q["response_summary"]

        # Critical trade hazard keyword surfaces specific alert in structured response
        hazard_q = c.post(
            "/api/apprentice/queries",
            json={"trade_id": trade["id"], "language_code": "en", "query_text": f"Safety check for {hazard_kw} during work"},
        ).json()
        assert len(hazard_q["structured_answer"]["critical_hazards"]) >= 1
        assert "CRITICAL" in hazard_q["structured_answer"]["trade_safety_warning"]

        # Apprentice PDF access for approved non-demo revision
        assert c.get(f"/api/apprentice/pdfs/{pdf_meta['id']}/download").status_code == 200
