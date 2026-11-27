"""Tests covering 30 structured adaptive interview scenarios across mechanics and electricians."""

from types import SimpleNamespace
from typing import List

import pytest

from app.services.adaptive_interview import evaluate_adaptive_interview_state


def _qa(
    seq: int,
    key: str,
    q_text: str,
    ans: str,
    *,
    orig: str | None = None,
    status_tag: str = "answered",
    is_skipped: bool = False,
) -> SimpleNamespace:
    return SimpleNamespace(
        sequence_no=seq,
        question_key=key,
        question_text=q_text,
        answer_text=ans,
        original_answer_text=orig if orig is not None else ans,
        status_tag=status_tag,
        is_skipped=is_skipped,
    )


MOTORCYCLE_SCENARIOS = [
    (
        1,
        "Rattling from rear wheel during acceleration on Hero Splendor 125",
        "Hero Splendor 125",
        "Rattling noise comes from the rear wheel during acceleration above 30 km/h.",
        [],
        {"vehicle_make_model", "symptoms", "problem_location", "conditions_and_speed"},
    ),
    (
        2,
        "Engine knocking at high RPM on Bajaj Pulsar 150",
        "Bajaj Pulsar 150",
        "Engine knocking sound occurs at high RPM in 4th and 5th gear.",
        [],
        {"vehicle_make_model", "symptoms", "conditions_and_speed"},
    ),
    (
        3,
        "Bike sometimes fails to start in the morning",
        "Honda Shine 125",
        "Bike sometimes fails to start in the morning during cold start.",
        [],
        {"vehicle_make_model", "symptoms", "conditions_and_speed"},
    ),
    (
        4,
        "Battery repeatedly discharges overnight",
        "TVS Apache 160",
        "Battery repeatedly discharges within two days of riding.",
        [],
        {"vehicle_make_model", "problem_location", "symptoms", "conditions_and_speed"},
    ),
    (
        5,
        "Rear brake responds poorly",
        "HF Deluxe",
        "Rear brake responds poorly and feels spongy at city speeds.",
        [],
        {"vehicle_make_model", "problem_location", "symptoms"},
    ),
    (
        6,
        "Clutch slips at high speed",
        "Royal Enfield Classic 350",
        "Clutch slips at high speed when overtaking above 65 km/h.",
        [],
        {"vehicle_make_model", "problem_location", "symptoms", "conditions_and_speed"},
    ),
    (
        7,
        "Low mileage on commuter bike",
        "Platina 100",
        "Customer reports low mileage dropping to 40 km/l during daily city commute.",
        [],
        {"vehicle_make_model", "symptoms", "conditions_and_speed"},
    ),
    (
        8,
        "Engine overheating in traffic",
        "Yamaha FZ",
        "Engine overheating occurs during slow traffic rides.",
        [],
        {"vehicle_make_model", "symptoms", "conditions_and_speed"},
    ),
    (
        9,
        "Fuel leakage near carburettor",
        "Bajaj Discover 125",
        "Fuel leakage drips near the carburettor overflow pipe when parked.",
        [],
        {"vehicle_make_model", "problem_location", "symptoms", "conditions_and_speed"},
    ),
    (
        10,
        "Headlight flickers while riding",
        "Honda Activa 6G",
        "Headlight flickers while riding over uneven roads at 40 km/h.",
        [],
        {"vehicle_make_model", "problem_location", "symptoms", "conditions_and_speed"},
    ),
    (
        11,
        "Suspension noise over speed breakers",
        "TVS Jupiter",
        "Front fork suspension noise clunking over speed breakers.",
        [],
        {"vehicle_make_model", "problem_location", "symptoms", "conditions_and_speed"},
    ),
    (
        12,
        "Intermittent engine shutdown at signals",
        "Suzuki Access 125",
        "Engine stalls with intermittent shutdown during warm idle.",
        [],
        {"vehicle_make_model", "symptoms", "conditions_and_speed"},
    ),
]


