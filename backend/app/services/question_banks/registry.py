"""Registry and trade-isolated lookup service for all 5 trade question banks."""

from functools import lru_cache
from typing import Dict, List, Optional, Tuple

from app.services.question_banks.base import (
    COMPLETENESS_DIMENSIONS,
    TradeQuestion,
    summarize_bank,
    validate_trade_questions,
)
from app.services.question_banks.carpentry import CARPENTRY_QUESTIONS
from app.services.question_banks.electrical_work import ELECTRICIAN_QUESTIONS
from app.services.question_banks.motorcycle_mechanics import MOTORCYCLE_QUESTIONS
from app.services.question_banks.plumbing import PLUMBING_QUESTIONS
from app.services.question_banks.welding import WELDING_QUESTIONS

QUESTION_BANKS_BY_TRADE: Dict[str, Tuple[TradeQuestion, ...]] = {
    "motorcycle-mechanics": MOTORCYCLE_QUESTIONS,
    "electrical-work": ELECTRICIAN_QUESTIONS,
    "carpentry": CARPENTRY_QUESTIONS,
    "plumbing": PLUMBING_QUESTIONS,
    "welding": WELDING_QUESTIONS,
}


@lru_cache(maxsize=1)
def _validated_index() -> Tuple[Dict[str, TradeQuestion], Dict[str, Tuple[TradeQuestion, ...]]]:
    """Validate every trade bank and build global ID index once on startup."""
    by_id: Dict[str, TradeQuestion] = {}
    for trade_slug, bank in QUESTION_BANKS_BY_TRADE.items():
        validate_trade_questions(trade_slug, bank)
        for item in bank:
            if item.question_id in by_id:
                raise ValueError(
                    f"Duplicate global question_id '{item.question_id}' across trade banks."
                )
            by_id[item.question_id] = item
    return by_id, QUESTION_BANKS_BY_TRADE


def get_questions_for_trade(trade_slug: str) -> Tuple[TradeQuestion, ...]:
    """Strictly return ONLY the question bank belonging to the specified trade."""
    _, banks = _validated_index()
    if trade_slug not in banks:
        raise ValueError(f"Unsupported trade slug '{trade_slug}'.")
    return banks[trade_slug]


def get_question_by_id(question_id: str, *, trade_slug: Optional[str] = None) -> Optional[TradeQuestion]:
    """Look up one question by ID, optionally enforcing strict trade isolation."""
    by_id, _ = _validated_index()
    item = by_id.get(question_id)
    if item is None:
        return None
    if trade_slug is not None and item.trade != trade_slug:
        return None
    return item


def get_question_bank_catalog() -> Dict[str, object]:
    """Return total counts, per-trade summaries, and completeness dimension metadata."""
    _, banks = _validated_index()
    per_trade: Dict[str, Dict[str, object]] = {}
    total_questions = 0
    for trade_slug, bank in banks.items():
        summary = summarize_bank(bank)
        per_trade[trade_slug] = summary
        total_questions += len(bank)

    return {
        "total_questions": total_questions,
        "trade_count": len(banks),
        "completeness_dimensions": [
            {"key": key, "label": label} for key, label in COMPLETENESS_DIMENSIONS
        ],
        "trades": per_trade,
    }


def list_trade_categories(trade_slug: str) -> List[str]:
    """Return ordered unique category names for one trade."""
    bank = get_questions_for_trade(trade_slug)
    return list(dict.fromkeys(q.category for q in bank))
