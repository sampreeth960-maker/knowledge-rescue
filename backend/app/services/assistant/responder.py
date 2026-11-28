"""Deterministic grounded answer builder and explicit refusal generator."""

import re
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional

from app.models.trade import TradeCategory
from app.services.assistant.retrieval import RetrievedGuideHit
from app.services.assistant.safety import QuerySafetyEvaluation

TRANSPARENT_GROUNDING_NOTICE = (
    "Grounded strictly in verified, approved workshop knowledge guides using deterministic "
    "local retrieval (no external LLMs or general-purpose AI reasoning)."
)

BASELINE_REFUSAL = (
    "I don't have verified knowledge for this question yet. Please consult an experienced worker."
)


@dataclass
class GroundedSourceAttribution:
    """Structured answer content attributed strictly to a single approved guide revision."""

    guide_id: int
    revision_id: int
    revision_number: int
    approval_status: str
    title: str
    trade_name: str
    author_name: str
    workshop_name: str
    reviewer_name: str
    approved_at: Optional[str]
    relevance_score: float
    matched_terms: List[str]
    problem_description: str
    equipment_details: str
    circuit_or_location: str
    conditions: str
    symptoms: List[str]
    diagnostic_observations: List[str]
    diagnostic_history: List[str]
    possible_causes: List[str]
    confirmed_findings: List[str]
    tools_required: List[str]
    steps: List[Dict[str, Any]]
    safety_warnings: List[str]
    verification_notes: str
    missing_details: List[str]
    trade_metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class GroundedAssistantResponse:
    """Complete deterministic assistant response persisted with ApprenticeQuery."""

    grounded: bool
    is_refusal: bool
    transparent_notice: str
    refusal_message: str
    direct_answer: str
    electrical_safety_warning: str
    critical_hazards: List[str]
    language_note: str
    missing_details: List[str]
    trade_safety_warning: str = ""
    retrieved_guide_ids: List[int] = field(default_factory=list)
    retrieved_revision_ids: List[int] = field(default_factory=list)
    sources: List[GroundedSourceAttribution] = field(default_factory=list)
    response_summary: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def _detect_requested_missing_details(query_text: str, hit: RetrievedGuideHit) -> List[str]:
    q = query_text.lower()
    missing: List[str] = []

    if not hit.confirmed_findings:
        missing.append("Confirmed findings are not recorded in this approved guide.")
    if not hit.steps:
        missing.append("Step-by-step repair or work procedures are not recorded in this approved guide.")
    if ("tool" in q or "spanner" in q or "tester" in q or "meter" in q) and not hit.tools_required:
        missing.append("The approved guide does not list tools or test instruments for this question.")
    if ("verif" in q or "test" in q) and not hit.revision.verification_notes:
        missing.append("Post-work verification notes are not recorded in this approved guide.")
    if any(
        kw in q for kw in ("tolerance", "spec", "clearance", "torque", "ohm", "voltage", "mm")
    ):
        combined_text = (
            f"{hit.revision.problem_description} {' '.join(hit.diagnostic_observations)} "
            f"{' '.join(s.get('instruction', '') + ' ' + s.get('check_point', '') for s in hit.steps)}"
        ).lower()
        if not re.search(
            r"\b\d+(?:\.\d+)?\s*(?:mm|ohm|kohm|mohm|v|kv|volt|amp|amps|km/h|psi|nm)\b",
            combined_text,
        ):
            missing.append(
                "Exact numeric measurements or tolerances are not specified in this approved guide."
            )

    for field_key in hit.missing_fields:
        note = f"Uncaptured guide section: {field_key.replace('_', ' ')}."
        if note not in missing:
            missing.append(note)

    return missing


def _build_refusal_message(trade: Optional[TradeCategory]) -> str:
    slug = trade.slug if trade else ""
    if slug == "electrical-work":
        return (
            f"{BASELINE_REFUSAL} For Electrical Work, ask a qualified senior electrician "
            "and never improvise or work on energized circuits."
        )
    if slug == "motorcycle-mechanics":
        return (
            f"{BASELINE_REFUSAL} Ask a master motorcycle mechanic before attempting repairs "
            "or assuming unverified tolerances."
        )
    if slug == "carpentry":
        return (
            f"{BASELINE_REFUSAL} Consult an experienced carpenter before cutting timber, altering structural joinery, "
            "or operating power saws and routers."
        )
    if slug == "plumbing":
        return (
            f"{BASELINE_REFUSAL} Consult an experienced plumber before opening pressurized hot-water joints, "
            "concealed pipes, or confined drains."
        )
    if slug == "welding":
        return (
            f"{BASELINE_REFUSAL} Consult a certified welder/fabricator before striking an arc on load-bearing structures, "
            "galvanized sections, or pressure/fuel vessels."
        )
    return BASELINE_REFUSAL


