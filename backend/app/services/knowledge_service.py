"""Knowledge guide lifecycle, immutable revisions, and apprentice access service."""

import json
import re
from datetime import datetime, timezone
from typing import Dict, List, Optional, Set
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ConflictError, ForbiddenError, NotFoundError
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


def _parse_steps(raw: str) -> List[GuideStep]:
    try:
        data = json.loads(raw or "[]")
        if isinstance(data, list):
            return [GuideStep.model_validate(item) for item in data]
    except (json.JSONDecodeError, ValueError):
        pass
    return []


def serialize_revision(rev: GuideRevision) -> GuideRevisionRead:
    """Convert a GuideRevision ORM instance into its API schema."""
    return GuideRevisionRead(
        id=rev.id,
        guide_id=rev.guide_id,
        revision_number=rev.revision_number,
        title=rev.title,
        summary=rev.summary,
        equipment_details=rev.equipment_details,
        problem_description=rev.problem_description,
        conditions=rev.conditions,
        symptoms=_parse_json_list(rev.symptoms_json),
        possible_causes=_parse_json_list(rev.possible_causes_json),
        diagnostic_observations=_parse_json_list(rev.diagnostic_observations_json),
        confirmed_findings=_parse_json_list(rev.confirmed_findings_json),
        tools_required=_parse_json_list(rev.tools_required_json),
        safety_warnings=_parse_json_list(rev.safety_warnings_json),
        steps=_parse_steps(rev.steps_json),
        verification_notes=rev.verification_notes,
        change_summary=rev.change_summary,
        edited_by_worker_id=rev.edited_by_worker_id,
        approval_status_at_revision=rev.approval_status_at_revision,
        is_published_snapshot=rev.is_published_snapshot,
        created_at=rev.created_at,
    )


def serialize_guide(guide: KnowledgeGuide) -> KnowledgeGuideRead:
    """Convert a KnowledgeGuide ORM instance into its API schema."""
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
    if db.get(TradeCategory, payload.trade_id) is None:
        raise NotFoundError(f"Trade category {payload.trade_id} was not found.")
    if db.get(WorkerProfile, payload.author_worker_id) is None:
        raise NotFoundError(f"Author worker {payload.author_worker_id} was not found.")
    if db.get(Language, payload.language_code) is None:
        raise NotFoundError(f"Language '{payload.language_code}' is not supported.")
    if payload.source_session_id is not None:
        if db.get(InterviewSession, payload.source_session_id) is None:
            raise NotFoundError(f"Interview session {payload.source_session_id} was not found.")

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
        title=guide.title,
        summary=guide.summary,
        equipment_details=payload.equipment_details.strip(),
        problem_description=payload.problem_description.strip(),
        conditions=payload.conditions.strip(),
        symptoms_json=json.dumps(payload.symptoms, ensure_ascii=False),
        possible_causes_json=json.dumps(payload.possible_causes, ensure_ascii=False),
        diagnostic_observations_json=json.dumps(
            payload.diagnostic_observations, ensure_ascii=False
        ),
        confirmed_findings_json=json.dumps(payload.confirmed_findings, ensure_ascii=False),
        tools_required_json=json.dumps(payload.tools_required, ensure_ascii=False),
        safety_warnings_json=json.dumps(payload.safety_warnings, ensure_ascii=False),
        steps_json=json.dumps([s.model_dump() for s in payload.steps], ensure_ascii=False),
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
    include_demo: bool = True,
) -> List[KnowledgeGuideRead]:
    """Return ONLY approved knowledge guides available to apprentices."""
    stmt = (
        select(KnowledgeGuide)
        .where(
            KnowledgeGuide.status == "approved",
            KnowledgeGuide.approved_revision_number.is_not(None),
        )
        .options(*_guide_query_options())
        .order_by(KnowledgeGuide.id)
    )
    if trade_id is not None:
        stmt = stmt.where(KnowledgeGuide.trade_id == trade_id)
    if not include_demo:
        stmt = stmt.where(KnowledgeGuide.is_demo.is_(False))

    guides = db.scalars(stmt).all()
    return [serialize_guide(g) for g in guides]


def get_apprentice_guide(db: Session, guide_id: int) -> KnowledgeGuideRead:
    """Retrieve a guide for an apprentice ONLY if it is currently approved."""
    guide = _load_guide(db, guide_id)
    if guide.status != "approved" or guide.approved_revision_number is None:
        raise ForbiddenError(
            "Only approved knowledge guides are accessible to apprentices.",
            details={"guide_id": guide_id, "current_status": guide.status},
        )
    return serialize_guide(guide)


