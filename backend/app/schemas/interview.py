"""Schemas for interview sessions, Q&A capture, and deterministic transcripts."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import Field

from app.schemas.common import ApiSchema

SessionStatus = Literal["in_progress", "completed", "archived"]
CaptureMode = Literal["voice_local", "text_fallback"]
QAStatusTag = Literal["answered", "skipped", "unknown"]


class InterviewSessionCreate(ApiSchema):
    """Payload to start a new structured interview session."""

    worker_id: int = Field(ge=1)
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


class InterviewSessionRead(ApiSchema):
    """Serialized interview session with suggested prompts, Q&A, and transcript."""

    id: int
    worker_id: int
    trade_id: int
    language_code: str
    topic: str
    equipment_or_vehicle: str
    initial_problem: str
    status: str
    capture_mode: str
    is_demo: bool
    started_at: datetime
    completed_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    suggested_prompts: List[str] = Field(default_factory=list)
    qa_entries: List[InterviewQARead] = Field(default_factory=list)
    transcript: Optional[TranscriptRead] = None
