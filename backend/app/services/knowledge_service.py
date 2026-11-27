"""Knowledge guide lifecycle, revision protection, checklists, and apprentice access."""

import json
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationAppError
from app.models.apprentice import ApprenticeQuery
from app.models.interview import InterviewSession
from app.models.knowledge import (
    GuideApprovalLog,
    GuideRevision,
    KnowledgeGuide,
    PdfDocument,
)
from app.models.trade import Language, TradeCategory
from app.models.worker import WorkerProfile
from app.schemas.knowledge import (
    ApprenticeQueryCreate,
    GuideApprovalLogRead,
    GuideRevisionRead,
    GuideStatusTransition,
    GuideStep,
    KnowledgeGuideCreate,
    KnowledgeGuideRead,
    KnowledgeGuideUpdate,
)

ALLOWED_STATUS_TRANSITIONS: Dict[str, Set[str]] = {
    "draft": {"pending_review", "archived"},
    "pending_review": {"approved", "draft", "archived"},
    "approved": {"archived", "pending_review"},
    "archived": {"draft"},
}

QUALIFIED_ELECTRICAL_REVIEW_ROLES: Set[str] = {
    "experienced_electrician",
    "master_worker",
    "reviewer",
}

APPRENTICE_ROLES: Set[str] = {
    "apprentice",
    "apprentice_mechanic",
    "apprentice_electrician",
}

MOTORCYCLE_CHECKLIST_KEYS: tuple[str, ...] = (
    "problem_accurate",
    "vehicle_info_correct",
    "observations_recorded",
    "causes_separated",
    "procedure_reviewed",
    "safety_present",
    "verification_documented",
)

ELECTRICIAN_CHECKLIST_KEYS: tuple[str, ...] = (
    "equipment_circuit_reviewed",
    "observations_accurate",
    "causes_separated",
    "no_live_circuit_instructions",
    "safety_warnings_correct",
    "qualified_electrician_review",
    "verification_documented",
)


