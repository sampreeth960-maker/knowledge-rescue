"""Schemas for interview sessions, Q&A capture, and deterministic transcripts."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import Field

from app.schemas.common import ApiSchema

SessionStatus = Literal["in_progress", "paused", "completed", "archived"]
CaptureMode = Literal["voice_local", "text_fallback"]
QAStatusTag = Literal["answered", "skipped", "unknown", "not_applicable"]


class InterviewSessionCreate(ApiSchema):
    """Payload to start a new structured interview session."""

    worker_id: Optional[int] = Field(default=None, ge=1)
    master_name: str = Field(default="", max_length=120)
    trade_id: Optional[int] = Field(default=None, ge=1)
    language_code: Optional[str] = Field(default=None, min_length=2, max_length=16)
    topic: str = Field(min_length=3, max_length=200)
    equipment_or_vehicle: str = Field(default="", max_length=200)
    initial_problem: str = Field(default="", max_length=2000)
    capture_mode: CaptureMode = "voice_local"
    is_demo: bool = False


class InterviewQACreate(ApiSchema):
    """Payload to append a question/answer capture entry to a session."""

    question_key: str = Field(default="custom", min_length=1, max_length=64)
    question_text: str = Field(min_length=3, max_length=1000)
    answer_text: str = Field(min_length=1, max_length=5000)
    status_tag: QAStatusTag = "answered"
    is_skipped: bool = False
    duration_seconds: Optional[float] = Field(default=None, ge=0.0, le=3600.0)


class InterviewQAUpdate(ApiSchema):
    """Payload to refine an answer while preserving original worker wording."""

    answer_text: str = Field(min_length=1, max_length=5000)
    status_tag: Optional[QAStatusTag] = None


class InterviewQARead(ApiSchema):
    """Serialized Q&A entry."""

    id: int
    session_id: int
    sequence_no: int
    question_key: str
    question_text: str
    answer_text: str
    original_answer_text: str
    status_tag: str
    is_skipped: bool
    audio_relative_path: Optional[str]
    duration_seconds: Optional[float]
    created_at: datetime


class TranscriptRead(ApiSchema):
    """Serialized interview transcript."""

    id: int
    session_id: int
    language_code: str
    raw_text: str
    normalized_text: str
    engine_used: str
    word_count: int
    created_at: datetime
    updated_at: datetime


class AdaptiveQuestionRead(ApiSchema):
    """Next or awaiting adaptive question item."""

    question_key: str
    label: str
    question_text: str
    reason: str
    question_id: Optional[str] = None
    category: Optional[str] = None
    importance_level: Optional[str] = None
    safety_classification: Optional[str] = None
    question_intent: Optional[str] = None
    expected_information: Optional[str] = None


class CompletenessDimensionRead(ApiSchema):
    """Status of one of the 12 standardized trade completeness dimensions."""

    key: str
    label: str
    status: Literal[
        "provided",
        "not_provided",
        "uncertain",
        "conflicting",
        "requires_expert_verification",
    ]
    summary: str = ""
    expert_verification_required: bool = False


class CompletenessAssessmentRead(ApiSchema):
    """Structured completeness evaluation distinguishing coverage from correctness."""

    dimensions: List[CompletenessDimensionRead] = Field(default_factory=list)
    provided_count: int = 0
    not_provided_count: int = 0
    uncertain_count: int = 0
    conflicting_count: int = 0
    expert_verification_count: int = 0
    critical_gaps: List[str] = Field(default_factory=list)
    technical_correctness_verified: bool = False
    completeness_note: str = (
        "Completeness tracks captured documentation coverage only, not technical correctness or code compliance."
    )
    bank_total_questions: int = 0
    bank_asked_count: int = 0


class UnclearFactRead(ApiSchema):
    """Ambiguous or incomplete answer flagged for clarification."""

    field: str
    reason: str


class ConflictingFactRead(ApiSchema):
    """Contradictory statement detected across interview turns."""

    field: str
    previous_value: Any
    new_value: Any
    summary: str


class SafetyAlertRead(ApiSchema):
    """Safety warning computed from trade rules and captured hazard keywords."""

    level: str
    hazards_detected: List[str] = Field(default_factory=list)
    warning_message: str = ""
    energized_work_prohibited: bool = False


class AdaptiveInterviewStateRead(ApiSchema):
    """Full adaptive state snapshot persisted per interview session."""

    trade_slug: str
    engine: str
    known_facts: Dict[str, Any] = Field(default_factory=dict)
    missing_facts: List[str] = Field(default_factory=list)
    unclear_facts: List[UnclearFactRead] = Field(default_factory=list)
    conflicting_facts: List[ConflictingFactRead] = Field(default_factory=list)
    questions_asked: List[str] = Field(default_factory=list)
    questions_awaiting: List[AdaptiveQuestionRead] = Field(default_factory=list)
    unknown_fields: List[str] = Field(default_factory=list)
    skipped_fields: List[str] = Field(default_factory=list)
    not_applicable_fields: List[str] = Field(default_factory=list)
    asked_bank_question_ids: List[str] = Field(default_factory=list)
    confidence_scores: Dict[str, float] = Field(default_factory=dict)
    original_statements: List[Dict[str, Any]] = Field(default_factory=list)
    correction_history: List[Dict[str, Any]] = Field(default_factory=list)
    unclassified_statements: List[str] = Field(default_factory=list)
    next_question: Optional[AdaptiveQuestionRead] = None
    interview_sufficient: bool = False
    completion_percent: int = 0
    safety_alert: SafetyAlertRead
    completeness_assessment: Optional[CompletenessAssessmentRead] = None
    safety_disclaimer: str = (
        "Safety Notice: This adaptive question bank supports workshop documentation only and "
        "does not replace formal trade training, statutory codes, manufacturer manuals, or qualified supervision."
    )


class InterviewSessionRead(ApiSchema):
    """Serialized interview session with adaptive state, Q&A, and transcript."""

    id: int
    worker_id: int
    master_name: str = ""
    trade_id: int
    trade_slug: Optional[str] = None
    trade_name: Optional[str] = None
    language_code: str
    topic: str
    equipment_or_vehicle: str
    initial_problem: str
    status: str
    capture_mode: str
    is_demo: bool
    started_at: datetime
    paused_at: Optional[datetime] = None
    completed_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    suggested_prompts: List[str] = Field(default_factory=list)
    qa_entries: List[InterviewQARead] = Field(default_factory=list)
    transcript: Optional[TranscriptRead] = None
    adaptive_state: Optional[AdaptiveInterviewStateRead] = None
