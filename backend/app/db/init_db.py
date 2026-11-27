"""Database initialization and idempotent reference/demo seeding."""

import json
from datetime import datetime, timezone

from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.base import Base
from app.db.session import DatabaseManager
from app.models import (  # noqa: F401 - register all ORM models on Base.metadata
    ApprenticeQuery,
    GuideApprovalLog,
    GuideRevision,
    InterviewAnswerRevision,
    InterviewQA,
    InterviewSession,
    KnowledgeGuide,
    Language,
    PdfDocument,
    TradeCategory,
    Transcript,
    WorkerProfile,
    Workshop,
)
from app.services.storage_service import StorageService


def _seed_languages(db: Session) -> None:
    languages = [
        ("te", "Telugu", "తెలుగు", "Telugu"),
        ("en", "English", "English", "Latin"),
        ("hi", "Hindi", "हिन्दी", "Devanagari"),
        ("ta", "Tamil", "தமிழ்", "Tamil"),
        ("kn", "Kannada", "ಕನ್ನಡ", "Kannada"),
        ("ml", "Malayalam", "മലയാളം", "Malayalam"),
        ("mr", "Marathi", "मराठी", "Devanagari"),
    ]
    for code, name, native_name, script in languages:
        if db.get(Language, code) is None:
            db.add(
                Language(
                    code=code,
                    name=name,
                    native_name=native_name,
                    script=script,
                    is_active=True,
                )
            )
    db.flush()


def _seed_trades(db: Session) -> None:
    trades = [
        (
            "motorcycle-mechanics",
            "Motorcycle Mechanics",
            "Two-wheeler servicing, engine diagnostics, carburetor/FI tuning, clutch, brakes, and electrical faults.",
            "active_pilot",
            True,
            [
                "What exact symptom, sound, or bike behavior does the customer describe?",
                "Under what riding conditions (cold start, uphill load, high RPM) does it happen?",
                "Which spanners, feeler gauges, or spare seals should be ready first?",
                "What safety checks (hot exhaust, fuel shutoff, center stand) apply?",
                "Walk step-by-step through the workshop check and repair procedure.",
                "How do you road-test and verify the repair before delivery?",
            ],
        ),
        (
            "electrical-work",
            "Electrical Work",
            "Domestic and commercial wiring, MCB/RCCB fault finding, earthing checks, and inverter/motor diagnostics.",
            "extensible_ready",
            True,
            [
                "What fault symptom or tripping pattern is occurring?",
                "Which electrical system or circuit/equipment is affected and under what load conditions?",
                "Which insulated tools, tester, and multimeter settings are required?",
                "What lockout, isolation, and PPE safety steps are mandatory?",
                "Explain the diagnostic observations and step-by-step isolation checks.",
                "How do you verify earthing, polarity, and load stability safely?",
            ],
        ),
        (
            "plumbing",
            "Plumbing",
            "Pipe fitting, leak detection, valve replacement, and drainage troubleshooting.",
            "planned",
            False,
            [
                "Describe the leak or pressure issue and pipe material.",
                "What wrenches, sealants, and isolation steps are needed?",
            ],
        ),
        (
            "carpentry",
            "Carpentry",
            "Joinery, door/window alignment, hardware fitting, and wood surface finishing.",
            "planned",
            False,
            [
                "Describe the joint, frame, or alignment problem.",
                "Which measuring tools, planes, and safety guards are required?",
            ],
        ),
        (
            "welding",
            "Welding & Fabrication",
            "Arc/MIG welding preparation, electrode selection, distortion control, and joint inspection.",
            "planned",
            False,
            [
                "Specify the base metal thickness, joint type, and electrode/wire.",
                "List PPE, ventilation, and slag/crack inspection steps.",
            ],
        ),
    ]
    for slug, name, description, pilot_status, is_active, prompts in trades:
        existing = db.scalar(select(TradeCategory).where(TradeCategory.slug == slug))
        if existing is None:
            db.add(
                TradeCategory(
                    slug=slug,
                    name=name,
                    description=description,
                    pilot_status=pilot_status,
                    is_active=is_active,
                    default_prompts_json=json.dumps(prompts, ensure_ascii=False),
                )
            )
    db.flush()


