"""Knowledge guide lifecycle, revisions, and apprentice-approved endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.knowledge import (
    ApprenticeQueryCreate,
    ApprenticeQueryRead,
    GuideApprovalLogRead,
    GuideOriginType,
    GuideRevisionRead,
    GuideStatus,
    GuideStatusTransition,
    KnowledgeGuideCreate,
    KnowledgeGuideRead,
    KnowledgeGuideUpdate,
    PdfDocumentRead,
)
from app.services import knowledge_service

router = APIRouter(tags=["Knowledge Guides"])


@router.post(
    "/guides",
    response_model=KnowledgeGuideRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create knowledge guide draft",
)
def create_guide(
    payload: KnowledgeGuideCreate,
    db: Session = Depends(get_db),
) -> KnowledgeGuideRead:
    """Create a knowledge guide in draft status with initial revision 1."""
    return knowledge_service.create_guide(db, payload)


@router.get("/guides", response_model=List[KnowledgeGuideRead], summary="List knowledge guides")
def list_guides(
    guide_status: Optional[GuideStatus] = Query(default=None, alias="status"),
    trade_id: Optional[int] = Query(default=None, ge=1),
    origin_type: Optional[GuideOriginType] = Query(default=None),
    is_demo: Optional[bool] = Query(default=None),
    db: Session = Depends(get_db),
) -> List[KnowledgeGuideRead]:
    """List guides for authoring and review with status and origin filters."""
    return knowledge_service.list_guides(
        db,
        status=guide_status,
        trade_id=trade_id,
        origin_type=origin_type,
        is_demo=is_demo,
    )


@router.get(
    "/guides/{guide_id}",
    response_model=KnowledgeGuideRead,
    summary="Get knowledge guide",
)
def get_guide(guide_id: int, db: Session = Depends(get_db)) -> KnowledgeGuideRead:
    """Retrieve a guide for authoring/review inspection."""
    return knowledge_service.get_guide(db, guide_id)


@router.patch(
    "/guides/{guide_id}",
    response_model=KnowledgeGuideRead,
    summary="Edit knowledge guide (creates new revision)",
)
def update_guide(
    guide_id: int,
    payload: KnowledgeGuideUpdate,
    db: Session = Depends(get_db),
) -> KnowledgeGuideRead:
    """Update a guide by creating a new immutable revision.

    Editing an approved guide creates a new draft revision without overwriting
    the approved revision snapshot.
    """
    return knowledge_service.update_guide(db, guide_id, payload)


@router.post(
    "/guides/{guide_id}/status",
    response_model=KnowledgeGuideRead,
    summary="Transition knowledge guide lifecycle status",
)
def transition_guide_status(
    guide_id: int,
    payload: GuideStatusTransition,
    db: Session = Depends(get_db),
) -> KnowledgeGuideRead:
    """Transition a guide between draft, pending_review, approved, and archived."""
    return knowledge_service.transition_guide_status(db, guide_id, payload)


@router.get(
    "/guides/{guide_id}/revisions",
    response_model=List[GuideRevisionRead],
    summary="List guide revisions",
)
def list_guide_revisions(
    guide_id: int,
    db: Session = Depends(get_db),
) -> List[GuideRevisionRead]:
    """Retrieve immutable revision snapshots for a knowledge guide."""
    return knowledge_service.list_guide_revisions(db, guide_id)


@router.get(
    "/guides/{guide_id}/approval-logs",
    response_model=List[GuideApprovalLogRead],
    summary="List guide approval audit logs",
)
def list_guide_approval_logs(
    guide_id: int,
    db: Session = Depends(get_db),
) -> List[GuideApprovalLogRead]:
    """Retrieve status transition audit records for a knowledge guide."""
    return knowledge_service.list_guide_approval_logs(db, guide_id)


@router.get(
    "/guides/{guide_id}/pdfs",
    response_model=List[PdfDocumentRead],
    summary="List PDF export metadata for a guide",
)
def list_guide_pdfs(
    guide_id: int,
    db: Session = Depends(get_db),
) -> List[PdfDocumentRead]:
    """Retrieve generated PDF metadata associated with a guide."""
    return knowledge_service.list_guide_pdfs(db, guide_id)


@router.get(
    "/apprentice/guides",
    response_model=List[KnowledgeGuideRead],
    summary="List approved guides for apprentices",
)
def list_apprentice_guides(
    trade_id: Optional[int] = Query(default=None, ge=1),
    include_demo: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> List[KnowledgeGuideRead]:
    """Return ONLY approved knowledge guides safe for apprentice consumption."""
    return knowledge_service.list_apprentice_guides(
        db,
        trade_id=trade_id,
        include_demo=include_demo,
    )


@router.get(
    "/apprentice/guides/{guide_id}",
    response_model=KnowledgeGuideRead,
    summary="Get approved guide for apprentice",
)
def get_apprentice_guide(
    guide_id: int,
    db: Session = Depends(get_db),
) -> KnowledgeGuideRead:
    """Retrieve an approved guide for an apprentice; rejects unapproved guides."""
    return knowledge_service.get_apprentice_guide(db, guide_id)


@router.post(
    "/apprentice/queries",
    response_model=ApprenticeQueryRead,
    status_code=status.HTTP_201_CREATED,
    summary="Submit apprentice troubleshooting query",
)
def submit_apprentice_query(
    payload: ApprenticeQueryCreate,
    db: Session = Depends(get_db),
) -> ApprenticeQueryRead:
    """Record an apprentice query and match exclusively against approved guides."""
    return knowledge_service.record_apprentice_query(db, payload)


@router.get(
    "/apprentice/queries",
    response_model=List[ApprenticeQueryRead],
    summary="List recent apprentice queries",
)
def list_apprentice_queries(
    trade_id: Optional[int] = Query(default=None, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> List[ApprenticeQueryRead]:
    """Return recent apprentice troubleshooting queries for activity tracking."""
    return knowledge_service.list_apprentice_queries(db, trade_id=trade_id, limit=limit)
