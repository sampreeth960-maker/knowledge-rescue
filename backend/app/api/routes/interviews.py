"""Interview session creation, Q&A capture, and retrieval endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.auth import AuthPrincipal, require_master_or_reviewer
from app.db.session import get_db
from app.schemas.interview import (
    InterviewQACreate,
    InterviewQAUpdate,
    InterviewSessionCreate,
    InterviewSessionRead,
)
from app.schemas.knowledge import KnowledgeGuideRead
from app.services import interview_engine

router = APIRouter(
    prefix="/interviews",
    tags=["Interviews"],
    dependencies=[Depends(require_master_or_reviewer)],
)


@router.post(
    "",
    response_model=InterviewSessionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create interview session",
)
def create_interview_session(
    payload: InterviewSessionCreate,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> InterviewSessionRead:
    """Start a new voice-first or text-fallback interview session."""
    return interview_engine.create_interview_session(
        db, payload, default_worker_id=principal.worker_id
    )


@router.get("", response_model=List[InterviewSessionRead], summary="List interview sessions")
def list_interview_sessions(
    worker_id: Optional[int] = Query(default=None, ge=1),
    trade_id: Optional[int] = Query(default=None, ge=1),
    session_status: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
) -> List[InterviewSessionRead]:
    """List interview sessions with optional worker, trade, or status filters."""
    return interview_engine.list_interview_sessions(
        db,
        worker_id=worker_id,
        trade_id=trade_id,
        status=session_status,
    )


@router.get("/{session_id}", response_model=InterviewSessionRead, summary="Get interview session")
def get_interview_session(
    session_id: int,
    db: Session = Depends(get_db),
) -> InterviewSessionRead:
    """Retrieve an interview session including Q&A entries and assembled transcript."""
    return interview_engine.get_interview_session(db, session_id)


@router.post(
    "/{session_id}/qa",
    response_model=InterviewSessionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Append Q&A capture to interview session",
)
def append_interview_qa(
    session_id: int,
    payload: InterviewQACreate,
    db: Session = Depends(get_db),
) -> InterviewSessionRead:
    """Append a question/answer pair and update the deterministic transcript."""
    return interview_engine.append_interview_qa(db, session_id, payload)


@router.post(
    "/{session_id}/pause",
    response_model=InterviewSessionRead,
    summary="Pause interview session",
)
def pause_interview_session(
    session_id: int,
    db: Session = Depends(get_db),
) -> InterviewSessionRead:
    """Pause an active interview session and preserve adaptive state."""
    return interview_engine.pause_interview_session(db, session_id)


@router.post(
    "/{session_id}/resume",
    response_model=InterviewSessionRead,
    summary="Resume paused interview session",
)
def resume_interview_session(
    session_id: int,
    db: Session = Depends(get_db),
) -> InterviewSessionRead:
    """Resume a paused interview session without repeating answered questions."""
    return interview_engine.resume_interview_session(db, session_id)


@router.post(
    "/{session_id}/complete",
    response_model=InterviewSessionRead,
    summary="Complete interview session",
)
def complete_interview_session(
    session_id: int,
    db: Session = Depends(get_db),
) -> InterviewSessionRead:
    """Mark an interview session completed and finalize its transcript."""
    return interview_engine.complete_interview_session(db, session_id)


@router.patch(
    "/{session_id}/qa/{qa_id}",
    response_model=InterviewSessionRead,
    summary="Edit an interview answer while preserving original worker statement",
)
def update_interview_qa(
    session_id: int,
    qa_id: int,
    payload: InterviewQAUpdate,
    db: Session = Depends(get_db),
) -> InterviewSessionRead:
    """Refine a captured answer without discarding original_answer_text."""
    return interview_engine.update_interview_qa(db, session_id, qa_id, payload)


@router.post(
    "/{session_id}/generate-guide",
    response_model=KnowledgeGuideRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create draft guide from interview transcript",
)
def generate_guide_from_session(
    session_id: int,
    db: Session = Depends(get_db),
) -> KnowledgeGuideRead:
    """Deterministically structure a draft knowledge guide from session Q&A."""
    return interview_engine.generate_guide_from_session(db, session_id)
