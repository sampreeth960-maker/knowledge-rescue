"""Deterministic adaptive interview engine and session persistence."""

import json
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ConflictError, NotFoundError
from app.models.interview import (
    InterviewAnswerRevision,
    InterviewQA,
    InterviewSession,
    Transcript,
)
from app.models.trade import Language, TradeCategory
from app.models.worker import WorkerProfile
from app.schemas.interview import (
    AdaptiveInterviewStateRead,
    InterviewQACreate,
    InterviewQARead,
    InterviewQAUpdate,
    InterviewSessionCreate,
    InterviewSessionRead,
    TranscriptRead,
)
from app.schemas.knowledge import GuideStep, KnowledgeGuideCreate, KnowledgeGuideRead
from app.services import knowledge_service
from app.services.adaptive_interview import evaluate_adaptive_interview_state

_FALLBACK_PROMPTS = [
    "What exact fault, noise, or symptom brings this issue into the workshop?",
    "Under what operating conditions does this problem appear?",
    "Which tools, gauges, or spare parts must be kept ready before starting?",
    "What safety precautions prevent injury or part damage?",
    "Walk through the diagnostic observations and repair steps in sequence.",
    "How do you verify the repair before handing the vehicle or equipment back?",
]


def _get_trade_prompts(trade: Optional[TradeCategory]) -> List[str]:
    if trade is None:
        return list(_FALLBACK_PROMPTS)
    try:
        parsed = json.loads(trade.default_prompts_json or "[]")
        if isinstance(parsed, list) and parsed:
            return [str(item) for item in parsed]
    except json.JSONDecodeError:
        pass
    return list(_FALLBACK_PROMPTS)


def _normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _rebuild_transcript(db: Session, session: InterviewSession) -> Transcript:
    entries = list(
        db.scalars(
            select(InterviewQA)
            .where(InterviewQA.session_id == session.id)
            .order_by(InterviewQA.sequence_no)
        ).all()
    )
    raw_lines = []
    norm_lines = []
    if session.initial_problem:
        raw_lines.append(f"Initial Problem Note: {session.initial_problem}")
        norm_lines.append(f"Initial Problem: {_normalize_whitespace(session.initial_problem)}")

    for entry in entries:
        tag = f" [{entry.status_tag}]" if entry.status_tag != "answered" else ""
        raw_lines.append(
            f"Q{entry.sequence_no}: {entry.question_text}\n"
            f"A{entry.sequence_no}{tag}: {entry.answer_text}"
        )
        norm_lines.append(
            f"Q{entry.sequence_no}: {_normalize_whitespace(entry.question_text)} | "
            f"A{entry.sequence_no}{tag}: {_normalize_whitespace(entry.answer_text)}"
        )

    raw_text = "\n\n".join(raw_lines)
    normalized_text = "\n".join(norm_lines)
    word_count = len(normalized_text.split()) if normalized_text else 0

    transcript = db.scalar(select(Transcript).where(Transcript.session_id == session.id))
    if transcript is None:
        transcript = Transcript(
            session_id=session.id,
            language_code=session.language_code,
            raw_text=raw_text,
            normalized_text=normalized_text,
            engine_used="deterministic_local",
            word_count=word_count,
        )
        db.add(transcript)
    else:
        transcript.raw_text = raw_text
        transcript.normalized_text = normalized_text
        transcript.word_count = word_count

    db.flush()
    db.refresh(transcript)
    return transcript


def _recompute_and_persist_adaptive_state(
    db: Session, session: InterviewSession
) -> Dict[str, Any]:
    trade = db.get(TradeCategory, session.trade_id)
    trade_slug = trade.slug if trade else "motorcycle-mechanics"

    entries = list(
        db.scalars(
            select(InterviewQA)
            .where(InterviewQA.session_id == session.id)
            .order_by(InterviewQA.sequence_no)
        ).all()
    )
    revisions = list(
        db.scalars(
            select(InterviewAnswerRevision)
            .where(InterviewAnswerRevision.session_id == session.id)
            .order_by(InterviewAnswerRevision.id)
        ).all()
    )

    state = evaluate_adaptive_interview_state(
        trade_slug=trade_slug,
        language_code=session.language_code,
        topic=session.topic,
        equipment_or_vehicle=session.equipment_or_vehicle,
        initial_problem=session.initial_problem,
        qa_entries=entries,
        answer_revisions=revisions,
        session_status=session.status,
    )
    session.adaptive_state_json = json.dumps(state, ensure_ascii=False)
    db.flush()
    return state