def seed_demo_records(db: Session, *, force_if_empty: bool = True) -> None:
    """Seed clearly labeled demonstration data."""
    if force_if_empty and db.scalar(select(Workshop.id).limit(1)) is not None:
        return

    moto_trade = db.scalar(
        select(TradeCategory).where(TradeCategory.slug == "motorcycle-mechanics")
    )
    elec_trade = db.scalar(
        select(TradeCategory).where(TradeCategory.slug == "electrical-work")
    )
    if moto_trade is None or elec_trade is None:
        return

    workshop = Workshop(
        name="Secunderabad & Pune Two-Wheeler Pilot Garage (Demo)",
        city="Hyderabad",
        state="Telangana",
        trade_id=moto_trade.id,
        address_notes="Demo pilot workshop record for Phase 1/2 verification",
        is_demo=True,
    )
    db.add(workshop)
    db.flush()

    master_mech = WorkerProfile(
        full_name="Ramesh Kulkarni (Demo Master)",
        role="master_mechanic",
        trade_id=moto_trade.id,
        workshop_id=workshop.id,
        preferred_language_code="te",
        years_experience=22,
        specialization="100cc-160cc commuter engine & clutch diagnostics",
        bio="Demo master mechanic profile.",
        is_demo=True,
    )
    apprentice_mech = WorkerProfile(
        full_name="Suresh Jadhav (Demo Apprentice)",
        role="apprentice_mechanic",
        trade_id=moto_trade.id,
        workshop_id=workshop.id,
        preferred_language_code="hi",
        years_experience=1,
        specialization="Routine service and brake inspection",
        bio="Demo apprentice mechanic profile.",
        is_demo=True,
    )
    master_elec = WorkerProfile(
        full_name="Mahesh Nair (Demo Electrician)",
        role="experienced_electrician",
        trade_id=elec_trade.id,
        workshop_id=None,
        preferred_language_code="en",
        years_experience=16,
        specialization="Single-phase distribution boards and RCCB troubleshooting",
        bio="Demo electrician profile demonstrating multi-trade extensibility.",
        is_demo=True,
    )
    db.add_all([master_mech, apprentice_mech, master_elec])
    db.flush()

    demo_session = InterviewSession(
        worker_id=master_mech.id,
        trade_id=moto_trade.id,
        language_code="te",
        topic="125cc Commuter Clutch Slip Diagnosis (Demo Session)",
        equipment_or_vehicle="Hero Splendor / 125cc Commuter Motorcycle",
        initial_problem="High RPM with poor pickup on flyover slopes after recent oil top-up.",
        status="in_progress",
        capture_mode="text_fallback",
        is_demo=True,
    )
    db.add(demo_session)
    db.flush()

    demo_qa = InterviewQA(
        session_id=demo_session.id,
        sequence_no=1,
        question_key="symptom",
        question_text="What exact symptom, sound, or bike behavior does the customer describe?",
        answer_text="Engine revs rise quickly in 3rd and 4th gear uphill, but road speed barely increases and a burning oil smell comes from the right crankcase.",
        original_answer_text="Engine revs rise quickly in 3rd and 4th gear uphill, but road speed barely increases and a burning oil smell comes from the right crankcase.",
        status_tag="answered",
        is_skipped=False,
    )
    demo_transcript = Transcript(
        session_id=demo_session.id,
        language_code="te",
        raw_text=(
            "Initial Problem Note: High RPM with poor pickup on flyover slopes after recent oil top-up.\n\n"
            "Q1: What exact symptom, sound, or bike behavior does the customer describe?\n"
            "A1: Engine revs rise quickly in 3rd and 4th gear uphill, but road speed barely increases and a burning oil smell comes from the right crankcase."
        ),
        normalized_text=(
            "Initial Problem: High RPM with poor pickup on flyover slopes after recent oil top-up.\n"
            "Q1: What exact symptom, sound, or bike behavior does the customer describe? | "
            "A1: Engine revs rise quickly in 3rd and 4th gear uphill, but road speed barely increases and a burning oil smell comes from the right crankcase."
        ),
        engine_used="deterministic_local",
        word_count=51,
    )
    db.add_all([demo_qa, demo_transcript])
    db.flush()

    approved_moto_guide = KnowledgeGuide(
        slug="demo-commuter-bike-clutch-slip-check",
        title="[DEMO] Commuter Motorcycle Clutch Slip Inspection",
        summary="Sample approved diagnostic guide distinguishing demo content from verified field captures.",
        trade_id=moto_trade.id,
        author_worker_id=master_mech.id,
        source_session_id=demo_session.id,
        language_code="en",
        status="approved",
        origin_type="demo_sample",
        is_demo=True,
        current_revision_number=1,
        approved_revision_number=1,
        approved_by_worker_id=master_mech.id,
        approved_at=datetime.now(timezone.utc),
    )
    draft_moto_guide = KnowledgeGuide(
        slug="demo-carburetor-idle-tuning-draft",
        title="[DEMO] Carburetor Idle Surge Tuning (Draft)",
        summary="Sample unapproved draft guide that must remain hidden from apprentice queries.",
        trade_id=moto_trade.id,
        author_worker_id=master_mech.id,
        language_code="hi",
        status="draft",
        origin_type="demo_sample",
        is_demo=True,
        current_revision_number=1,
        approved_revision_number=None,
    )
    approved_elec_guide = KnowledgeGuide(
        slug="demo-single-phase-rccb-nuisance-tripping",
        title="[DEMO] Single-Phase RCCB Earth Leakage Check",
        summary="Sample approved electrical diagnostic guide with strict de-energized lockout verification.",
        trade_id=elec_trade.id,
        author_worker_id=master_elec.id,
        language_code="en",
        status="approved",
        origin_type="demo_sample",
        is_demo=True,
        current_revision_number=1,
        approved_revision_number=1,
        approved_by_worker_id=master_elec.id,
        approved_at=datetime.now(timezone.utc),
    )
    db.add_all([approved_moto_guide, draft_moto_guide, approved_elec_guide])
    db.flush()

    db.add_all(
        [
            GuideRevision(
                guide_id=approved_moto_guide.id,
                revision_number=1,
                title=approved_moto_guide.title,
                summary=approved_moto_guide.summary,
                equipment_details="100cc-125cc Commuter Motorcycle (Cable Clutch)",
                problem_description="Loss of climbing torque and engine revving higher than wheel speed.",
                conditions="Warm engine under uphill or pillion load in 3rd/4th gear.",
                symptoms_json=json.dumps(["High RPM with weak acceleration uphill", "Burning clutch smell"]),
                possible_causes_json=json.dumps([
                    "Zero clutch cable free play keeping plates partially disengaged",
                    "Car engine oil (non-JASO MA2) causing wet-clutch slip",
                    "Glazed or worn friction plates",
                ]),
                diagnostic_observations_json=json.dumps([
                    "Lever tip free play measured 0 mm instead of 10-15 mm.",
                    "Customer recently topped up engine oil at a roadside stall.",
                ]),
                confirmed_findings_json=json.dumps([
                    "Tight clutch cable adjuster and incorrect oil viscosity confirmed.",
                ]),
                tools_required_json=json.dumps(["10mm and 12mm open-end spanners", "Feeler gauge", "Drain pan"]),
                safety_warnings_json=json.dumps([
                    "Place motorcycle on center stand on level ground",
                    "Allow engine cover and exhaust to cool before opening",
                ]),
                steps_json=json.dumps([
                    {
                        "step_number": 1,
                        "instruction": "Check clutch lever free play (10-15 mm at lever tip) and loosen barrel adjuster.",
                        "check_point": "Ensure smooth cable return without binding.",
                    },
                    {
                        "step_number": 2,
                        "instruction": "Inspect engine oil grade/level before dismantling clutch cover.",
                        "check_point": "Drain and refill with JASO MA2 4T oil if contaminated.",
                    },
                ]),
                verification_notes="Verify clean take-off in 2nd gear on mild incline with zero slip.",
                change_summary="Initial demo sample seed",
                edited_by_worker_id=master_mech.id,
                approval_status_at_revision="approved",
                is_published_snapshot=True,
            ),
            GuideRevision(
                guide_id=draft_moto_guide.id,
                revision_number=1,
                title=draft_moto_guide.title,
                summary=draft_moto_guide.summary,
                equipment_details="BS4 Carburetor Commuter Motorcycle",
                problem_description="Unsteady idle RPM and stalling at traffic stops.",
                conditions="Hot engine after 15 minutes of city riding.",
                symptoms_json=json.dumps(["Engine stalls at traffic signal"]),
                possible_causes_json=json.dumps(["Air screw misadjusted", "Cracked intake manifold boot"]),
                diagnostic_observations_json=json.dumps(["Idle drops sharply when turning handlebar left."]),
                confirmed_findings_json=json.dumps([]),
                tools_required_json=json.dumps(["Flathead screwdriver"]),
                safety_warnings_json=json.dumps(["Work in ventilated area away from sparks"]),
                steps_json=json.dumps([
                    {
                        "step_number": 1,
                        "instruction": "Warm engine for 3 minutes before adjusting idle screw.",
                        "check_point": "Stable idle around 1400 RPM.",
                    }
                ]),
                verification_notes="Draft demo sample; not approved for apprentices.",
                change_summary="Initial demo draft seed",
                edited_by_worker_id=master_mech.id,
                approval_status_at_revision="draft",
                is_published_snapshot=False,
            ),
            GuideRevision(
                guide_id=approved_elec_guide.id,
                revision_number=1,
                title=approved_elec_guide.title,
                summary=approved_elec_guide.summary,
                equipment_details="Single-Phase 230V Distribution Board (30mA RCCB + MCB)",
                problem_description="30mA RCCB trips intermittently whenever bathroom geyser or wet-area socket is switched on.",
                conditions="High humidity or appliance heating cycle active.",
                symptoms_json=json.dumps(["30mA RCCB trips immediately on appliance switch-on", "Tingling sensation near damp wall box"]),
                possible_causes_json=json.dumps([
                    "Neutral-to-earth fault inside damp junction box",
                    "Breakdown of heating element insulation",
                ]),
                diagnostic_observations_json=json.dumps([
                    "Visual scorch marks absent on main busbar; moisture condensation found in outlet box.",
                ]),
                confirmed_findings_json=json.dumps([
                    "Insulation resistance test (dead circuit) showed < 0.5 MΩ on geyser spur.",
                ]),
                tools_required_json=json.dumps(["Insulated screwdriver set (1000V rated)", "Digital multimeter", "500V Insulation Resistance Tester"]),
                safety_warnings_json=json.dumps([
                    "CRITICAL: Switch OFF main isolator and lock out before opening DB cover; apprentices must NEVER work on energized circuits.",
                    "If burning smell, sparks, electric shock, exposed conductors, or overheating are observed, de-energize main breaker immediately.",
                ]),
                steps_json=json.dumps([
                    {
                        "step_number": 1,
                        "instruction": "Isolate main double-pole breaker and prove dead with a calibrated voltage tester.",
                        "check_point": "Zero voltage verified between L-N, L-E, and N-E.",
                    },
                    {
                        "step_number": 2,
                        "instruction": "Disconnect load-side neutral and phase on suspected sub-circuit and test insulation resistance.",
                        "check_point": "Healthy circuit must read > 1 MΩ at 500V DC.",
                    },
                ]),
                verification_notes="Qualified senior electrician re-energizes and verifies RCCB test-button trip.",
                change_summary="Initial electrician demo sample seed",
                edited_by_worker_id=master_elec.id,
                approval_status_at_revision="approved",
                is_published_snapshot=True,
            ),
            GuideApprovalLog(
                guide_id=approved_moto_guide.id,
                revision_number=1,
                from_status="pending_review",
                to_status="approved",
                actor_worker_id=master_mech.id,
                notes="Seeded approved demo sample guide.",
            ),
            GuideApprovalLog(
                guide_id=approved_elec_guide.id,
                revision_number=1,
                from_status="pending_review",
                to_status="approved",
                actor_worker_id=master_elec.id,
                notes="Qualified electrical review completed for demo sample.",
            ),
        ]
    )
    db.flush()


