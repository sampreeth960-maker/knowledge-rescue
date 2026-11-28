"""Safety evaluation for apprentice queries, electrical hazards, and live-work refusal."""

from dataclasses import dataclass
from typing import List, Sequence

from app.services.trade_profiles import evaluate_non_electrical_trade_safety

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
    ("exposed conductors", "exposed conductors"),
    ("exposed conductor", "exposed conductor"),
    ("exposed electrical", "exposed electrical conductor"),
    ("exposed wires", "exposed wires"),
    ("exposed wire", "exposed wire"),
    ("exposed wiring", "exposed wiring"),
    ("bare wire", "bare wire"),
    ("bare conductor", "bare conductor"),
    ("exposed terminal", "exposed terminal"),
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
    "circuit live",
    "work live",
    "live test",
    "energized circuit",
    "energised circuit",
    "while energized",
    "without isolating",
    "without turning off",
    "without switching off",
    "without shutting off",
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
    trade_safety_warning: str = ""


def evaluate_query_safety(
    *,
    query_text: str,
    trade_slug: str | None,
    retrieved_safety_warnings: Sequence[str] = (),
) -> QuerySafetyEvaluation:
    """Detect critical electrical hazards, live-testing requests, and trade-specific hazards."""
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
    trade_safety_msg = ""
    if trade_slug in ("carpentry", "plumbing", "welding"):
        trade_eval = evaluate_non_electrical_trade_safety(
            trade_slug, [query_text, *retrieved_safety_warnings]
        )
        trade_safety_msg = str(trade_eval.get("warning_message") or "")
        for h in trade_eval.get("hazards_detected") or []:
            if h not in seen:
                seen.add(h)
                found_hazards.append(h)

    if not is_elec:
        return QuerySafetyEvaluation(
            is_electrical_context=False,
            critical_hazards=found_hazards,
            requests_live_work=False,
            warning_message="",
            blocks_live_procedure=False,
            trade_safety_warning=trade_safety_msg,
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
        trade_safety_warning=trade_safety_msg,
    )