def serialize_session(db: Session, session: InterviewSession) -> InterviewSessionRead:
    """Serialize an interview session with adaptive state, prompts, Q&A, and transcript."""
    trade = db.get(TradeCategory, session.trade_id)
    prompts = _get_trade_prompts(trade)
    qa_entries = [InterviewQARead.model_validate(item) for item in session.qa_entries]
    transcript = TranscriptRead.model_validate(session.transcript) if session.transcript else None

    adaptive_dict: Optional[Dict[str, Any]] = None
    try:
        parsed = json.loads(session.adaptive_state_json or "{}")
        if isinstance(parsed, dict) and "known_facts" in parsed:
            adaptive_dict = parsed
    except json.JSONDecodeError:
        adaptive_dict = None

    if adaptive_dict is None:
        adaptive_dict = _recompute_and_persist_adaptive_state(db, session)

    adaptive_state = AdaptiveInterviewStateRead.model_validate(adaptive_dict)

    return InterviewSessionRead(
        id=session.id,
        worker_id=session.worker_id,
        trade_id=session.trade_id,
        language_code=session.language_code,
        topic=session.topic,
        equipment_or_vehicle=session.equipment_or_vehicle,
        initial_problem=session.initial_problem,
        status=session.status,
        capture_mode=session.capture_mode,
        is_demo=session.is_demo,
        started_at=session.started_at,
        paused_at=session.paused_at,
        completed_at=session.completed_at,
        created_at=session.created_at,
        updated_at=session.updated_at,
        suggested_prompts=prompts,
        qa_entries=qa_entries,
        transcript=transcript,
        adaptive_state=adaptive_state,
    )


def create_interview_session(
    db: Session, payload: InterviewSessionCreate
) -> InterviewSessionRead:
    """Create a structured interview session and extract initial facts."""
    worker = db.get(WorkerProfile, payload.worker_id)
    if worker is None:
        raise NotFoundError(f"Worker profile {payload.worker_id} was not found.")

    trade_id = payload.trade_id or worker.trade_id
    trade = db.get(TradeCategory, trade_id)
    if trade is None:
        raise NotFoundError(f"Trade category {trade_id} was not found.")

    language_code = payload.language_code or worker.preferred_language_code
    if db.get(Language, language_code) is None:
        raise NotFoundError(f"Language '{language_code}' is not supported.")

    session = InterviewSession(
        worker_id=worker.id,
        trade_id=trade.id,
        language_code=language_code,
        topic=payload.topic.strip(),
        equipment_or_vehicle=payload.equipment_or_vehicle.strip(),
        initial_problem=payload.initial_problem.strip(),
        status="in_progress",
        capture_mode=payload.capture_mode,
        is_demo=payload.is_demo,
    )
    db.add(session)
    db.flush()

    _rebuild_transcript(db, session)
    _recompute_and_persist_adaptive_state(db, session)
    return get_interview_session(db, session.id)


def list_interview_sessions(
    db: Session,
    *,
    worker_id: Optional[int] = None,
    trade_id: Optional[int] = None,
    status: Optional[str] = None,
) -> List[InterviewSessionRead]:
    """List interview sessions with optional filtering."""
    stmt = (
        select(InterviewSession)
        .options(
            selectinload(InterviewSession.qa_entries),
            selectinload(InterviewSession.transcript),
        )
        .order_by(InterviewSession.id.desc())
    )
    if worker_id is not None:
        stmt = stmt.where(InterviewSession.worker_id == worker_id)
    if trade_id is not None:
        stmt = stmt.where(InterviewSession.trade_id == trade_id)
    if status is not None:
        stmt = stmt.where(InterviewSession.status == status)

    sessions = db.scalars(stmt).all()
    return [serialize_session(db, item) for item in sessions]