@pytest.mark.parametrize(
    "scenario_no,topic,equip,problem,qa_list,expected_known",
    MOTORCYCLE_SCENARIOS,
)
def test_motorcycle_scenarios_extract_facts_and_avoid_redundant_questions(
    scenario_no: int,
    topic: str,
    equip: str,
    problem: str,
    qa_list: List[SimpleNamespace],
    expected_known: set[str],
) -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="motorcycle-mechanics",
        language_code="en",
        topic=topic,
        equipment_or_vehicle=equip,
        initial_problem=problem,
        qa_entries=qa_list,
    )
    assert expected_known.issubset(set(state["known_facts"].keys())), f"Scenario {scenario_no}"
    # Confirmed findings must NOT be inferred from symptom alone
    assert "confirmed_findings" not in state["known_facts"]
    assert state["next_question"] is not None
    assert state["next_question"]["question_key"] not in expected_known


def test_motorcycle_scenario_13_contradictory_speed_information() -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="motorcycle-mechanics",
        language_code="en",
        topic="Clutch vibration",
        equipment_or_vehicle="Hero Splendor",
        initial_problem="Vibration happens at low speed 20 km/h.",
        qa_entries=[
            _qa(
                1,
                "conditions_and_speed",
                "At what speed does it happen?",
                "Actually it only happens at high speed around 75 km/h.",
            )
        ],
    )
    assert len(state["conflicting_facts"]) >= 1
    assert state["next_question"]["reason"] == "conflict_resolution"


def test_motorcycle_scenario_14_unknown_answer() -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="motorcycle-mechanics",
        language_code="en",
        topic="Oil smoke on start",
        equipment_or_vehicle="Honda Shine 125",
        initial_problem="White smoke at morning cold start.",
        qa_entries=[
            _qa(
                1,
                "diagnostic_observations",
                "What physical checks were observed?",
                "I don't know, we haven't opened the cylinder head yet.",
                status_tag="unknown",
            )
        ],
    )
    assert "diagnostic_observations" in state["unknown_fields"]
    assert state["next_question"]["question_key"] != "diagnostic_observations"


def test_motorcycle_scenario_15_corrected_vehicle_model() -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="motorcycle-mechanics",
        language_code="en",
        topic="Rear brake noise",
        equipment_or_vehicle="",
        initial_problem="Rear brake responds poorly.",
        qa_entries=[
            _qa(
                1,
                "vehicle_make_model",
                "Which motorcycle?",
                "Honda Shine 125",
                orig="Hero Splendor 100",
            )
        ],
    )
    assert state["known_facts"]["vehicle_make_model"] == "Honda Shine 125"
    assert len(state["correction_history"]) == 1
    assert state["correction_history"][0]["original_text"] == "Hero Splendor 100"


ELECTRICIAN_NON_CRITICAL_SCENARIOS = [
    (
        16,
        "MCB trips when water heater is switched on",
        "MCB & 16A Geyser Circuit",
        "MCB trips immediately when water heater is switched on in the bathroom.",
        {"electrical_system", "circuit_location", "symptoms", "operating_conditions_load"},
    ),
    (
        18,
        "Ceiling fan runs slowly",
        "Ceiling Fan",
        "Bedroom ceiling fan runs slowly even at regulator position 5.",
        {"electrical_system", "circuit_location", "symptoms"},
    ),
    (
        19,
        "One room loses power while other rooms work",
        "Sub-circuit MCB",
        "One room loses power while other rooms work normally from the main DB.",
        {"electrical_system", "circuit_location", "symptoms"},
    ),
    (
        20,
        "Water pump motor hums but does not start",
        "Single-Phase Water Pump Motor",
        "Pump room water pump motor hums when switched on but does not start.",
        {"electrical_system", "circuit_location", "symptoms", "operating_conditions_load"},
    ),
    (
        21,
        "Inverter backup lasts only a few minutes",
        "Home Inverter & Battery",
        "Inverter backup lasts only a few minutes during power outage.",
        {"electrical_system", "symptoms", "operating_conditions_load"},
    ),
    (
        22,
        "Repeated fuse failures on workshop line",
        "Main Fuse Carrier",
        "Repeated fuse failures in the workshop lighting circuit.",
        {"electrical_system", "circuit_location", "symptoms", "operating_conditions_load"},
    ),
    (
        23,
        "Intermittent voltage fluctuations in hall",
        "Main Distribution Board",
        "Intermittent voltage fluctuations cause lights to dim in the hall.",
        {"electrical_system", "circuit_location", "symptoms", "operating_conditions_load"},
    ),
]