def reset_demo_records(db: Session) -> None:
    """Delete demonstration records and re-seed fresh demo samples without touching verified data."""
    demo_guide_ids = list(
        db.scalars(select(KnowledgeGuide.id).where(KnowledgeGuide.is_demo.is_(True))).all()
    )
    if demo_guide_ids:
        db.execute(
            delete(ApprenticeQuery).where(ApprenticeQuery.matched_guide_id.in_(demo_guide_ids))
        )
        db.execute(delete(KnowledgeGuide).where(KnowledgeGuide.id.in_(demo_guide_ids)))

    db.execute(delete(InterviewSession).where(InterviewSession.is_demo.is_(True)))
    db.execute(delete(WorkerProfile).where(WorkerProfile.is_demo.is_(True)))
    db.execute(delete(Workshop).where(Workshop.is_demo.is_(True)))
    db.flush()

    seed_demo_records(db, force_if_empty=False)


def _apply_sqlite_migrations(manager: DatabaseManager) -> None:
    """Apply backward-compatible ADD COLUMN migrations on existing SQLite files."""
    if not manager.settings.database_url.startswith("sqlite"):
        return

    expected_columns = {
        "interview_sessions": [
            ("equipment_or_vehicle", "VARCHAR(200) NOT NULL DEFAULT ''"),
            ("initial_problem", "TEXT NOT NULL DEFAULT ''"),
            ("adaptive_state_json", "TEXT NOT NULL DEFAULT '{}'"),
            ("paused_at", "DATETIME"),
        ],
        "interview_qa": [
            ("original_answer_text", "TEXT NOT NULL DEFAULT ''"),
            ("status_tag", "VARCHAR(24) NOT NULL DEFAULT 'answered'"),
            ("is_skipped", "BOOLEAN NOT NULL DEFAULT 0"),
        ],
        "guide_revisions": [
            ("circuit_or_location", "VARCHAR(200) NOT NULL DEFAULT ''"),
            ("diagnostic_history_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("missing_fields_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("field_sources_json", "TEXT NOT NULL DEFAULT '{}'"),
            ("correction_history_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("parent_revision_number", "INTEGER"),
            ("reviewer_worker_id", "INTEGER"),
            ("reviewer_name_snapshot", "VARCHAR(120) NOT NULL DEFAULT ''"),
            ("reviewer_role_snapshot", "VARCHAR(64) NOT NULL DEFAULT ''"),
            ("review_checklist_json", "TEXT NOT NULL DEFAULT '{}'"),
        ],
        "guide_approval_logs": [
            ("reviewer_role_snapshot", "VARCHAR(64) NOT NULL DEFAULT ''"),
            ("checklist_json", "TEXT NOT NULL DEFAULT '{}'"),
        ],
        "pdf_documents": [
            ("revision_id", "INTEGER"),
            ("language_code", "VARCHAR(16) NOT NULL DEFAULT 'en'"),
            ("document_mode", "VARCHAR(24) NOT NULL DEFAULT 'original'"),
            ("approval_status_at_generation", "VARCHAR(32) NOT NULL DEFAULT 'draft'"),
            ("document_type", "VARCHAR(48) NOT NULL DEFAULT 'motorcycle_guide'"),
            ("generation_status", "VARCHAR(24) NOT NULL DEFAULT 'completed'"),
        ],
        "apprentice_queries": [
            ("retrieved_guide_ids_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("retrieved_revision_ids_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("answer_payload_json", "TEXT NOT NULL DEFAULT '{}'"),
            ("is_refusal", "BOOLEAN NOT NULL DEFAULT 0"),
        ],
    }

    with manager.engine.begin() as conn:
        for table_name, columns in expected_columns.items():
            existing = {
                row[1]
                for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
            }
            for col_name, col_def in columns:
                if col_name not in existing:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")
                    )


def init_database(manager: DatabaseManager, settings: Settings) -> None:
    """Create schema tables, apply migrations, ensure storage directories, and seed initial data."""
    StorageService(settings).ensure_directories()
    Base.metadata.create_all(bind=manager.engine)
    _apply_sqlite_migrations(manager)

    session = manager.create_session()
    try:
        _seed_languages(session)
        _seed_trades(session)
        if settings.seed_demo_data:
            seed_demo_records(session, force_if_empty=True)
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