def update_guide(
    db: Session, guide_id: int, payload: KnowledgeGuideUpdate
) -> KnowledgeGuideRead:
    """Edit a guide by creating a new immutable revision.

    If the guide is currently ``approved``, its previously approved revision
    snapshot remains untouched, a new revision is created, and the guide
    transitions to ``draft`` for re-review before replacing the approved guide.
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

    previous_status = guide.status
    next_status = "draft" if previous_status == "approved" else previous_status

    new_revision = GuideRevision(
        guide_id=guide.id,
        revision_number=new_rev_number,
        title=new_title,
        summary=new_summary,
        equipment_details=new_equipment,
        problem_description=new_problem,
        conditions=new_conditions,
        symptoms_json=json.dumps(new_symptoms, ensure_ascii=False),
        possible_causes_json=json.dumps(new_causes, ensure_ascii=False),
        diagnostic_observations_json=json.dumps(new_observations, ensure_ascii=False),
        confirmed_findings_json=json.dumps(new_findings, ensure_ascii=False),
        tools_required_json=json.dumps(new_tools, ensure_ascii=False),
        safety_warnings_json=json.dumps(new_warnings, ensure_ascii=False),
        steps_json=json.dumps(new_steps, ensure_ascii=False),
        verification_notes=new_notes,
        change_summary=payload.change_summary.strip(),
        edited_by_worker_id=payload.edited_by_worker_id or guide.author_worker_id,
        approval_status_at_revision=next_status,
        is_published_snapshot=False,
    )
    db.add(new_revision)

    guide.current_revision_number = new_rev_number
    guide.title = new_title
    guide.summary = new_summary
    guide.status = next_status

    if previous_status == "approved":
        db.add(
            GuideApprovalLog(
                guide_id=guide.id,
                revision_number=new_rev_number,
                from_status=previous_status,
                to_status=next_status,
                actor_worker_id=payload.edited_by_worker_id or guide.author_worker_id,
                notes=(
                    f"Created revision {new_rev_number} from approved revision "
                    f"{guide.approved_revision_number}; awaiting review."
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

    if target_status == "approved" and guide.trade and guide.trade.slug == "electrical-work":
        if not payload.qualified_electrical_review:
            raise ForbiddenError(
                "Electrician knowledge guides require qualified electrical review confirmation before approval."
            )
        if actor_worker is not None and actor_worker.role not in QUALIFIED_ELECTRICAL_REVIEW_ROLES:
            raise ForbiddenError(
                "Apprentices or non-electrical roles cannot approve electrical knowledge guides."
            )

    current_rev = next(
        (r for r in guide.revisions if r.revision_number == guide.current_revision_number),
        None,
    )
    if current_rev is None:
        raise ConflictError("Guide does not have an active revision.")

    if target_status == "approved":
        for rev in guide.revisions:
            rev.is_published_snapshot = rev.revision_number == guide.current_revision_number
        current_rev.approval_status_at_revision = "approved"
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
            notes=payload.notes.strip(),
        )
    )
    db.flush()
    return serialize_guide(_load_guide(db, guide.id))


def list_guide_revisions(db: Session, guide_id: int) -> List[GuideRevisionRead]:
    """Return full immutable revision history for a guide."""
    guide = _load_guide(db, guide_id)
    return [serialize_revision(rev) for rev in guide.revisions]


def list_guide_approval_logs(db: Session, guide_id: int) -> List[GuideApprovalLog]:
    """Return status transition audit log for a guide."""
    _load_guide(db, guide_id)
    return list(
        db.scalars(
            select(GuideApprovalLog)
            .where(GuideApprovalLog.guide_id == guide_id)
            .order_by(GuideApprovalLog.id)
        ).all()
    )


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
    """Persist an apprentice query and deterministically match only approved guides."""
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
            KnowledgeGuide.status == "approved",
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
        extra_text = ""
        if approved_rev is not None:
            extra_text = (
                f"{approved_rev.equipment_details} {approved_rev.problem_description} "
                f"{approved_rev.symptoms_json} {approved_rev.confirmed_findings_json}"
            )
        haystack = f"{guide.title} {guide.summary} {extra_text}".lower()
        score = sum(1 for tok in query_tokens if tok in haystack)
        if score > best_score:
            best_score = score
            best_guide = guide

    if best_guide is not None:
        summary = (
            f"Matched approved guide '{best_guide.title}' "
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
