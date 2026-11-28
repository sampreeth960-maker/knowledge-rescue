"""Worker and mechanic profile API endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.auth import AuthPrincipal, require_master_or_reviewer, resolve_worker_auth_role
from app.core.errors import ForbiddenError
from app.db.session import get_db
from app.models.trade import TradeCategory
from app.schemas.worker import WorkerCreate, WorkerRead, WorkerUpdate
from app.services import worker_service

router = APIRouter(
    prefix="/workers",
    tags=["Workers"],
    dependencies=[Depends(require_master_or_reviewer)],
)


@router.post(
    "",
    response_model=WorkerRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create worker profile",
)
def create_worker(
    payload: WorkerCreate,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> WorkerRead:
    """Register a worker profile (enforcing role separation on privileged tiers)."""
    if principal.demo_restricted and not payload.is_demo:
        raise ForbiddenError(
            "Temporary Round 2 demo sessions cannot create non-demo worker records."
        )
    trade = db.get(TradeCategory, payload.trade_id)
    target_auth_role = resolve_worker_auth_role(payload.role, trade.slug if trade else None)
    if target_auth_role == "electrician_reviewer" and principal.auth_role != "electrician_reviewer":
        raise ForbiddenError(
            "Only an authorized Electrician Reviewer may register qualified electrical reviewer profiles."
        )
    return worker_service.create_worker(db, payload)


@router.get("", response_model=List[WorkerRead], summary="List worker profiles")
def list_workers(
    trade_id: Optional[int] = Query(default=None, ge=1),
    role: Optional[str] = Query(default=None),
    is_demo: Optional[bool] = Query(default=None),
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> List[WorkerRead]:
    """List worker profiles with optional trade, role, and demo filters."""
    effective_is_demo = True if principal.demo_restricted else is_demo
    return worker_service.list_workers(db, trade_id=trade_id, role=role, is_demo=effective_is_demo)


@router.get("/{worker_id}", response_model=WorkerRead, summary="Get worker profile")
def get_worker(
    worker_id: int,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> WorkerRead:
    """Retrieve a single worker profile by ID."""
    worker = worker_service.get_worker(db, worker_id)
    if principal.demo_restricted and not worker.is_demo:
        raise ForbiddenError("Real worker records cannot be accessed through temporary demo access.")
    return worker


@router.patch("/{worker_id}", response_model=WorkerRead, summary="Update worker profile")
def update_worker(
    worker_id: int,
    payload: WorkerUpdate,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> WorkerRead:
    """Update fields on an existing worker profile without permitting role elevation."""
    existing = worker_service.get_worker(db, worker_id)
    if principal.demo_restricted and not existing.is_demo:
        raise ForbiddenError("Real worker records cannot be modified through temporary demo access.")
    if payload.role is not None:
        target_trade_id = payload.trade_id or existing.trade_id
        trade = db.get(TradeCategory, target_trade_id)
        target_auth_role = resolve_worker_auth_role(payload.role, trade.slug if trade else None)
        if target_auth_role == "electrician_reviewer" and principal.auth_role != "electrician_reviewer":
            raise ForbiddenError(
                "Only an authorized Electrician Reviewer may assign qualified electrical reviewer roles."
            )
    return worker_service.update_worker(db, worker_id, payload)
