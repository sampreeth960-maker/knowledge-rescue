"""Database initialization and idempotent reference/demo seeding."""

import json
import secrets
from datetime import datetime, timezone

from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.core.auth import hash_pin
from app.core.config import Settings, get_settings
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
    RevokedToken,
    TradeCategory,
    Transcript,
    WorkerProfile,
    Workshop,
)
from app.services.storage_service import StorageService


def _seed_languages(db: Session) -> None:
    languages = [
        ("te", "Telugu", "తెలుగు", "Telugu", True),
        ("en", "English", "English", "Latin", True),
        ("hi", "Hindi", "हिन्दी", "Devanagari", True),
        ("ta", "Tamil", "தமிழ்", "Tamil", True),
        ("kn", "Kannada", "ಕನ್ನಡ", "Kannada", True),
        ("ml", "Malayalam", "മലയാളം", "Malayalam", True),
        ("mr", "Marathi", "मराठी", "Devanagari", False),
    ]
    for code, name, native_name, script, is_active in languages:
        existing = db.get(Language, code)
        if existing is None:
            db.add(
                Language(
                    code=code,
                    name=name,
                    native_name=native_name,
                    script=script,
                    is_active=is_active,
                )
            )
        elif existing.is_active != is_active:
            existing.is_active = is_active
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
            "Domestic and commercial water supply, drainage lines, pipe joints, valves, leak diagnostics, and pressure testing.",
            "operational",
            True,
            [
                "Which plumbing system and location (bathroom, kitchen, overhead tank, drainage stack) is affected?",
                "What pipe material and diameter (CPVC, uPVC, PPR, GI, 15mm-110mm) and fittings are involved?",
                "What leakage, blockage, or pressure symptom is observed, and is it supply or drainage?",
                "Which tools, isolation valves, and safety checks (hot water, fumes, electrical geyser/pump isolation) apply?",
                "Walk step-by-step through the inspection and repair procedure.",
                "How do you pressure-test and maintain the system afterward?",
            ],
        ),
        (
            "carpentry",
            "Carpentry",
            "Woodworking, joinery, shutter and door alignment, cabinet installation, finishing treatment, and structural repair.",
            "operational",
            True,
            [
                "What type of carpentry work or defect is being handled, and what wood/sheet material is used?",
                "What exact dimensions, thicknesses, and joint construction (mortise-tenon, dovetail, butt, concealed hinge) apply?",
                "What defect or alignment problem did inspection reveal?",
                "Which saws, planes, chisels, clamps, and power-tool/dust PPE precautions are mandatory?",
                "Walk step-by-step through the cutting, fitting, repair, and finishing treatment.",
                "How do you check alignment, squareness, and finish quality?",
            ],
        ),
        (
            "welding",
            "Welding & Fabrication",
            "Metal fabrication, structural repair, SMAW/MIG/TIG welding procedures, distortion control, and weld defect inspection.",
            "operational",
            True,
            [
                "What fabrication or repair task, base metal grade, and plate/pipe thickness are involved?",
                "Which joint type, welding position (1G/2F/3G/4G), process, and electrode or filler rod apply?",
                "What weld defect, fit-up issue, or contamination was observed during inspection?",
                "What arc-flash PPE, fire clearance, fume ventilation, and cylinder safety rules are required?",
                "Walk step-by-step through edge preparation, tack welding, passes, and finishing checks.",
                "How do you inspect weld integrity, deslagging, and dimensional accuracy?",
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
        elif slug in ("plumbing", "carpentry", "welding") and (
            not existing.is_active or existing.pilot_status == "planned"
        ):
            existing.name = name
            existing.description = description
            existing.pilot_status = pilot_status
            existing.is_active = is_active
            existing.default_prompts_json = json.dumps(prompts, ensure_ascii=False)
    db.flush()


def seed_demo_records(
    db: Session,
    *,
    force_if_empty: bool = True,
    settings: Settings | None = None,
) -> None:
    """Seed clearly labeled demonstration data."""
    cfg = settings or get_settings()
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
        username="master_moto",
        pin_hash=hash_pin(cfg.demo_master_pin),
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
        username="apprentice_demo",
        pin_hash=hash_pin(cfg.demo_apprentice_pin),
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
        username="reviewer_elec",
        pin_hash=hash_pin(cfg.demo_reviewer_pin),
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
    _ensure_demo_auth_credentials(db, get_settings())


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
            ("master_name", "VARCHAR(120) NOT NULL DEFAULT ''"),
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
            ("trade_metadata_json", "TEXT NOT NULL DEFAULT '{}'"),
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
        "worker_profiles": [
            ("username", "VARCHAR(64)"),
            ("pin_hash", "VARCHAR(256) NOT NULL DEFAULT ''"),
        ],
        "knowledge_guides": [
            ("author_name_override", "VARCHAR(120) NOT NULL DEFAULT ''"),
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


def _ensure_demo_auth_credentials(db: Session, settings: Settings) -> None:
    """Backfill hackathon demo login credentials idempotently on existing SQLite files."""
    demo_map = {
        "master_mechanic": ("master_moto", settings.demo_master_pin),
        "apprentice_mechanic": ("apprentice_demo", settings.demo_apprentice_pin),
        "experienced_electrician": ("reviewer_elec", settings.demo_reviewer_pin),
    }
    demo_workers = list(
        db.scalars(select(WorkerProfile).where(WorkerProfile.is_demo.is_(True))).all()
    )
    for w in demo_workers:
        if w.role in demo_map and not w.pin_hash:
            uname, pin = demo_map[w.role]
            if not w.username:
                w.username = uname
            w.pin_hash = hash_pin(pin)
    db.flush()


def _isolate_legacy_demo_master_label(db: Session) -> None:
    """Replace or deactivate any seeded 'Rajesh Sharma' demo worker without deleting records."""
    demo_workers = list(
        db.scalars(select(WorkerProfile).where(WorkerProfile.is_demo.is_(True))).all()
    )
    for w in demo_workers:
        if "rajesh sharma" in (w.full_name or "").lower():
            if w.username == "demo_master":
                w.full_name = "Workshop Master Session"
            else:
                w.is_active = False
    db.flush()


def _ensure_round2_demo_accounts(db: Session, settings: Settings) -> None:
    """Ensure the two isolated Round 2 evaluation accounts exist when ROUND2_DEMO_ACCESS is enabled.

    Strictly creates only ``is_demo=True`` profiles for Master Mechanic and Apprentice.
    Never creates an Electrician Reviewer or non-demo worker record.
    """
    moto = db.scalar(select(TradeCategory).where(TradeCategory.slug == "motorcycle-mechanics"))
    if moto is None:
        return

    specs = [
        (
            settings.hackathon_demo_master_username.strip().lower() or "demo_master",
            "Workshop Master Session",
            "master_mechanic",
            18,
            "Multi-trade master knowledge capture session",
            settings.hackathon_demo_master_pin,
        ),
        (
            settings.hackathon_demo_apprentice_username.strip().lower() or "demo_apprentice",
            "Suresh Jadhav (Demo Apprentice)",
            "apprentice_mechanic",
            1,
            "Apprentice workshop study and verified retrieval (Demo)",
            settings.hackathon_demo_apprentice_pin,
        ),
    ]
    for uname, full_name, role, years_exp, spec, configured_pin in specs:
        existing = db.scalar(select(WorkerProfile).where(WorkerProfile.username == uname))
        if existing is None:
            raw_pin = configured_pin.strip() or f"R2-{secrets.token_urlsafe(12)}"
            db.add(
                WorkerProfile(
                    username=uname,
                    pin_hash=hash_pin(raw_pin),
                    full_name=full_name,
                    role=role,
                    trade_id=moto.id,
                    workshop_id=None,
                    preferred_language_code="en",
                    years_experience=years_exp,
                    specialization=spec,
                    bio="Temporary Round 2 evaluation-only demo profile.",
                    is_demo=True,
                    is_active=True,
                )
            )
    db.flush()


def init_database(manager: DatabaseManager, settings: Settings) -> None:
    """Create schema tables, apply migrations, ensure storage directories, and seed initial data."""
    StorageService(settings).ensure_directories()
    Base.metadata.create_all(bind=manager.engine)
    _apply_sqlite_migrations(manager)

    session = manager.create_session()
    try:
        _seed_languages(session)
        _seed_trades(session)
        _isolate_legacy_demo_master_label(session)
        if settings.seed_demo_data:
            seed_demo_records(session, force_if_empty=True, settings=settings)
            _ensure_demo_auth_credentials(session, settings)
        if settings.round2_demo_access and settings.app_env.lower() != "production":
            _ensure_round2_demo_accounts(session, settings)
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