def build_assistant_response(
    *,
    query_text: str,
    language_code: str,
    trade: Optional[TradeCategory],
    hits: List[RetrievedGuideHit],
    safety: QuerySafetyEvaluation,
) -> GroundedAssistantResponse:
    """Construct an attributed grounded response or explicit trade-safe refusal."""
    language_note = ""
    if language_code != "en":
        if hits:
            language_note = (
                f"Query submitted in language '{language_code}'. Approved guide sections are shown "
                "in their preserved original capture language without silent AI translation."
            )
        else:
            language_note = (
                f"No approved guide matched your '{language_code}' query via stored workshop keywords. "
                "Try rephrasing with key equipment or symptom terms, or consult an experienced worker."
            )

    if not hits:
        refusal_msg = _build_refusal_message(trade)
        summary = f"Refusal: {refusal_msg}"
        safety_prefix = " ".join(p for p in (safety.warning_message, safety.trade_safety_warning) if p)
        if safety_prefix:
            summary = f"{safety_prefix} Refusal: {refusal_msg}"
        return GroundedAssistantResponse(
            grounded=False,
            is_refusal=True,
            transparent_notice=TRANSPARENT_GROUNDING_NOTICE,
            refusal_message=refusal_msg,
            direct_answer=refusal_msg,
            electrical_safety_warning=safety.warning_message,
            trade_safety_warning=safety.trade_safety_warning,
            critical_hazards=list(safety.critical_hazards),
            language_note=language_note,
            missing_details=[],
            retrieved_guide_ids=[],
            retrieved_revision_ids=[],
            sources=[],
            response_summary=summary,
        )

    sources: List[GroundedSourceAttribution] = []
    all_missing: List[str] = []

    for hit in hits:
        guide = hit.guide
        rev = hit.revision
        author_name = guide.author_worker.full_name if guide.author_worker else "Senior Technician"
        workshop_name = (
            guide.author_worker.workshop.name
            if guide.author_worker and guide.author_worker.workshop
            else "Workshop Archive"
        )
        trade_name = guide.trade.name if guide.trade else (trade.name if trade else "Skilled Trade")
        reviewer_name = rev.reviewer_name_snapshot or "Approved Reviewer"

        # Enforce mandatory trade safety warnings without allowing formatting to suppress them
        safety_warnings = list(hit.safety_warnings)
        if (guide.trade and guide.trade.slug == "electrical-work") or safety.is_electrical_context:
            safety_policy = (
                "Never work on energized circuits. Only qualified personnel may isolate circuits "
                "and verify dead state before inspection."
            )
            if safety_policy not in safety_warnings:
                safety_warnings.insert(0, safety_policy)
        elif safety.trade_safety_warning and safety.trade_safety_warning not in safety_warnings:
            safety_warnings.insert(0, safety.trade_safety_warning)

        steps_out = list(hit.steps)
        if safety.blocks_live_procedure:
            steps_out = []

        missing_for_source = _detect_requested_missing_details(query_text, hit)
        for m in missing_for_source:
            if m not in all_missing:
                all_missing.append(m)

        sources.append(
            GroundedSourceAttribution(
                guide_id=guide.id,
                revision_id=rev.id,
                revision_number=rev.revision_number,
                approval_status="approved",
                title=rev.title,
                trade_name=trade_name,
                author_name=author_name,
                workshop_name=workshop_name,
                reviewer_name=reviewer_name,
                approved_at=guide.approved_at.isoformat() if guide.approved_at else None,
                relevance_score=hit.score,
                matched_terms=hit.matched_terms,
                problem_description=rev.problem_description or rev.summary,
                equipment_details=rev.equipment_details,
                circuit_or_location=rev.circuit_or_location,
                conditions=rev.conditions,
                symptoms=hit.symptoms,
                diagnostic_observations=hit.diagnostic_observations,
                diagnostic_history=hit.diagnostic_history,
                possible_causes=hit.possible_causes,
                confirmed_findings=hit.confirmed_findings,
                tools_required=hit.tools_required,
                steps=steps_out,
                safety_warnings=safety_warnings,
                verification_notes=rev.verification_notes,
                missing_details=missing_for_source,
                trade_metadata=dict(hit.trade_metadata),
            )
        )

    primary = sources[0]
    direct_parts: List[str] = [
        f"Based on approved guide '{primary.title}' (Revision {primary.revision_number}, "
        f"by {primary.author_name} at {primary.workshop_name}): "
        f"{primary.problem_description or 'See documented observations below.'}"
    ]
    if primary.confirmed_findings:
        direct_parts.append(f"Confirmed findings: {'; '.join(primary.confirmed_findings)}.")
    elif primary.possible_causes:
        direct_parts.append(
            "Note: No confirmed diagnosis is recorded in this guide; possible causes listed are "
            f"unconfirmed hypotheses ({'; '.join(primary.possible_causes)})."
        )
    if len(sources) > 1:
        others = ", ".join(f"'{s.title}' (Rev {s.revision_number})" for s in sources[1:])
        direct_parts.append(
            f"Additional matching approved guides are listed separately below ({others}); "
            "their observations are kept distinct and not merged."
        )
    if safety.blocks_live_procedure:
        direct_parts.append(
            "Step-by-step procedures were withheld because the query requested live energized testing."
        )

    direct_answer = " ".join(direct_parts)
    summary = direct_answer
    safety_prefix = " ".join(p for p in (safety.warning_message, safety.trade_safety_warning) if p)
    if safety_prefix:
        summary = f"{safety_prefix} {direct_answer}"

    return GroundedAssistantResponse(
        grounded=True,
        is_refusal=False,
        transparent_notice=TRANSPARENT_GROUNDING_NOTICE,
        refusal_message="",
        direct_answer=direct_answer,
        electrical_safety_warning=safety.warning_message,
        trade_safety_warning=safety.trade_safety_warning,
        critical_hazards=list(safety.critical_hazards),
        language_note=language_note,
        missing_details=all_missing,
        retrieved_guide_ids=[s.guide_id for s in sources],
        retrieved_revision_ids=[s.revision_id for s in sources],
        sources=sources,
        response_summary=summary,
    )