def get_interview_session(db: Session, session_id: int) -> InterviewSessionRead:
    """Retrieve a single interview session with Q&A entries, transcript, and adaptive state."""
    stmt = (
        select(InterviewSession)
        .where(InterviewSession.id == session_id)
        .options(
            selectinload(InterviewSession.qa_entries),
            selectinload(InterviewSession.transcript),
        )
        .execution_options(populate_existing=True)
    )
    session = db.scalar(stmt)
    if session is None:
        raise NotFoundError(f"Interview session {session_id} was not found.")
    return serialize_session(db, session)


def append_interview_qa(
    db: Session, session_id: int, payload: InterviewQACreate
) -> InterviewSessionRead:
    """Append a Q&A turn, update transcript, and recompute adaptive interview state."""
    session = db.get(InterviewSession, session_id)
    if session is None:
        raise NotFoundError(f"Interview session {session_id} was not found.")
    if session.status == "archived":
        raise ConflictError("Cannot add answers to an archived interview session.")
    if session.status == "paused":
        session.status = "in_progress"
        session.paused_at = None

    max_seq = db.scalar(
        select(func.coalesce(func.max(InterviewQA.sequence_no), 0)).where(
            InterviewQA.session_id == session.id
        )
    )
    next_seq = int(max_seq or 0) + 1
    clean_answer = payload.answer_text.strip()

    entry = InterviewQA(
        session_id=session.id,
        sequence_no=next_seq,
        question_key=payload.question_key.strip(),
        question_text=payload.question_text.strip(),
        answer_text=clean_answer,
        original_answer_text=clean_answer,
        status_tag=payload.status_tag,
        is_skipped=payload.is_skipped or payload.status_tag == "skipped",
        duration_seconds=payload.duration_seconds,
    )
    db.add(entry)
    db.flush()

    _rebuild_transcript(db, session)
    _recompute_and_persist_adaptive_state(db, session)
    return get_interview_session(db, session.id)


def update_interview_qa(
    db: Session, session_id: int, qa_id: int, payload: InterviewQAUpdate
) -> InterviewSessionRead:
    """Edit an existing answer while preserving original wording and revision history."""
    session = db.get(InterviewSession, session_id)
    if session is None:
        raise NotFoundError(f"Interview session {session_id} was not found.")
    if session.status == "archived":
        raise ConflictError("Cannot edit answers on an archived interview session.")

    entry = db.scalar(
        select(InterviewQA).where(
            InterviewQA.id == qa_id,
            InterviewQA.session_id == session_id,
        )
    )
    if entry is None:
        raise NotFoundError(f"Interview Q&A entry {qa_id} was not found in session {session_id}.")

    if not entry.original_answer_text:
        entry.original_answer_text = entry.answer_text

    previous_text = entry.answer_text
    new_text = payload.answer_text.strip()

    rev_count = int(
        db.scalar(
            select(func.count())
            .select_from(InterviewAnswerRevision)
            .where(InterviewAnswerRevision.qa_id == entry.id)
        )
        or 0
    )
    db.add(
        InterviewAnswerRevision(
            session_id=session.id,
            qa_id=entry.id,
            revision_no=rev_count + 1,
            previous_text=previous_text,
            new_text=new_text,
            reason="Worker correction",
        )
    )

    entry.answer_text = new_text
    if payload.status_tag is not None:
        entry.status_tag = payload.status_tag
        entry.is_skipped = payload.status_tag == "skipped"

    db.flush()
    _rebuild_transcript(db, session)
    _recompute_and_persist_adaptive_state(db, session)
    return get_interview_session(db, session.id)


def pause_interview_session(db: Session, session_id: int) -> InterviewSessionRead:
    """Pause an interview session cleanly while persisting all adaptive state."""
    session = db.get(InterviewSession, session_id)
    if session is None:
        raise NotFoundError(f"Interview session {session_id} was not found.")
    if session.status in ("completed", "archived"):
        raise ConflictError(f"Cannot pause a {session.status} interview session.")

    session.status = "paused"
    session.paused_at = datetime.now(timezone.utc)
    db.flush()
    _recompute_and_persist_adaptive_state(db, session)
    return get_interview_session(db, session.id)


def resume_interview_session(db: Session, session_id: int) -> InterviewSessionRead:
    """Resume a paused interview session without repeating answered questions."""
    session = db.get(InterviewSession, session_id)
    if session is None:
        raise NotFoundError(f"Interview session {session_id} was not found.")
    if session.status == "archived":
        raise ConflictError("Archived interview sessions cannot be resumed.")

    if session.status == "paused":
        session.status = "in_progress"
        session.paused_at = None
        db.flush()

    _recompute_and_persist_adaptive_state(db, session)
    return get_interview_session(db, session.id)


