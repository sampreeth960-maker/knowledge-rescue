"""Base schema and validation utilities for modular trade question banks."""

from dataclasses import dataclass
from typing import Dict, Iterable, Literal, Tuple

ImportanceLevel = Literal["Critical", "Important", "Optional"]
SafetyClassification = Literal["Normal", "Caution", "Hazardous", "Expert-only"]

VALID_IMPORTANCE_LEVELS: Tuple[ImportanceLevel, ...] = ("Critical", "Important", "Optional")
VALID_SAFETY_CLASSIFICATIONS: Tuple[SafetyClassification, ...] = (
    "Normal",
    "Caution",
    "Hazardous",
    "Expert-only",
)

COMPLETENESS_DIMENSIONS: Tuple[Tuple[str, str], ...] = (
    ("problem_task_description", "Problem or task description"),
    ("tools_materials", "Tools and materials"),
    ("equipment_involved", "Equipment, system, or vehicle involved"),
    ("initial_symptoms_conditions", "Initial symptoms or operating conditions"),
    ("diagnostic_approach", "Diagnostic approach"),
    ("confirmed_findings", "Confirmed findings"),
    ("possible_causes", "Possible causes"),
    ("step_by_step_procedure", "Step-by-step repair or work procedure"),
    ("safety_precautions", "Safety precautions"),
    ("common_mistakes", "Common mistakes to avoid"),
    ("final_quality_checks", "Final testing or quality checks"),
    ("maintenance_recommendations", "Maintenance or care recommendations"),
)

COMPLETENESS_DIMENSION_KEYS: Tuple[str, ...] = tuple(k for k, _ in COMPLETENESS_DIMENSIONS)


@dataclass(frozen=True)
class TradeQuestion:
    """Structured interview question belonging strictly to one trade question bank."""

    question_id: str
    trade: str
    category: str
    question_text: str
    question_intent: str
    expected_information: str
    importance_level: ImportanceLevel
    safety_classification: SafetyClassification
    relevant_keywords: Tuple[str, ...]
    follow_up_conditions: Tuple[str, ...]
    related_question_ids: Tuple[str, ...]
    completeness_dimension: str
    legacy_field_key: str


def q(
    question_id: str,
    trade: str,
    category: str,
    question_text: str,
    question_intent: str,
    expected_information: str,
    importance_level: ImportanceLevel = "Important",
    safety_classification: SafetyClassification = "Normal",
    relevant_keywords: Iterable[str] = (),
    follow_up_conditions: Iterable[str] = (),
    related_question_ids: Iterable[str] = (),
    completeness_dimension: str = "diagnostic_approach",
    legacy_field_key: str = "diagnostic_observations",
) -> TradeQuestion:
    """Compact constructor normalizing tuples and preserving strict typing."""
    return TradeQuestion(
        question_id=question_id,
        trade=trade,
        category=category,
        question_text=question_text,
        question_intent=question_intent,
        expected_information=expected_information,
        importance_level=importance_level,
        safety_classification=safety_classification,
        relevant_keywords=tuple(str(k).lower().strip() for k in relevant_keywords if str(k).strip()),
        follow_up_conditions=tuple(
            str(k).lower().strip() for k in follow_up_conditions if str(k).strip()
        ),
        related_question_ids=tuple(str(r).strip() for r in related_question_ids if str(r).strip()),
        completeness_dimension=completeness_dimension,
        legacy_field_key=legacy_field_key,
    )


def validate_trade_questions(expected_trade: str, questions: Tuple[TradeQuestion, ...]) -> None:
    """Validate structure, uniqueness, trade isolation, and metadata integrity."""
    ids = [item.question_id for item in questions]
    if len(ids) != len(set(ids)):
        raise ValueError(f"Duplicate question_id detected inside {expected_trade} question bank.")

    id_set = set(ids)
    valid_dims = set(COMPLETENESS_DIMENSION_KEYS)
    for item in questions:
        if item.trade != expected_trade:
            raise ValueError(
                f"Question '{item.question_id}' has trade '{item.trade}', expected '{expected_trade}'."
            )
        if not item.category.strip() or not item.question_text.strip():
            raise ValueError(f"Question '{item.question_id}' has empty category or text.")
        if item.importance_level not in VALID_IMPORTANCE_LEVELS:
            raise ValueError(f"Invalid importance_level on '{item.question_id}'.")
        if item.safety_classification not in VALID_SAFETY_CLASSIFICATIONS:
            raise ValueError(f"Invalid safety_classification on '{item.question_id}'.")
        if item.completeness_dimension not in valid_dims:
            raise ValueError(
                f"Invalid completeness_dimension '{item.completeness_dimension}' on '{item.question_id}'."
            )
        for rel in item.related_question_ids:
            if rel not in id_set:
                raise ValueError(
                    f"Question '{item.question_id}' references missing related_question_id '{rel}'."
                )


def summarize_bank(questions: Tuple[TradeQuestion, ...]) -> Dict[str, object]:
    """Return deterministic summary counts and category breakdown for one trade bank."""
    categories: Dict[str, int] = {}
    importance_counts: Dict[str, int] = {lvl: 0 for lvl in VALID_IMPORTANCE_LEVELS}
    safety_counts: Dict[str, int] = {lvl: 0 for lvl in VALID_SAFETY_CLASSIFICATIONS}
    for item in questions:
        categories[item.category] = categories.get(item.category, 0) + 1
        importance_counts[item.importance_level] += 1
        safety_counts[item.safety_classification] += 1
    return {
        "total_questions": len(questions),
        "category_count": len(categories),
        "categories": categories,
        "importance_counts": importance_counts,
        "safety_counts": safety_counts,
    }