def _slugify(title: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    base = cleaned[:100] or "knowledge-guide"
    return f"{base}-{uuid4().hex[:8]}"


def _parse_json_list(raw: str) -> List[str]:
    try:
        data = json.loads(raw or "[]")
        if isinstance(data, list):
            return [str(item) for item in data]
    except json.JSONDecodeError:
        pass
    return []


def _parse_json_dict(raw: str) -> Dict[str, Any]:
    try:
        data = json.loads(raw or "{}")
        if isinstance(data, dict):
            return data
    except json.JSONDecodeError:
        pass
    return {}


def _parse_correction_list(raw: str) -> List[Dict[str, Any]]:
    try:
        data = json.loads(raw or "[]")
        if isinstance(data, list):
            return [item for item in data if isinstance(item, dict)]
    except json.JSONDecodeError:
        pass
    return []


def _parse_steps(raw: str) -> List[GuideStep]:
    try:
        data = json.loads(raw or "[]")
        if isinstance(data, list):
            return [GuideStep.model_validate(item) for item in data]
    except (json.JSONDecodeError, ValueError):
        pass
    return []


def _compute_missing_fields(
    *,
    is_elec: bool,
    equipment_details: str,
    circuit_or_location: str,
    problem_description: str,
    conditions: str,
    symptoms: List[str],
    diagnostic_observations: List[str],
    tools_required: List[str],
    steps: List[Any],
    safety_warnings: List[str],
    verification_notes: str,
) -> List[str]:
    missing: List[str] = []
    if not equipment_details.strip():
        missing.append("electrical_system" if is_elec else "vehicle_make_model")
    if not circuit_or_location.strip():
        missing.append("circuit_location" if is_elec else "problem_location")
    if not problem_description.strip():
        missing.append("observed_fault" if is_elec else "problem_description")
    if not conditions.strip():
        missing.append("operating_conditions_load" if is_elec else "conditions_and_speed")
    if not symptoms:
        missing.append("symptoms")
    if not diagnostic_observations:
        missing.append("previous_observations" if is_elec else "diagnostic_observations")
    if not tools_required:
        missing.append("tools_and_equipment")
    if not steps:
        missing.append("work_performed" if is_elec else "repair_steps")
    if not safety_warnings:
        missing.append("safety_precautions")
    if not verification_notes.strip():
        missing.append("verification" if is_elec else "post_repair_verification")
    return missing


def serialize_revision(rev: GuideRevision) -> GuideRevisionRead:
    """Convert a GuideRevision ORM instance into its API schema."""
    checklist_raw = _parse_json_dict(rev.review_checklist_json)
    checklist_bools = {str(k): bool(v) for k, v in checklist_raw.items()}
    sources_raw = _parse_json_dict(rev.field_sources_json)
    sources_str = {str(k): str(v) for k, v in sources_raw.items()}

    return GuideRevisionRead(
        id=rev.id,
        guide_id=rev.guide_id,
        revision_number=rev.revision_number,
        parent_revision_number=rev.parent_revision_number,
        title=rev.title,
        summary=rev.summary,
        equipment_details=rev.equipment_details,
        circuit_or_location=rev.circuit_or_location,
        problem_description=rev.problem_description,
        conditions=rev.conditions,
        symptoms=_parse_json_list(rev.symptoms_json),
        possible_causes=_parse_json_list(rev.possible_causes_json),
        diagnostic_observations=_parse_json_list(rev.diagnostic_observations_json),
        diagnostic_history=_parse_json_list(rev.diagnostic_history_json),
        confirmed_findings=_parse_json_list(rev.confirmed_findings_json),
        tools_required=_parse_json_list(rev.tools_required_json),
        safety_warnings=_parse_json_list(rev.safety_warnings_json),
        steps=_parse_steps(rev.steps_json),
        missing_fields=_parse_json_list(rev.missing_fields_json),
        field_sources=sources_str,
        correction_history=_parse_correction_list(rev.correction_history_json),
        verification_notes=rev.verification_notes,
        change_summary=rev.change_summary,
        edited_by_worker_id=rev.edited_by_worker_id,
        reviewer_worker_id=rev.reviewer_worker_id,
        reviewer_name_snapshot=rev.reviewer_name_snapshot,
        reviewer_role_snapshot=rev.reviewer_role_snapshot,
        review_checklist=checklist_bools,
        approval_status_at_revision=rev.approval_status_at_revision,
        is_published_snapshot=rev.is_published_snapshot,
        created_at=rev.created_at,
    )


def serialize_guide(
    guide: KnowledgeGuide, *, apprentice_only: bool = False
) -> KnowledgeGuideRead:
    """Convert a KnowledgeGuide ORM instance into its API schema.

    When ``apprentice_only=True``, pending or unapproved revision content is
    strictly stripped so apprentices only see the approved revision snapshot.
    """
    revs_by_num = {rev.revision_number: rev for rev in guide.revisions}
    latest_rev = revs_by_num.get(guide.current_revision_number)
    approved_rev = (
        revs_by_num.get(guide.approved_revision_number)
        if guide.approved_revision_number is not None
        else None
    )

    workshop_name: Optional[str] = None
    if guide.author_worker is not None and guide.author_worker.workshop is not None:
        workshop_name = guide.author_worker.workshop.name

    transcript_text: Optional[str] = None
    if guide.source_session is not None and guide.source_session.transcript is not None:
        transcript_text = guide.source_session.transcript.raw_text

    if apprentice_only and approved_rev is not None:
        serialized_approved = serialize_revision(approved_rev)
        return KnowledgeGuideRead(
            id=guide.id,
            slug=guide.slug,
            title=approved_rev.title,
            summary=approved_rev.summary,
            trade_id=guide.trade_id,
            author_worker_id=guide.author_worker_id,
            source_session_id=guide.source_session_id,
            language_code=guide.language_code,
            status="approved",
            origin_type=guide.origin_type,
            is_demo=guide.is_demo,
            current_revision_number=approved_rev.revision_number,
            approved_revision_number=approved_rev.revision_number,
            approved_by_worker_id=guide.approved_by_worker_id,
            approved_at=guide.approved_at,
            created_at=guide.created_at,
            updated_at=guide.updated_at,
            trade_slug=guide.trade.slug if guide.trade else None,
            trade_name=guide.trade.name if guide.trade else None,
            author_name=guide.author_worker.full_name if guide.author_worker else None,
            workshop_name=workshop_name,
            source_transcript_text=transcript_text,
            latest_revision=serialized_approved,
            approved_revision=serialized_approved,
        )

    return KnowledgeGuideRead(
        id=guide.id,
        slug=guide.slug,
        title=guide.title,
        summary=guide.summary,
        trade_id=guide.trade_id,
        author_worker_id=guide.author_worker_id,
        source_session_id=guide.source_session_id,
        language_code=guide.language_code,
        status=guide.status,
        origin_type=guide.origin_type,
        is_demo=guide.is_demo,
        current_revision_number=guide.current_revision_number,
        approved_revision_number=guide.approved_revision_number,
        approved_by_worker_id=guide.approved_by_worker_id,
        approved_at=guide.approved_at,
        created_at=guide.created_at,
        updated_at=guide.updated_at,
        trade_slug=guide.trade.slug if guide.trade else None,
        trade_name=guide.trade.name if guide.trade else None,
        author_name=guide.author_worker.full_name if guide.author_worker else None,
        workshop_name=workshop_name,
        source_transcript_text=transcript_text,
        latest_revision=serialize_revision(latest_rev) if latest_rev else None,
        approved_revision=serialize_revision(approved_rev) if approved_rev else None,
    )


def _guide_query_options():
    return (
        selectinload(KnowledgeGuide.revisions),
        selectinload(KnowledgeGuide.trade),
        selectinload(KnowledgeGuide.author_worker).selectinload(WorkerProfile.workshop),
        selectinload(KnowledgeGuide.source_session).selectinload(InterviewSession.transcript),
    )


def _load_guide(db: Session, guide_id: int) -> KnowledgeGuide:
    stmt = (
        select(KnowledgeGuide)
        .where(KnowledgeGuide.id == guide_id)
        .options(*_guide_query_options())
        .execution_options(populate_existing=True)
    )
    guide = db.scalar(stmt)
    if guide is None:
        raise NotFoundError(f"Knowledge guide {guide_id} was not found.")
    return guide


def create_guide(db: Session, payload: KnowledgeGuideCreate) -> KnowledgeGuideRead:
    """Create a new knowledge guide in ``draft`` status with revision 1."""
    trade = db.get(TradeCategory, payload.trade_id)
    if trade is None:
        raise NotFoundError(f"Trade category {payload.trade_id} was not found.")
    if db.get(WorkerProfile, payload.author_worker_id) is None:
        raise NotFoundError(f"Author worker {payload.author_worker_id} was not found.")
    if db.get(Language, payload.language_code) is None:
        raise NotFoundError(f"Language '{payload.language_code}' is not supported.")
    if payload.source_session_id is not None:
        if db.get(InterviewSession, payload.source_session_id) is None:
            raise NotFoundError(f"Interview session {payload.source_session_id} was not found.")

    is_elec = trade.slug == "electrical-work"
    missing_fields = payload.missing_fields or _compute_missing_fields(
        is_elec=is_elec,
        equipment_details=payload.equipment_details,
        circuit_or_location=payload.circuit_or_location,
        problem_description=payload.problem_description,
        conditions=payload.conditions,
        symptoms=payload.symptoms,
        diagnostic_observations=payload.diagnostic_observations,
        tools_required=payload.tools_required,
        steps=payload.steps,
        safety_warnings=payload.safety_warnings,
        verification_notes=payload.verification_notes,
    )

    is_demo = payload.origin_type == "demo_sample"
    guide = KnowledgeGuide(
        slug=_slugify(payload.title),
        title=payload.title.strip(),
        summary=payload.summary.strip(),
        trade_id=payload.trade_id,
        author_worker_id=payload.author_worker_id,
        source_session_id=payload.source_session_id,
        language_code=payload.language_code,
        status="draft",
        origin_type=payload.origin_type,
        is_demo=is_demo,
        current_revision_number=1,
        approved_revision_number=None,
    )
    db.add(guide)
    db.flush()

    revision = GuideRevision(
        guide_id=guide.id,
        revision_number=1,
        parent_revision_number=None,
        title=guide.title,
        summary=guide.summary,
        equipment_details=payload.equipment_details.strip(),
        circuit_or_location=payload.circuit_or_location.strip(),
        problem_description=payload.problem_description.strip(),
        conditions=payload.conditions.strip(),
        symptoms_json=json.dumps(payload.symptoms, ensure_ascii=False),
        possible_causes_json=json.dumps(payload.possible_causes, ensure_ascii=False),
        diagnostic_observations_json=json.dumps(
            payload.diagnostic_observations, ensure_ascii=False
        ),
        diagnostic_history_json=json.dumps(payload.diagnostic_history, ensure_ascii=False),
        confirmed_findings_json=json.dumps(payload.confirmed_findings, ensure_ascii=False),
        tools_required_json=json.dumps(payload.tools_required, ensure_ascii=False),
        safety_warnings_json=json.dumps(payload.safety_warnings, ensure_ascii=False),
        steps_json=json.dumps([s.model_dump() for s in payload.steps], ensure_ascii=False),
        missing_fields_json=json.dumps(missing_fields, ensure_ascii=False),
        field_sources_json=json.dumps(payload.field_sources, ensure_ascii=False),
        correction_history_json=json.dumps(payload.correction_history, ensure_ascii=False),
        verification_notes=payload.verification_notes.strip(),
        change_summary="Initial draft capture",
        edited_by_worker_id=payload.author_worker_id,
        approval_status_at_revision="draft",
        is_published_snapshot=False,
    )
    db.add(revision)
    db.flush()

    return serialize_guide(_load_guide(db, guide.id))


def list_guides(
    db: Session,
    *,
    status: Optional[str] = None,
    trade_id: Optional[int] = None,
    origin_type: Optional[str] = None,
    is_demo: Optional[bool] = None,
) -> List[KnowledgeGuideRead]:
    """List knowledge guides for authors/reviewers with optional filters."""
    stmt = (
        select(KnowledgeGuide)
        .options(*_guide_query_options())
        .order_by(KnowledgeGuide.id)
    )
    if status is not None:
        stmt = stmt.where(KnowledgeGuide.status == status)
    if trade_id is not None:
        stmt = stmt.where(KnowledgeGuide.trade_id == trade_id)
    if origin_type is not None:
        stmt = stmt.where(KnowledgeGuide.origin_type == origin_type)
    if is_demo is not None:
        stmt = stmt.where(KnowledgeGuide.is_demo.is_(is_demo))

    guides = db.scalars(stmt).all()
    return [serialize_guide(g) for g in guides]


def get_guide(db: Session, guide_id: int) -> KnowledgeGuideRead:
    """Retrieve a guide by ID (author/reviewer view)."""
    return serialize_guide(_load_guide(db, guide_id))


def list_apprentice_guides(
    db: Session,
    *,
    trade_id: Optional[int] = None,
) -> List[KnowledgeGuideRead]:
    """Return ONLY genuinely verified, non-demo, approved knowledge guides.

    Draft, pending-review (never approved), archived, and demonstration guides
    are strictly excluded. Approved guides that have a newer pending revision
    continue serving their previously approved revision snapshot only.
    """
    stmt = (
        select(KnowledgeGuide)
        .where(
            KnowledgeGuide.is_demo.is_(False),
            KnowledgeGuide.origin_type == "verified_capture",
            KnowledgeGuide.status != "archived",
            KnowledgeGuide.approved_revision_number.is_not(None),
        )
        .options(*_guide_query_options())
        .order_by(KnowledgeGuide.id)
    )
    if trade_id is not None:
        stmt = stmt.where(KnowledgeGuide.trade_id == trade_id)

    guides = db.scalars(stmt).all()
    return [serialize_guide(g, apprentice_only=True) for g in guides]


def get_apprentice_guide(db: Session, guide_id: int) -> KnowledgeGuideRead:
    """Retrieve a verified approved guide for an apprentice.

    Rejects draft, never-approved pending_review, archived, and demo guides,
    and strips unapproved pending revisions from the response.
    """
    guide = _load_guide(db, guide_id)
    if guide.is_demo or guide.origin_type == "demo_sample":
        raise ForbiddenError(
            "Demonstration guides are not available as verified apprentice knowledge.",
            details={"guide_id": guide_id, "origin_type": guide.origin_type},
        )
    if guide.status == "archived" or guide.approved_revision_number is None:
        raise ForbiddenError(
            "Only approved knowledge guides are accessible to apprentices.",
            details={"guide_id": guide_id, "current_status": guide.status},
        )
    return serialize_guide(guide, apprentice_only=True)


def update_guide(
    db: Session, guide_id: int, payload: KnowledgeGuideUpdate
) -> KnowledgeGuideRead:
    """Edit a guide by creating a new immutable revision.

    When an ``approved`` guide (or one with a published approved revision) is
    edited, the approved revision remains untouched for apprentices, a new
    revision linked via ``parent_revision_number`` is created in
    ``pending_review`` status, and an audit log entry is recorded.
    """
    guide = _load_guide(db, guide_id)
    if guide.status == "archived":
        raise ConflictError("Archived guides must be restored to draft before editing.")

    if payload.edited_by_worker_id is not None:
        if db.get(WorkerProfile, payload.edited_by_worker_id) is None:
            raise NotFoundError(f"Editor worker {payload.edited_by_worker_id} was not found.")

    latest_rev = next(
        (r for r in guide.revisions if r.revision_number == guide.current_revision_number),
        None,
    )
    if latest_rev is None:
        raise ConflictError("Guide has no current revision to branch from.")

    new_rev_number = guide.current_revision_number + 1
    new_title = payload.title.strip() if payload.title is not None else latest_rev.title
    new_summary = payload.summary.strip() if payload.summary is not None else latest_rev.summary
    new_equipment = (
        payload.equipment_details.strip()
        if payload.equipment_details is not None
        else latest_rev.equipment_details
    )
    new_circuit_loc = (
        payload.circuit_or_location.strip()
        if payload.circuit_or_location is not None
        else latest_rev.circuit_or_location
    )
    new_problem = (
        payload.problem_description.strip()
        if payload.problem_description is not None
        else latest_rev.problem_description
    )
    new_conditions = (
        payload.conditions.strip()
        if payload.conditions is not None
        else latest_rev.conditions
    )
    new_symptoms = (
        payload.symptoms if payload.symptoms is not None else _parse_json_list(latest_rev.symptoms_json)
    )
    new_causes = (
        payload.possible_causes
        if payload.possible_causes is not None
        else _parse_json_list(latest_rev.possible_causes_json)
    )
    new_observations = (
        payload.diagnostic_observations
        if payload.diagnostic_observations is not None
        else _parse_json_list(latest_rev.diagnostic_observations_json)
    )
    new_diag_history = (
        payload.diagnostic_history
        if payload.diagnostic_history is not None
        else _parse_json_list(latest_rev.diagnostic_history_json)
    )
    new_findings = (
        payload.confirmed_findings
        if payload.confirmed_findings is not None
        else _parse_json_list(latest_rev.confirmed_findings_json)
    )
    new_tools = (
        payload.tools_required
        if payload.tools_required is not None
        else _parse_json_list(latest_rev.tools_required_json)
    )
    new_warnings = (
        payload.safety_warnings
        if payload.safety_warnings is not None
        else _parse_json_list(latest_rev.safety_warnings_json)
    )
    new_steps = (
        [s.model_dump() for s in payload.steps]
        if payload.steps is not None
        else [s.model_dump() for s in _parse_steps(latest_rev.steps_json)]
    )
    new_notes = (
        payload.verification_notes.strip()
        if payload.verification_notes is not None
        else latest_rev.verification_notes
    )

    is_elec = bool(guide.trade and guide.trade.slug == "electrical-work")
    new_missing = _compute_missing_fields(
        is_elec=is_elec,
        equipment_details=new_equipment,
        circuit_or_location=new_circuit_loc,
        problem_description=new_problem,
        conditions=new_conditions,
        symptoms=new_symptoms,
        diagnostic_observations=new_observations,
        tools_required=new_tools,
        steps=new_steps,
        safety_warnings=new_warnings,
        verification_notes=new_notes,
    )

    previous_status = guide.status
    has_published_approved = guide.approved_revision_number is not None
    next_status = "pending_review" if (previous_status == "approved" or has_published_approved) else previous_status

    new_revision = GuideRevision(
        guide_id=guide.id,
        revision_number=new_rev_number,
        parent_revision_number=latest_rev.revision_number,
        title=new_title,
        summary=new_summary,
        equipment_details=new_equipment,
        circuit_or_location=new_circuit_loc,
        problem_description=new_problem,
        conditions=new_conditions,
        symptoms_json=json.dumps(new_symptoms, ensure_ascii=False),
        possible_causes_json=json.dumps(new_causes, ensure_ascii=False),
        diagnostic_observations_json=json.dumps(new_observations, ensure_ascii=False),
        diagnostic_history_json=json.dumps(new_diag_history, ensure_ascii=False),
        confirmed_findings_json=json.dumps(new_findings, ensure_ascii=False),
        tools_required_json=json.dumps(new_tools, ensure_ascii=False),
        safety_warnings_json=json.dumps(new_warnings, ensure_ascii=False),
        steps_json=json.dumps(new_steps, ensure_ascii=False),
        missing_fields_json=json.dumps(new_missing, ensure_ascii=False),
        field_sources_json=latest_rev.field_sources_json,
        correction_history_json=latest_rev.correction_history_json,
        verification_notes=new_notes,
        change_summary=payload.change_summary.strip(),
        edited_by_worker_id=payload.edited_by_worker_id or guide.author_worker_id,
        approval_status_at_revision=next_status,
        is_published_snapshot=False,
    )
    db.add(new_revision)

    guide.current_revision_number = new_rev_number
    guide.status = next_status
    # Keep published guide header synced only when no approved version exists yet;
    # otherwise the approved snapshot stays preserved until the new revision is approved.
    if not has_published_approved:
        guide.title = new_title
        guide.summary = new_summary

    if previous_status == "approved" or has_published_approved:
        db.add(
            GuideApprovalLog(
                guide_id=guide.id,
                revision_number=new_rev_number,
                from_status=previous_status,
                to_status=next_status,
                actor_worker_id=payload.edited_by_worker_id or guide.author_worker_id,
                notes=(
                    f"Created pending_review revision {new_rev_number} (parent rev {latest_rev.revision_number}); "
                    f"approved revision {guide.approved_revision_number} preserved for apprentices."
                ),
            )
        )

    db.flush()
    return serialize_guide(_load_guide(db, guide.id))


def transition_guide_status(
    db: Session, guide_id: int, payload: GuideStatusTransition
) -> KnowledgeGuideRead:
    """Transition a knowledge guide through its lifecycle state machine."""
    guide = _load_guide(db, guide_id)
    current_status = guide.status
    target_status = payload.target_status

    actor_worker: Optional[WorkerProfile] = None
    if payload.actor_worker_id is not None:
        actor_worker = db.get(WorkerProfile, payload.actor_worker_id)
        if actor_worker is None:
            raise NotFoundError(f"Actor worker {payload.actor_worker_id} was not found.")

    if current_status == target_status:
        raise ConflictError(f"Knowledge guide is already in '{target_status}' status.")

    allowed = ALLOWED_STATUS_TRANSITIONS.get(current_status, set())
    if target_status not in allowed:
        raise ConflictError(
            f"Cannot transition guide from '{current_status}' to '{target_status}'.",
            details={"allowed_transitions": sorted(allowed)},
        )

    current_rev = next(
        (r for r in guide.revisions if r.revision_number == guide.current_revision_number),
        None,
    )
    if current_rev is None:
        raise ConflictError("Guide does not have an active revision.")

    is_elec = bool(guide.trade and guide.trade.slug == "electrical-work")

    if target_status == "approved":
        if actor_worker is None:
            raise ForbiddenError("Approving a knowledge guide requires an identified reviewer.")
        if actor_worker.role in APPRENTICE_ROLES:
            raise ForbiddenError(
                "Apprentice profiles are not authorized to approve knowledge guides."
            )
        if is_elec:
            if not payload.qualified_electrical_review:
                raise ForbiddenError(
                    "Electrician knowledge guides require qualified electrical review confirmation before approval."
                )
            if actor_worker.role not in QUALIFIED_ELECTRICAL_REVIEW_ROLES:
                raise ForbiddenError(
                    "Only an experienced electrician or qualified electrical reviewer may approve electrical knowledge guides."
                )

        if payload.checklist:
            required_keys = (
                ELECTRICIAN_CHECKLIST_KEYS if is_elec else MOTORCYCLE_CHECKLIST_KEYS
            )
            missing_checks = [k for k in required_keys if not payload.checklist.get(k)]
            if missing_checks:
                raise ValidationAppError(
                    "All mandatory verification checklist items must be completed before approval.",
                    details={"unchecked_items": missing_checks},
                )

        for rev in guide.revisions:
            rev.is_published_snapshot = rev.revision_number == guide.current_revision_number
        current_rev.approval_status_at_revision = "approved"
        current_rev.reviewer_worker_id = actor_worker.id
        current_rev.reviewer_name_snapshot = actor_worker.full_name
        current_rev.reviewer_role_snapshot = actor_worker.role
        current_rev.review_checklist_json = json.dumps(payload.checklist, ensure_ascii=False)

        guide.title = current_rev.title
        guide.summary = current_rev.summary
        guide.approved_revision_number = guide.current_revision_number
        guide.approved_by_worker_id = payload.actor_worker_id
        guide.approved_at = datetime.now(timezone.utc)
    else:
        current_rev.approval_status_at_revision = target_status

    guide.status = target_status
    db.add(
        GuideApprovalLog(
            guide_id=guide.id,
            revision_number=guide.current_revision_number,
            from_status=current_status,
            to_status=target_status,
            actor_worker_id=payload.actor_worker_id,
            reviewer_role_snapshot=actor_worker.role if actor_worker else "",
            checklist_json=json.dumps(payload.checklist, ensure_ascii=False),
            notes=payload.notes.strip(),
        )
    )
    db.flush()
    return serialize_guide(_load_guide(db, guide.id))


def list_guide_revisions(db: Session, guide_id: int) -> List[GuideRevisionRead]:
    """Return full immutable revision history for a guide."""
    guide = _load_guide(db, guide_id)
    return [serialize_revision(rev) for rev in guide.revisions]


def list_guide_approval_logs(db: Session, guide_id: int) -> List[GuideApprovalLogRead]:
    """Return status transition audit log for a guide."""
    _load_guide(db, guide_id)
    logs = list(
        db.scalars(
            select(GuideApprovalLog)
            .where(GuideApprovalLog.guide_id == guide_id)
            .order_by(GuideApprovalLog.id)
        ).all()
    )
    return [
        GuideApprovalLogRead(
            id=log.id,
            guide_id=log.guide_id,
            revision_number=log.revision_number,
            from_status=log.from_status,
            to_status=log.to_status,
            actor_worker_id=log.actor_worker_id,
            reviewer_role_snapshot=log.reviewer_role_snapshot,
            checklist={
                str(k): bool(v)
                for k, v in _parse_json_dict(log.checklist_json).items()
            },
            notes=log.notes,
            created_at=log.created_at,
        )
        for log in logs
    ]


def list_guide_pdfs(db: Session, guide_id: int) -> List[PdfDocument]:
    """Return generated PDF metadata records for a guide."""
    _load_guide(db, guide_id)
    return list(
        db.scalars(
            select(PdfDocument)
            .where(PdfDocument.guide_id == guide_id)
            .order_by(PdfDocument.id)
        ).all()
    )


def list_apprentice_queries(
    db: Session,
    *,
    trade_id: Optional[int] = None,
    limit: int = 20,
) -> List[ApprenticeQuery]:
    """Return recent apprentice queries for learning activity history."""
    stmt = select(ApprenticeQuery).order_by(ApprenticeQuery.id.desc()).limit(limit)
    if trade_id is not None:
        stmt = stmt.where(ApprenticeQuery.trade_id == trade_id)
    return list(db.scalars(stmt).all())


def record_apprentice_query(
    db: Session, payload: ApprenticeQueryCreate
) -> ApprenticeQuery:
    """Persist an apprentice query and match exclusively verified approved guides."""
    trade: Optional[TradeCategory] = None
    if payload.apprentice_worker_id is not None:
        if db.get(WorkerProfile, payload.apprentice_worker_id) is None:
            raise NotFoundError(f"Worker profile {payload.apprentice_worker_id} was not found.")
    if payload.trade_id is not None:
        trade = db.get(TradeCategory, payload.trade_id)
        if trade is None:
            raise NotFoundError(f"Trade category {payload.trade_id} was not found.")
    if db.get(Language, payload.language_code) is None:
        raise NotFoundError(f"Language '{payload.language_code}' is not supported.")

    stmt = (
        select(KnowledgeGuide)
        .where(
            KnowledgeGuide.is_demo.is_(False),
            KnowledgeGuide.origin_type == "verified_capture",
            KnowledgeGuide.status != "archived",
            KnowledgeGuide.approved_revision_number.is_not(None),
        )
        .options(selectinload(KnowledgeGuide.revisions))
    )
    if payload.trade_id is not None:
        stmt = stmt.where(KnowledgeGuide.trade_id == payload.trade_id)

    approved_guides = list(db.scalars(stmt).all())
    query_tokens = {
        tok for tok in re.findall(r"[a-z0-9]+", payload.query_text.lower()) if len(tok) >= 3
    }

    best_guide: Optional[KnowledgeGuide] = None
    best_score = 0
    for guide in approved_guides:
        approved_rev = next(
            (r for r in guide.revisions if r.revision_number == guide.approved_revision_number),
            None,
        )
        if approved_rev is None:
            continue
        extra_text = (
            f"{approved_rev.equipment_details} {approved_rev.circuit_or_location} "
            f"{approved_rev.problem_description} {approved_rev.symptoms_json} "
            f"{approved_rev.confirmed_findings_json}"
        )
        haystack = f"{approved_rev.title} {approved_rev.summary} {extra_text}".lower()
        score = sum(1 for tok in query_tokens if tok in haystack)
        if score > best_score:
            best_score = score
            best_guide = guide

    if best_guide is not None:
        approved_rev = next(
            r for r in best_guide.revisions if r.revision_number == best_guide.approved_revision_number
        )
        summary = (
            f"Matched verified approved guide '{approved_rev.title}' "
            f"(origin: {best_guide.origin_type}, revision {best_guide.approved_revision_number})."
        )
    else:
        if trade and trade.slug == "electrical-work":
            summary = (
                "No approved Electrical Work knowledge guide matches this question yet. "
                "Refusal: do not improvise or work on energized circuits — isolate supply and consult a qualified senior electrician."
            )
        elif trade and trade.slug == "motorcycle-mechanics":
            summary = (
                "No approved Motorcycle Mechanics knowledge guide matches this question yet. "
                "Refusal: do not guess repair tolerances — ask a master mechanic before proceeding."
            )
        else:
            summary = (
                "No approved knowledge guide matches this question yet. "
                "Refusal: unverified repair advice cannot be generated."
            )

    record = ApprenticeQuery(
        apprentice_worker_id=payload.apprentice_worker_id,
        trade_id=payload.trade_id,
        language_code=payload.language_code,
        query_text=payload.query_text.strip(),
        matched_guide_id=best_guide.id if best_guide else None,
        response_summary=summary,
    )
    db.add(record)
    db.flush()
    db.refresh(record)
    return record