def complete_interview_session(db: Session, session_id: int) -> InterviewSessionRead:
    """Mark an interview session completed and finalize transcript and adaptive state."""
    session = db.get(InterviewSession, session_id)
    if session is None:
        raise NotFoundError(f"Interview session {session_id} was not found.")
    if session.status == "archived":
        raise ConflictError("Archived interview sessions cannot be completed.")

    session.status = "completed"
    session.completed_at = datetime.now(timezone.utc)
    db.flush()

    _rebuild_transcript(db, session)
    _recompute_and_persist_adaptive_state(db, session)
    return get_interview_session(db, session.id)


def _as_list(val: Any) -> List[str]:
    if isinstance(val, list):
        return [str(v) for v in val if str(v).strip()]
    if isinstance(val, str) and val.strip():
        return [val.strip()]
    return []


def generate_guide_from_session(db: Session, session_id: int) -> KnowledgeGuideRead:
    """Deterministically structure a draft knowledge guide from adaptive interview state."""
    session_read = get_interview_session(db, session_id)
    trade = db.get(TradeCategory, session_read.trade_id)
    known = session_read.adaptive_state.known_facts if session_read.adaptive_state else {}

    is_elec = bool(trade and trade.slug == "electrical-work")
    equipment = (
        str(known.get("electrical_system" if is_elec else "vehicle_make_model") or "")
        or session_read.equipment_or_vehicle
    )
    problem_desc = (
        str(known.get("observed_fault" if is_elec else "problem_description") or "")
        or session_read.initial_problem
    )
    conditions = str(
        known.get("operating_conditions_load" if is_elec else "conditions_and_speed") or ""
    )
    symptoms = _as_list(known.get("symptoms"))
    possible_causes = _as_list(
        known.get("suspected_causes" if is_elec else "possible_causes")
    )
    observations = _as_list(
        known.get("previous_observations" if is_elec else "diagnostic_observations")
    )
    confirmed_findings = _as_list(known.get("confirmed_findings"))
    tools_required = _as_list(known.get("tools_and_equipment"))
    safety_warnings = _as_list(known.get("safety_precautions"))

    raw_steps = _as_list(known.get("work_performed" if is_elec else "repair_steps"))
    steps: List[GuideStep] = [
        GuideStep(
            step_number=idx + 1,
            instruction=step_text,
            check_point="Captured from adaptive interview",
        )
        for idx, step_text in enumerate(raw_steps)
    ]

    if not steps and session_read.initial_problem:
        steps.append(
            GuideStep(
                step_number=1,
                instruction=session_read.initial_problem,
                check_point="Initial workshop statement — refine steps in Guide Editor.",
            )
        )

    if is_elec and not safety_warnings:
        safety_warnings.append(
            "Isolate main supply only if safe for a competent person and verify zero voltage before inspecting conductors. Apprentices must never work on energized circuits."
        )

    if session_read.adaptive_state and session_read.adaptive_state.safety_alert.level == "critical":
        crit_msg = session_read.adaptive_state.safety_alert.warning_message
        if crit_msg and crit_msg not in safety_warnings:
            safety_warnings.insert(0, crit_msg)

    verification_notes = str(
        known.get("verification" if is_elec else "post_repair_verification") or ""
    )

    payload = KnowledgeGuideCreate(
        title=session_read.topic,
        summary=(
            problem_desc
            or f"Draft structured from adaptive interview session #{session_read.id}."
        ),
        equipment_details=equipment,
        problem_description=problem_desc,
        conditions=conditions,
        trade_id=session_read.trade_id,
        author_worker_id=session_read.worker_id,
        source_session_id=session_read.id,
        language_code=session_read.language_code,
        origin_type="demo_sample" if session_read.is_demo else "verified_capture",
        symptoms=symptoms,
        possible_causes=possible_causes,
        diagnostic_observations=observations,
        confirmed_findings=confirmed_findings,
        tools_required=tools_required,
        safety_warnings=safety_warnings,
        steps=steps,
        verification_notes=verification_notes,
    )
    return knowledge_service.create_guide(db, payload)
