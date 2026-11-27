"""Deterministic local knowledge guide generator from adaptive interviews.

Converts captured facts, Q&A history, original transcripts, corrections,
worker/workshop attribution, and trade safety rules into draft guides without
inventing steps, tools, measurements, or confirmed diagnoses.
"""

from typing import Any, Dict, List

from app.schemas.interview import InterviewSessionRead
from app.schemas.knowledge import GuideStep, KnowledgeGuideCreate


def _as_list(value: Any) -> List[str]:
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    return []


def _find_qa_source(
    session: InterviewSessionRead,
    target_keys: tuple[str, ...],
    fallback_note: str,
) -> str:
    matches: List[str] = []
    for qa in session.qa_entries:
        base_key = qa.question_key.removeprefix("clarify_").removeprefix("resolve_conflict_")
        if base_key in target_keys and qa.status_tag == "answered":
            tag = f"Q{qa.sequence_no}"
            if qa.original_answer_text and qa.original_answer_text != qa.answer_text:
                tag = f"Q{qa.sequence_no} (corrected from original statement)"
            matches.append(tag)
    if matches:
        return ", ".join(matches)
    return fallback_note


def build_guide_payload_from_interview(
    session: InterviewSessionRead,
    trade_slug: str,
) -> KnowledgeGuideCreate:
    """Build a structured Motorcycle Mechanic or Electrical Work draft guide."""
    is_elec = trade_slug == "electrical-work"
    adaptive = session.adaptive_state
    known: Dict[str, Any] = dict(adaptive.known_facts) if adaptive else {}

    if is_elec:
        equipment = str(known.get("electrical_system") or session.equipment_or_vehicle or "").strip()
        circuit_location = str(known.get("circuit_location") or "").strip()
        problem_desc = str(known.get("observed_fault") or session.initial_problem or "").strip()
        conditions = str(known.get("operating_conditions_load") or "").strip()
        observations = _as_list(known.get("previous_observations"))
        diagnostic_history = _as_list(known.get("diagnostic_history"))
        possible_causes = _as_list(known.get("suspected_causes"))
        raw_steps = _as_list(known.get("work_performed"))
        verification_notes = str(known.get("verification") or "").strip()
    else:
        equipment = str(known.get("vehicle_make_model") or session.equipment_or_vehicle or "").strip()
        circuit_location = str(known.get("problem_location") or "").strip()
        problem_desc = str(known.get("problem_description") or session.initial_problem or "").strip()
        conditions = str(known.get("conditions_and_speed") or "").strip()
        observations = _as_list(known.get("diagnostic_observations"))
        diagnostic_history = []
        possible_causes = _as_list(known.get("possible_causes"))
        raw_steps = _as_list(known.get("repair_steps"))
        verification_notes = str(known.get("post_repair_verification") or "").strip()

    symptoms = _as_list(known.get("symptoms"))
    confirmed_findings = _as_list(known.get("confirmed_findings"))
    tools_required = _as_list(known.get("tools_and_equipment"))
    safety_warnings = _as_list(known.get("safety_precautions"))

    # Never invent steps, tools, or diagnoses. Only build steps from captured answers.
    steps: List[GuideStep] = []
    for idx, step_text in enumerate(raw_steps):
        source_tag = _find_qa_source(
            session,
            ("work_performed", "repair_steps"),
            "Worker interview response",
        )
        steps.append(
            GuideStep(
                step_number=idx + 1,
                instruction=step_text,
                check_point=f"Traceable to {source_tag}",
            )
        )

    # Preserve critical electrical safety warnings if triggered, without inventing repair steps.
    if adaptive and adaptive.safety_alert.level == "critical":
        crit = adaptive.safety_alert.warning_message
        if crit and crit not in safety_warnings:
            safety_warnings.insert(0, crit)
    elif is_elec and not safety_warnings:
        safety_warnings.append(
            "Safety policy reminder: never work on energized circuits; only competent personnel should isolate supply safely before qualified electrical review."
        )

    # Explicitly track missing fields so incomplete drafts never hide gaps.
    missing_fields: List[str] = []
    if not equipment:
        missing_fields.append("electrical_system" if is_elec else "vehicle_make_model")
    if is_elec and not circuit_location:
        missing_fields.append("circuit_location")
    if not is_elec and not circuit_location:
        missing_fields.append("problem_location")
    if not problem_desc:
        missing_fields.append("observed_fault" if is_elec else "problem_description")
    if not conditions:
        missing_fields.append("operating_conditions_load" if is_elec else "conditions_and_speed")
    if not symptoms:
        missing_fields.append("symptoms")
    if not observations:
        missing_fields.append("previous_observations" if is_elec else "diagnostic_observations")
    if not tools_required:
        missing_fields.append("tools_and_equipment")
    if not steps:
        missing_fields.append("work_performed" if is_elec else "repair_steps")
    if not safety_warnings:
        missing_fields.append("safety_precautions")
    if not verification_notes:
        missing_fields.append("verification" if is_elec else "post_repair_verification")

    # Preserve provenance map for every important field
    field_sources: Dict[str, str] = {}
    if equipment:
        field_sources["equipment_details"] = _find_qa_source(
            session,
            ("electrical_system", "vehicle_make_model"),
            "Initial recording metadata / statement",
        )
    if circuit_location:
        field_sources["circuit_or_location"] = _find_qa_source(
            session,
            ("circuit_location", "problem_location"),
            "Initial statement / interview extraction",
        )
    if problem_desc:
        field_sources["problem_description"] = (
            "Initial worker statement" if session.initial_problem else "Interview topic"
        )
    if conditions:
        field_sources["conditions"] = _find_qa_source(
            session,
            ("operating_conditions_load", "conditions_and_speed"),
            "Initial statement / interview extraction",
        )
    if symptoms:
        field_sources["symptoms"] = _find_qa_source(
            session, ("symptoms",), "Initial statement / symptom capture"
        )
    if observations:
        field_sources["diagnostic_observations"] = _find_qa_source(
            session,
            ("previous_observations", "diagnostic_observations"),
            "Interview observation capture",
        )
    if diagnostic_history:
        field_sources["diagnostic_history"] = _find_qa_source(
            session, ("diagnostic_history",), "Interview diagnostic history"
        )
    if possible_causes:
        field_sources["possible_causes"] = _find_qa_source(
            session,
            ("suspected_causes", "possible_causes"),
            "Worker hypothesis (unconfirmed)",
        )
    if confirmed_findings:
        field_sources["confirmed_findings"] = _find_qa_source(
            session, ("confirmed_findings",), "Worker confirmed finding"
        )
    if tools_required:
        field_sources["tools_required"] = _find_qa_source(
            session, ("tools_and_equipment",), "Interview tool list"
        )
    if steps:
        field_sources["steps"] = _find_qa_source(
            session,
            ("work_performed", "repair_steps"),
            "Interview procedure steps",
        )
    if safety_warnings:
        field_sources["safety_warnings"] = _find_qa_source(
            session,
            ("safety_precautions",),
            "Trade safety policy & hazard detection",
        )
    if verification_notes:
        field_sources["verification_notes"] = _find_qa_source(
            session,
            ("verification", "post_repair_verification"),
            "Interview verification statement",
        )

    correction_history = list(adaptive.correction_history) if adaptive else []

    return KnowledgeGuideCreate(
        title=session.topic,
        summary=problem_desc or f"Draft generated from interview session #{session.id}.",
        equipment_details=equipment,
        circuit_or_location=circuit_location,
        problem_description=problem_desc,
        conditions=conditions,
        trade_id=session.trade_id,
        author_worker_id=session.worker_id,
        source_session_id=session.id,
        language_code=session.language_code,
        origin_type="demo_sample" if session.is_demo else "verified_capture",
        symptoms=symptoms,
        possible_causes=possible_causes,
        diagnostic_observations=observations,
        diagnostic_history=diagnostic_history,
        confirmed_findings=confirmed_findings,
        tools_required=tools_required,
        safety_warnings=safety_warnings,
        steps=steps,
        missing_fields=missing_fields,
        field_sources=field_sources,
        correction_history=correction_history,
        verification_notes=verification_notes,
    )
