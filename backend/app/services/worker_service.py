"""Service layer for worker and mechanic profile management."""

from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models.trade import Language, TradeCategory, Workshop
from app.models.worker import WorkerProfile
from app.schemas.worker import WorkerCreate, WorkerUpdate


def _validate_worker_references(
    db: Session,
    *,
    trade_id: Optional[int] = None,
    workshop_id: Optional[int] = None,
    language_code: Optional[str] = None,
) -> None:
    if trade_id is not None and db.get(TradeCategory, trade_id) is None:
        raise NotFoundError(f"Trade category {trade_id} was not found.")
    if workshop_id is not None and db.get(Workshop, workshop_id) is None:
        raise NotFoundError(f"Workshop {workshop_id} was not found.")
    if language_code is not None and db.get(Language, language_code) is None:
        raise NotFoundError(f"Language '{language_code}' is not supported.")


def create_worker(db: Session, payload: WorkerCreate) -> WorkerProfile:
    """Register a new worker profile after verifying foreign key references."""
    _validate_worker_references(
        db,
        trade_id=payload.trade_id,
        workshop_id=payload.workshop_id,
        language_code=payload.preferred_language_code,
    )

    worker = WorkerProfile(
        full_name=payload.full_name.strip(),
        role=payload.role,
        trade_id=payload.trade_id,
        workshop_id=payload.workshop_id,
        preferred_language_code=payload.preferred_language_code,
        years_experience=payload.years_experience,
        specialization=payload.specialization.strip(),
        bio=payload.bio.strip(),
        is_demo=payload.is_demo,
    )
    db.add(worker)
    db.flush()
    db.refresh(worker)
    return worker


def list_workers(
    db: Session,
    *,
    trade_id: Optional[int] = None,
    role: Optional[str] = None,
    is_demo: Optional[bool] = None,
) -> List[WorkerProfile]:
    """List worker profiles with optional filters."""
    stmt = select(WorkerProfile).order_by(WorkerProfile.id)
    if trade_id is not None:
        stmt = stmt.where(WorkerProfile.trade_id == trade_id)
    if role is not None:
        stmt = stmt.where(WorkerProfile.role == role)
    if is_demo is not None:
        stmt = stmt.where(WorkerProfile.is_demo.is_(is_demo))
    return list(db.scalars(stmt).all())


def get_worker(db: Session, worker_id: int) -> WorkerProfile:
    """Retrieve a worker profile by ID."""
    worker = db.get(WorkerProfile, worker_id)
    if worker is None:
        raise NotFoundError(f"Worker profile {worker_id} was not found.")
    return worker


def update_worker(db: Session, worker_id: int, payload: WorkerUpdate) -> WorkerProfile:
    """Update a worker profile cleanly."""
    worker = get_worker(db, worker_id)
    _validate_worker_references(
        db,
        trade_id=payload.trade_id,
        workshop_id=payload.workshop_id,
        language_code=payload.preferred_language_code,
    )

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(worker, field, value)

    db.flush()
    db.refresh(worker)
    return worker
