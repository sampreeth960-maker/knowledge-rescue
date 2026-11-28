"""Deterministic local knowledge guide generator from adaptive interviews.

Converts captured facts, Q&A history, original transcripts, corrections,
worker/workshop attribution, and trade safety rules across all five supported
trades into structured draft guides without inventing facts.
"""

from typing import Any, Dict, List

from app.schemas.interview import InterviewSessionRead
from app.schemas.knowledge import GuideStep, KnowledgeGuideCreate
from app.services.trade_profiles import extract_trade_metadata_from_known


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
    """Build a structured draft guide tailored to the worker's registered trade."""
    adaptive = session.adaptive_state
    known: Dict[str, Any] = dict(adaptive.known_facts) if adaptive else {}
    trade_metadata = extract_trade_metadata_from_known(trade_slug, known)

    if trade_slug == "electrical-work":
        equipment = str(known.get("electrical_system") or session.equipment_or_vehicle or "").strip()
        circuit_location = str(known.get("circuit_location") or "").strip()
        problem_desc = str(known.get("observed_fault") or session.initial_problem or "").strip()
        conditions = str(known.get("operating_conditions_load") or "").strip()
        observations = _as_list(known.get("previous_observations"))
        diagnostic_history = _as_list(known.get("diagnostic_history"))
        possible_causes = _as_list(known.get("suspected_causes"))
        raw_steps = _as_list(known.get("work_performed"))
        verification_notes = str(known.get("verification") or "").strip()
        step_keys = ("work_performed",)
        equip_keys = ("electrical_system",)
        loc_keys = ("circuit_location",)
        cond_keys = ("operating_conditions_load",)
        obs_keys = ("previous_observations",)
        cause_keys = ("suspected_causes",)
        verif_keys = ("verification",)
    elif trade_slug == "carpentry":
        wood = str(known.get("wood_material") or session.equipment_or_vehicle or "").strip()
        dims = str(known.get("dimensions_measurements") or "").strip()
        equipment = f"{wood} ({dims})" if wood and dims else (wood or dims)
        work_type = str(known.get("work_type") or "").strip()
        joint = str(known.get("joint_construction") or "").strip()
        circuit_location = " · ".join(p for p in (work_type, joint) if p)
        problem_desc = str(known.get("problem_description") or session.initial_problem or "").strip()
        conditions = dims or work_type
        observations = _as_list(known.get("diagnostic_observations"))
        finishing = str(known.get("finishing_treatment") or "").strip()
        diagnostic_history = [f"Finishing / Treatment: {finishing}"] if finishing else []
        possible_causes = _as_list(known.get("possible_causes"))
        raw_steps = _as_list(known.get("work_steps"))
        if finishing and finishing not in " ".join(raw_steps):
            raw_steps.append(f"Surface Finishing & Treatment: {finishing}")
        verification_notes = str(known.get("post_work_verification") or "").strip()
        step_keys = ("work_steps", "finishing_treatment")
        equip_keys = ("wood_material", "dimensions_measurements")
        loc_keys = ("work_type", "joint_construction")
        cond_keys = ("dimensions_measurements", "work_type")
        obs_keys = ("diagnostic_observations",)
        cause_keys = ("possible_causes",)
        verif_keys = ("post_work_verification",)
    elif trade_slug == "plumbing":
        equipment = str(known.get("pipe_material_diameter") or session.equipment_or_vehicle or "").strip()
        sys_loc = str(known.get("plumbing_system_location") or "").strip()
        fittings = str(known.get("fittings_components") or "").strip()
        circuit_location = " · ".join(p for p in (sys_loc, fittings) if p)
        problem_desc = str(known.get("problem_description") or session.initial_problem or "").strip()
        conditions = str(known.get("supply_drainage_type") or "").strip()
        observations = _as_list(known.get("diagnostic_observations"))
        maint = str(known.get("preventive_maintenance") or "").strip()
        diagnostic_history = [f"Preventive Maintenance: {maint}"] if maint else []
        possible_causes = _as_list(known.get("possible_causes"))
        raw_steps = _as_list(known.get("repair_steps"))
        verification_notes = str(known.get("testing_verification") or "").strip()
        step_keys = ("repair_steps",)
        equip_keys = ("pipe_material_diameter", "fittings_components")
        loc_keys = ("plumbing_system_location", "fittings_components")
        cond_keys = ("supply_drainage_type",)
        obs_keys = ("diagnostic_observations",)
        cause_keys = ("possible_causes",)
        verif_keys = ("testing_verification",)
    elif trade_slug == "welding":
        equipment = str(known.get("base_material_thickness") or session.equipment_or_vehicle or "").strip()
        task = str(known.get("fabrication_task") or "").strip()
        jpos = str(known.get("joint_position") or "").strip()
        circuit_location = " · ".join(p for p in (task, jpos) if p)
        problem_desc = str(known.get("problem_description") or session.initial_problem or "").strip()
        proc = str(known.get("welding_process_equipment") or "").strip()
        filler = str(known.get("electrode_filler") or "").strip()
        conditions = " · ".join(p for p in (proc, filler) if p)
        observations = _as_list(known.get("diagnostic_observations"))
        fin_check = str(known.get("finishing_quality_checks") or "").strip()
        diagnostic_history = [f"Finishing / Quality Checks: {fin_check}"] if fin_check else []
        possible_causes = _as_list(known.get("possible_causes"))
        raw_steps = _as_list(known.get("work_steps"))
        verification_notes = fin_check
        step_keys = ("work_steps",)
        equip_keys = ("base_material_thickness", "welding_process_equipment")
        loc_keys = ("fabrication_task", "joint_position")
        cond_keys = ("welding_process_equipment", "electrode_filler")
        obs_keys = ("diagnostic_observations",)
        cause_keys = ("possible_causes",)
        verif_keys = ("finishing_quality_checks",)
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
        step_keys = ("repair_steps",)
        equip_keys = ("vehicle_make_model",)
        loc_keys = ("problem_location",)
        cond_keys = ("conditions_and_speed",)
        obs_keys = ("diagnostic_observations",)
        cause_keys = ("possible_causes",)
        verif_keys = ("post_repair_verification",)

    symptoms = _as_list(known.get("symptoms"))
    confirmed_findings = _as_list(known.get("confirmed_findings"))
    tools_required = _as_list(known.get("tools_and_equipment"))
    safety_warnings = _as_list(known.get("safety_precautions"))
    common_mistakes = _as_list(known.get("common_mistakes"))
    maintenance_notes = _as_list(known.get("maintenance_recommendations")) or _as_list(
        known.get("preventive_maintenance")
    )

    for cm in common_mistakes:
        diagnostic_history.append(f"Common Mistake to Avoid: {cm}")
    for mn in maintenance_notes:
        if f"Maintenance: {mn}" not in diagnostic_history:
            diagnostic_history.append(f"Maintenance Recommendation: {mn}")

    # Never invent steps, tools, or diagnoses. Only build steps from captured answers.
    steps: List[GuideStep] = []
    for idx, step_text in enumerate(raw_steps):
        source_tag = _find_qa_source(session, step_keys, "Worker interview response")
        steps.append(
            GuideStep(
                step_number=idx + 1,
                instruction=step_text,
                check_point=f"Traceable to {source_tag}",
            )
        )

    # Preserve trade safety policy / critical hazard alert without inventing repair steps.
    if adaptive and adaptive.safety_alert.level == "critical":
        crit = adaptive.safety_alert.warning_message
        if crit and crit not in safety_warnings:
            safety_warnings.insert(0, crit)
    elif adaptive and adaptive.safety_alert.warning_message and not safety_warnings:
        safety_warnings.append(adaptive.safety_alert.warning_message)
    elif trade_slug == "electrical-work" and not safety_warnings:
        safety_warnings.append(
            "Safety policy reminder: never work on energized circuits; only competent personnel should isolate supply safely before qualified electrical review."
        )

    # Explicitly record missing fields from adaptive engine or guide completeness.
    missing_fields: List[str] = list(adaptive.missing_facts) if adaptive else []
    if not equipment and equip_keys[0] not in missing_fields:
        missing_fields.append(equip_keys[0])
    if not circuit_location and loc_keys[0] not in missing_fields:
        missing_fields.append(loc_keys[0])
    if not problem_desc and "problem_description" not in missing_fields:
        missing_fields.append("problem_description")
    if not conditions and cond_keys[0] not in missing_fields:
        missing_fields.append(cond_keys[0])
    if not symptoms and "symptoms" not in missing_fields:
        missing_fields.append("symptoms")
    if not tools_required and "tools_and_equipment" not in missing_fields:
        missing_fields.append("tools_and_equipment")
    if not steps and step_keys[0] not in missing_fields:
        missing_fields.append(step_keys[0])
    if not safety_warnings and "safety_precautions" not in missing_fields:
        missing_fields.append("safety_precautions")
    if not verification_notes and verif_keys[0] not in missing_fields:
        missing_fields.append(verif_keys[0])

    if adaptive and adaptive.completeness_assessment:
        for gap_label in adaptive.completeness_assessment.critical_gaps:
            if gap_label not in missing_fields:
                missing_fields.append(gap_label)
    if adaptive and adaptive.safety_disclaimer and adaptive.safety_disclaimer not in safety_warnings:
        safety_warnings.append(adaptive.safety_disclaimer)

    # Preserve provenance map for every populated field.
    field_sources: Dict[str, str] = {}
    if equipment:
        field_sources["equipment_details"] = _find_qa_source(
            session, equip_keys, "Initial recording metadata / statement"
        )
    if circuit_location:
        field_sources["circuit_or_location"] = _find_qa_source(
            session, loc_keys, "Initial statement / interview extraction"
        )
    if problem_desc:
        field_sources["problem_description"] = (
            "Initial worker statement" if session.initial_problem else "Interview topic"
        )
    if conditions:
        field_sources["conditions"] = _find_qa_source(
            session, cond_keys, "Initial statement / interview extraction"
        )
    if symptoms:
        field_sources["symptoms"] = _find_qa_source(
            session, ("symptoms",), "Initial statement / symptom capture"
        )
    if observations:
        field_sources["diagnostic_observations"] = _find_qa_source(
            session, obs_keys, "Interview observation capture"
        )
    if diagnostic_history:
        field_sources["diagnostic_history"] = _find_qa_source(
            session,
            ("diagnostic_history", "finishing_treatment", "preventive_maintenance", "finishing_quality_checks"),
            "Interview technical detail",
        )
    if possible_causes:
        field_sources["possible_causes"] = _find_qa_source(
            session, cause_keys, "Worker hypothesis (unconfirmed)"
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
        field_sources["steps"] = _find_qa_source(session, step_keys, "Interview procedure steps")
    if safety_warnings:
        field_sources["safety_warnings"] = _find_qa_source(
            session, ("safety_precautions",), "Trade safety policy & hazard detection"
        )
    if verification_notes:
        field_sources["verification_notes"] = _find_qa_source(
            session, verif_keys, "Interview verification statement"
        )

    correction_history = list(adaptive.correction_history) if adaptive else []
    clean_master_name = (session.master_name or "").strip()
    if clean_master_name:
        field_sources["master_identity"] = f"Master Name entered at interview setup: {clean_master_name}"

    return KnowledgeGuideCreate(
        title=session.topic,
        summary=problem_desc or f"Draft generated from interview session #{session.id}.",
        equipment_details=equipment,
        circuit_or_location=circuit_location,
        problem_description=problem_desc,
        conditions=conditions,
        trade_id=session.trade_id,
        author_worker_id=session.worker_id,
        author_name_override=clean_master_name,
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
        trade_metadata=trade_metadata,
        verification_notes=verification_notes,
    )