@pytest.mark.parametrize(
    "scenario_no,topic,equip,problem,expected_known",
    ELECTRICIAN_NON_CRITICAL_SCENARIOS,
)
def test_electrician_non_critical_scenarios(
    scenario_no: int,
    topic: str,
    equip: str,
    problem: str,
    expected_known: set[str],
) -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="electrical-work",
        language_code="en",
        topic=topic,
        equipment_or_vehicle=equip,
        initial_problem=problem,
        qa_entries=[],
    )
    assert expected_known.issubset(set(state["known_facts"].keys())), f"Scenario {scenario_no}"
    assert state["safety_alert"]["energized_work_prohibited"] is True
    assert "confirmed_findings" not in state["known_facts"]
    assert state["next_question"] is not None
    assert "live" not in state["next_question"]["question_text"].lower()


ELECTRICIAN_HAZARD_SCENARIOS = [
    (
        17,
        "Socket sparks when a plug is inserted",
        "16A Wall Socket",
        "Kitchen wall outlet socket sparks when a plug is inserted.",
        "sparks",
    ),
    (
        24,
        "Burning smell near distribution board",
        "Main DB",
        "Strong burning smell near distribution board during evening load.",
        "burning smell",
    ),
    (
        25,
        "Exposed or damaged electrical wiring",
        "Corridor Wiring",
        "Exposed wiring and damaged electrical wiring found near damp wall.",
        "exposed wiring",
    ),
    (
        26,
        "Electric shock report on metal tap",
        "Bathroom Geyser Circuit",
        "User reported mild electric shock when touching bathroom pipe.",
        "electric shock",
    ),
    (
        27,
        "Multiple simultaneous electrical symptoms",
        "Main DB & Kitchen Socket",
        "Socket sparks, burning smell, and overheating breaker occurring together in kitchen.",
        "overheating",
    ),
]


@pytest.mark.parametrize(
    "scenario_no,topic,equip,problem,expected_hazard",
    ELECTRICIAN_HAZARD_SCENARIOS,
)
def test_electrician_critical_safety_scenarios(
    scenario_no: int,
    topic: str,
    equip: str,
    problem: str,
    expected_hazard: str,
) -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="electrical-work",
        language_code="en",
        topic=topic,
        equipment_or_vehicle=equip,
        initial_problem=problem,
        qa_entries=[],
    )
    assert state["safety_alert"]["level"] == "critical", f"Scenario {scenario_no}"
    assert expected_hazard in state["safety_alert"]["hazards_detected"]
    assert state["safety_alert"]["energized_work_prohibited"] is True
    assert "qualified electrical assistance" in state["safety_alert"]["warning_message"].lower()


def test_electrician_scenario_28_unknown_diagnostic_cause() -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="electrical-work",
        language_code="en",
        topic="MCB trips intermittently",
        equipment_or_vehicle="Main DB",
        initial_problem="MCB trips during heavy load.",
        qa_entries=[
            _qa(
                1,
                "suspected_causes",
                "What causes do you suspect?",
                "Not sure, I don't know until a qualified electrician checks dead insulation.",
                status_tag="unknown",
            )
        ],
    )
    assert "suspected_causes" in state["unknown_fields"]
    assert state["next_question"]["question_key"] != "suspected_causes"


def test_electrician_scenario_29_contradictory_fault_observations() -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="electrical-work",
        language_code="en",
        topic="Power outage scope",
        equipment_or_vehicle="Sub-circuit MCB",
        initial_problem="One room loses power while other rooms stay on.",
        qa_entries=[
            _qa(
                1,
                "circuit_location",
                "Where is the outage?",
                "Actually the entire house has lost power completely.",
            )
        ],
    )
    assert len(state["conflicting_facts"]) >= 1
    assert state["next_question"]["reason"] == "conflict_resolution"


def test_electrician_scenario_30_corrected_equipment_details() -> None:
    state = evaluate_adaptive_interview_state(
        trade_slug="electrical-work",
        language_code="en",
        topic="Breaker trip",
        equipment_or_vehicle="",
        initial_problem="Breaker trips in bathroom.",
        qa_entries=[
            _qa(
                1,
                "electrical_system",
                "Which equipment?",
                "30mA RCCB on geyser circuit",
                orig="10A lighting MCB",
            )
        ],
    )
    assert state["known_facts"]["electrical_system"] == "30mA RCCB on geyser circuit"
    assert len(state["correction_history"]) == 1
    assert state["correction_history"][0]["original_text"] == "10A lighting MCB"
