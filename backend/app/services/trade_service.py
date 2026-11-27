"""Service functions for trade categories, languages, and workshops."""

import json
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.models.trade import Language, TradeCategory, Workshop
from app.schemas.trade import TradeCreate, TradeRead, WorkshopCreate


def _trade_to_schema(trade: TradeCategory) -> TradeRead:
    try:
        prompts = json.loads(trade.default_prompts_json or "[]")
        if not isinstance(prompts, list):
            prompts = []
    except json.JSONDecodeError:
        prompts = []

    return TradeRead(
        id=trade.id,
        slug=trade.slug,
        name=trade.name,
        description=trade.description,
        pilot_status=trade.pilot_status,
        is_active=trade.is_active,
        default_prompts=[str(p) for p in prompts],
        created_at=trade.created_at,
        updated_at=trade.updated_at,
    )


def list_trades(db: Session, *, active_only: bool = False) -> List[TradeRead]:
    """Return registered trade categories ordered by ID."""
    stmt = select(TradeCategory).order_by(TradeCategory.id)
    if active_only:
        stmt = stmt.where(TradeCategory.is_active.is_(True))
    trades = db.scalars(stmt).all()
    return [_trade_to_schema(t) for t in trades]


def get_trade_by_slug(db: Session, slug: str) -> TradeRead:
    """Fetch a single trade category by slug."""
    trade = db.scalar(select(TradeCategory).where(TradeCategory.slug == slug))
    if trade is None:
        raise NotFoundError(f"Trade category '{slug}' was not found.")
    return _trade_to_schema(trade)


def create_trade(db: Session, payload: TradeCreate) -> TradeRead:
    """Register a new trade category for extensibility across trades."""
    existing = db.scalar(select(TradeCategory).where(TradeCategory.slug == payload.slug))
    if existing is not None:
        raise ConflictError(f"Trade category with slug '{payload.slug}' already exists.")

    trade = TradeCategory(
        slug=payload.slug,
        name=payload.name.strip(),
        description=payload.description.strip(),
        pilot_status=payload.pilot_status,
        is_active=payload.is_active,
        default_prompts_json=json.dumps(payload.default_prompts, ensure_ascii=False),
    )
    db.add(trade)
    db.flush()
    db.refresh(trade)
    return _trade_to_schema(trade)


def list_languages(db: Session, *, active_only: bool = True) -> List[Language]:
    """Return supported languages."""
    stmt = select(Language).order_by(Language.code)
    if active_only:
        stmt = stmt.where(Language.is_active.is_(True))
    return list(db.scalars(stmt).all())


def list_workshops(db: Session, *, trade_id: Optional[int] = None) -> List[Workshop]:
    """Return workshops, optionally filtered by trade."""
    stmt = select(Workshop).order_by(Workshop.id)
    if trade_id is not None:
        stmt = stmt.where(Workshop.trade_id == trade_id)
    return list(db.scalars(stmt).all())


def create_workshop(db: Session, payload: WorkshopCreate) -> Workshop:
    """Create a workshop record after validating optional trade reference."""
    if payload.trade_id is not None:
        trade = db.get(TradeCategory, payload.trade_id)
        if trade is None:
            raise NotFoundError(f"Trade category {payload.trade_id} does not exist.")

    workshop = Workshop(
        name=payload.name.strip(),
        city=payload.city.strip(),
        state=payload.state.strip(),
        trade_id=payload.trade_id,
        address_notes=payload.address_notes.strip(),
        is_demo=payload.is_demo,
    )
    db.add(workshop)
    db.flush()
    db.refresh(workshop)
    return workshop
