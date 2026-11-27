"""Worker and mechanic profile API endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.worker import WorkerCreate, WorkerRead, WorkerUpdate
from app.services import worker_service

router = APIRouter(prefix="/workers", tags=["Workers"])


@router.post(
    "",
    response_model=WorkerRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create worker profile",
)
def create_worker(
    payload: WorkerCreate,
    db: Session = Depends(get_db),
) -> WorkerRead:
    """Register a master mechanic, electrician, or apprentice profile."""
    return worker_service.create_worker(db, payload)


@router.get("", response_model=List[WorkerRead], summary="List worker profiles")
def list_workers(
    trade_id: Optional[int] = Query(default=None, ge=1),
    role: Optional[str] = Query(default=None),
    is_demo: Optional[bool] = Query(default=None),
    db: Session = Depends(get_db),
) -> List[WorkerRead]:
    """List worker profiles with optional trade, role, and demo filters."""
    return worker_service.list_workers(db, trade_id=trade_id, role=role, is_demo=is_demo)


@router.get("/{worker_id}", response_model=WorkerRead, summary="Get worker profile")
def get_worker(worker_id: int, db: Session = Depends(get_db)) -> WorkerRead:
    """Retrieve a single worker profile by ID."""
    return worker_service.get_worker(db, worker_id)


@router.patch("/{worker_id}", response_model=WorkerRead, summary="Update worker profile")
def update_worker(
    worker_id: int,
    payload: WorkerUpdate,
    db: Session = Depends(get_db),
) -> WorkerRead:
    """Update fields on an existing worker profile."""
    return worker_service.update_worker(db, worker_id, payload)
