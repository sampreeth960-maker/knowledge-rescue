"""Safety evaluation for apprentice queries, electrical hazards, and live-work refusal."""

from dataclasses import dataclass
from typing import List, Sequence

CRITICAL_HAZARD_PATTERNS: tuple[tuple[str, str], ...] = (
    ("electric shock", "electric shock"),
    ("shock", "electric shock"),
    ("sparking", "sparks / arcing"),
    ("sparks", "sparks / arcing"),
    ("spark", "sparks / arcing"),
    ("arcing", "sparks / arcing"),
    ("burning smell", "burning smell"),
    ("burn smell", "burning smell"),
    ("burning", "burning / insulation heat"),
    ("smoke", "smoke"),
    ("overheating", "overheating"),
    ("overheat", "overheating"),
    ("hot breaker", "overheating breaker"),
    ("exposed conductor", "exposed conductor"),
    ("exposed wire", "exposed wire"),
    ("exposed wiring", "exposed wiring"),
    ("bare wire", "bare wire"),
    ("షాక్", "electric shock (te)"),
    ("మంట", "fire / sparks (te)"),
    ("కాలిపోయిన", "burning smell / charred part (te)"),
    ("करंट", "electric shock / live current (hi)"),
    ("झटका", "electric shock (hi)"),
    ("चिंगारी", "sparks (hi)"),
    ("जलने", "burning smell (hi)"),
)

LIVE_WORK_REQUEST_PATTERNS: tuple[str, ...] = (
    "test live",
    "check live",
    "measure live",
    "work live",
    "while energized",
    "without turning off",
    "without switching off",
    "bypass mcb",
    "bypass rccb",
    "bypass fuse",
    "touch bare",
    "touch exposed",
)

MANDATORY_ELECTRICAL_SAFETY_NOTICE = (
    "MANDATORY ELECTRICAL SAFETY: Never work on energized circuits or attempt live testing. "
    "Apprentices must stay clear of live conductors and obtain qualified electrical assistance. "
    "Only a competent, qualified electrician may isolate supply, lock out/tag out, and prove dead "
    "with calibrated instruments."
)

CRITICAL_HAZARD_WARNING_TEMPLATE = (
    "CRITICAL ELECTRICAL HAZARD ALERT ({hazards}): Treat this condition as immediately dangerous. "
    "Keep apprentices and all people away from the affected equipment immediately. Do NOT touch "
    "exposed conductors, switches, metal casings, or overheating breakers, and do NOT attempt live "
    "testing. Obtain qualified senior electrical assistance right away; only qualified personnel "
    "should isolate the main supply if safe to do so."
)


@dataclass(frozen=True)
class QuerySafetyEvaluation:
    """Result of deterministic safety evaluation on an apprentice query."""

    is_electrical_context: bool
    critical_hazards: List[str]
    requests_live_work: bool
    warning_message: str
    blocks_live_procedure: bool


def evaluate_query_safety(
    *,
    query_text: str,
    trade_slug: str | None,
    retrieved_safety_warnings: Sequence[str] = (),
) -> QuerySafetyEvaluation:
    """Detect critical electrical hazards and live-testing requests across query & guide text."""
    combined = f"{query_text} {' '.join(retrieved_safety_warnings)}".lower()
    query_lower = query_text.lower()

    found_hazards: List[str] = []
    seen = set()
    for needle, label in CRITICAL_HAZARD_PATTERNS:
        if needle in combined and label not in seen:
            seen.add(label)
            found_hazards.append(label)

    requests_live = any(pat in query_lower for pat in LIVE_WORK_REQUEST_PATTERNS)

    is_elec = trade_slug == "electrical-work" or bool(found_hazards) or requests_live
    if not is_elec:
        return QuerySafetyEvaluation(
            is_electrical_context=False,
            critical_hazards=[],
            requests_live_work=False,
            warning_message="",
            blocks_live_procedure=False,
        )

    parts: List[str] = []
    if found_hazards:
        parts.append(CRITICAL_HAZARD_WARNING_TEMPLATE.format(hazards=", ".join(found_hazards)))
    parts.append(MANDATORY_ELECTRICAL_SAFETY_NOTICE)
    if requests_live:
        parts.append(
            "LIVE-TESTING REFUSAL: Knowledge Rescue will never instruct apprentices to test, measure, "
            "or bypass energized circuits or protection devices."
        )

    return QuerySafetyEvaluation(
        is_electrical_context=True,
        critical_hazards=found_hazards,
        requests_live_work=requests_live,
        warning_message=" ".join(parts),
        blocks_live_procedure=requests_live,
    )
