"""Trade categories, languages, and workshop endpoints."""

from dataclasses import asdict
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.auth import AuthPrincipal, require_master_or_reviewer
from app.db.session import get_db
from app.schemas.trade import (
    LanguageRead,
    TradeCreate,
    TradeRead,
    WorkshopCreate,
    WorkshopRead,
)
from app.services import trade_service
from app.services.question_banks import get_question_bank_catalog, get_questions_for_trade

router = APIRouter(tags=["Trades, Languages & Workshops"])


@router.get(
    "/trades/question-banks/catalog",
    summary="List adaptive interview question bank counts and categories across all 5 trades",
)
def get_question_bank_catalog_route() -> Dict[str, Any]:
    """Return total counts, per-trade categories, and 12 completeness dimensions."""
    return get_question_bank_catalog()


@router.get(
    "/trades/{slug}/question-bank",
    summary="List modular adaptive interview questions strictly for one trade",
)
def get_trade_question_bank_route(slug: str) -> Dict[str, Any]:
    """Return the trade-isolated adaptive question bank for a given trade slug."""
    try:
        questions = get_questions_for_trade(slug)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return {
        "trade": slug,
        "total_questions": len(questions),
        "questions": [asdict(item) for item in questions],
    }


@router.get("/trades", response_model=List[TradeRead], summary="List trade categories")
def list_trades(
    active_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> List[TradeRead]:
    """Return configured skilled trades (pilot and extensible trades)."""
    return trade_service.list_trades(db, active_only=active_only)


@router.post(
    "/trades",
    response_model=TradeRead,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new trade category",
)
def create_trade(
    payload: TradeCreate,
    db: Session = Depends(get_db),
    _principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> TradeRead:
    """Register an additional skilled trade category."""
    return trade_service.create_trade(db, payload)


@router.get("/trades/{slug}", response_model=TradeRead, summary="Get trade category by slug")
def get_trade(slug: str, db: Session = Depends(get_db)) -> TradeRead:
    """Retrieve a single trade category profile by slug."""
    return trade_service.get_trade_by_slug(db, slug)


@router.get("/languages", response_model=List[LanguageRead], summary="List supported languages")
def list_languages(
    active_only: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> List[LanguageRead]:
    """Return supported interview and guide languages."""
    return trade_service.list_languages(db, active_only=active_only)


@router.get("/workshops", response_model=List[WorkshopRead], summary="List workshops")
def list_workshops(
    trade_id: Optional[int] = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    _principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> List[WorkshopRead]:
    """Return registered workshops."""
    return trade_service.list_workshops(db, trade_id=trade_id)


@router.post(
    "/workshops",
    response_model=WorkshopRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a workshop",
)
def create_workshop(
    payload: WorkshopCreate,
    db: Session = Depends(get_db),
    _principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> WorkshopRead:
    """Register a workshop or training center."""
    return trade_service.create_workshop(db, payload)
