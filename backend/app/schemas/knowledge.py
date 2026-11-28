"""Schemas for knowledge guides, revisions, lifecycle transitions, and PDFs."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import Field

from app.schemas.common import ApiSchema

GuideStatus = Literal["draft", "pending_review", "approved", "archived"]
GuideOriginType = Literal["verified_capture", "demo_sample"]


class GuideStep(ApiSchema):
    """Structured step inside a practical knowledge guide."""

    step_number: int = Field(ge=1, le=100)
    instruction: str = Field(min_length=2, max_length=1500)
    check_point: str = Field(default="", max_length=500)


class KnowledgeGuideCreate(ApiSchema):
    """Payload to create a new knowledge guide (starts in draft by default)."""

    title: str = Field(min_length=3, max_length=200)
    summary: str = Field(default="", max_length=2000)
    equipment_details: str = Field(default="", max_length=200)
    circuit_or_location: str = Field(default="", max_length=200)
    problem_description: str = Field(default="", max_length=2000)
    conditions: str = Field(default="", max_length=1000)
    trade_id: int = Field(ge=1)
    author_worker_id: int = Field(ge=1)
    author_name_override: str = Field(default="", max_length=120)
    source_session_id: Optional[int] = Field(default=None, ge=1)
    language_code: str = Field(default="hi", min_length=2, max_length=16)
    origin_type: GuideOriginType = "verified_capture"
    symptoms: List[str] = Field(default_factory=list)
    possible_causes: List[str] = Field(default_factory=list)
    diagnostic_observations: List[str] = Field(default_factory=list)
    diagnostic_history: List[str] = Field(default_factory=list)
    confirmed_findings: List[str] = Field(default_factory=list)
    tools_required: List[str] = Field(default_factory=list)
    safety_warnings: List[str] = Field(default_factory=list)
    steps: List[GuideStep] = Field(default_factory=list)
    missing_fields: List[str] = Field(default_factory=list)
    field_sources: Dict[str, str] = Field(default_factory=dict)
    correction_history: List[Dict[str, Any]] = Field(default_factory=list)
    trade_metadata: Dict[str, Any] = Field(default_factory=dict)
    verification_notes: str = Field(default="", max_length=1000)


class KnowledgeGuideUpdate(ApiSchema):
    """Payload to edit a knowledge guide.

    Editing an approved guide creates a new ``pending_review`` revision while
    preserving the previously approved revision snapshot for apprentices.
    """

    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    summary: Optional[str] = Field(default=None, max_length=2000)
    equipment_details: Optional[str] = Field(default=None, max_length=200)
    circuit_or_location: Optional[str] = Field(default=None, max_length=200)
    problem_description: Optional[str] = Field(default=None, max_length=2000)
    conditions: Optional[str] = Field(default=None, max_length=1000)
    symptoms: Optional[List[str]] = None
    possible_causes: Optional[List[str]] = None
    diagnostic_observations: Optional[List[str]] = None
    diagnostic_history: Optional[List[str]] = None
    confirmed_findings: Optional[List[str]] = None
    tools_required: Optional[List[str]] = None
    safety_warnings: Optional[List[str]] = None
    steps: Optional[List[GuideStep]] = None
    trade_metadata: Optional[Dict[str, Any]] = None
    verification_notes: Optional[str] = Field(default=None, max_length=1000)
    change_summary: str = Field(default="Updated guide content", min_length=2, max_length=255)
    edited_by_worker_id: Optional[int] = Field(default=None, ge=1)


class GuideStatusTransition(ApiSchema):
    """Payload to transition a knowledge guide lifecycle status."""

    target_status: GuideStatus
    actor_worker_id: Optional[int] = Field(default=None, ge=1)
    notes: str = Field(default="", max_length=1000)
    checklist_confirmed: bool = False
    qualified_electrical_review: bool = False
    checklist: Dict[str, bool] = Field(default_factory=dict)


class GuideRevisionRead(ApiSchema):
    """Serialized revision snapshot of a guide."""

    id: int
    guide_id: int
    revision_number: int
    parent_revision_number: Optional[int] = None
    title: str
    summary: str
    equipment_details: str
    circuit_or_location: str
    problem_description: str
    conditions: str
    symptoms: List[str]
    possible_causes: List[str]
    diagnostic_observations: List[str]
    diagnostic_history: List[str]
    confirmed_findings: List[str]
    tools_required: List[str]
    safety_warnings: List[str]
    steps: List[GuideStep]
    missing_fields: List[str]
    field_sources: Dict[str, str]
    correction_history: List[Dict[str, Any]]
    trade_metadata: Dict[str, Any] = Field(default_factory=dict)
    verification_notes: str
    change_summary: str
    edited_by_worker_id: Optional[int]
    reviewer_worker_id: Optional[int] = None
    reviewer_name_snapshot: str = ""
    reviewer_role_snapshot: str = ""
    review_checklist: Dict[str, bool] = Field(default_factory=dict)
    approval_status_at_revision: str
    is_published_snapshot: bool
    created_at: datetime


class GuideApprovalLogRead(ApiSchema):
    """Serialized approval audit entry."""

    id: int
    guide_id: int
    revision_number: int
    from_status: str
    to_status: str
    actor_worker_id: Optional[int]
    reviewer_role_snapshot: str = ""
    checklist: Dict[str, bool] = Field(default_factory=dict)
    notes: str
    created_at: datetime


PdfDocumentMode = Literal["original", "english", "bilingual"]
PdfAudience = Literal["master", "apprentice"]


class PdfDocumentGenerateRequest(ApiSchema):
    """Request payload to generate a PDF for a guide revision."""

    revision_number: Optional[int] = Field(default=None, ge=1)
    document_mode: PdfDocumentMode = "original"
    audience: PdfAudience = "master"


class PdfDocumentRead(ApiSchema):
    """Non-sensitive PDF export metadata stored in SQLite."""

    id: int
    guide_id: int
    revision_id: Optional[int] = None
    revision_number: int
    language_code: str = "en"
    document_mode: str = "original"
    file_name: str
    file_size_bytes: int
    sha256_checksum: str
    page_count: int
    generator_engine: str
    approval_status_at_generation: str = "draft"
    document_type: str = "motorcycle_guide"
    generation_status: str = "completed"
    generated_at: datetime


class PdfDocumentStatusRead(ApiSchema):
    """Document generation and persistent storage verification status."""

    document_id: int
    guide_id: int
    revision_number: int
    generation_status: str
    file_present_on_disk: bool
    sha256_checksum: str
    file_size_bytes: int


class KnowledgeGuideRead(ApiSchema):
    """Serialized knowledge guide including active revision details."""

    id: int
    slug: str
    title: str
    summary: str
    trade_id: int
    author_worker_id: int
    source_session_id: Optional[int]
    language_code: str
    status: str
    origin_type: str
    is_demo: bool
    current_revision_number: int
    approved_revision_number: Optional[int]
    approved_by_worker_id: Optional[int]
    approved_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    trade_slug: Optional[str] = None
    trade_name: Optional[str] = None
    author_name: Optional[str] = None
    workshop_name: Optional[str] = None
    source_transcript_text: Optional[str] = None
    latest_revision: Optional[GuideRevisionRead] = None
    approved_revision: Optional[GuideRevisionRead] = None


class ApprenticeQueryCreate(ApiSchema):
    """Payload to record an apprentice troubleshooting query."""

    apprentice_worker_id: Optional[int] = Field(default=None, ge=1)
    trade_id: Optional[int] = Field(default=None, ge=1)
    language_code: str = Field(default="hi", min_length=2, max_length=16)
    query_text: str = Field(min_length=2, max_length=1000)


class ApprenticeAnswerSourceRead(ApiSchema):
    """Attributed approved guide source included inside an apprentice assistant response."""

    guide_id: int
    revision_id: int
    revision_number: int
    approval_status: str = "approved"
    title: str
    trade_name: str
    author_name: str
    workshop_name: str
    reviewer_name: str = ""
    approved_at: Optional[str] = None
    relevance_score: float = 0.0
    matched_terms: List[str] = Field(default_factory=list)
    problem_description: str = ""
    equipment_details: str = ""
    circuit_or_location: str = ""
    conditions: str = ""
    symptoms: List[str] = Field(default_factory=list)
    diagnostic_observations: List[str] = Field(default_factory=list)
    diagnostic_history: List[str] = Field(default_factory=list)
    possible_causes: List[str] = Field(default_factory=list)
    confirmed_findings: List[str] = Field(default_factory=list)
    tools_required: List[str] = Field(default_factory=list)
    steps: List[GuideStep] = Field(default_factory=list)
    safety_warnings: List[str] = Field(default_factory=list)
    trade_metadata: Dict[str, Any] = Field(default_factory=dict)
    verification_notes: str = ""
    missing_details: List[str] = Field(default_factory=list)


class ApprenticeAssistantAnswerRead(ApiSchema):
    """Grounded deterministic answer payload derived strictly from approved revisions."""

    grounded: bool
    is_refusal: bool
    transparent_notice: str
    refusal_message: str = ""
    direct_answer: str
    electrical_safety_warning: str = ""
    trade_safety_warning: str = ""
    critical_hazards: List[str] = Field(default_factory=list)
    language_note: str = ""
    missing_details: List[str] = Field(default_factory=list)
    sources: List[ApprenticeAnswerSourceRead] = Field(default_factory=list)


class ApprenticeQueryRead(ApiSchema):
    """Serialized apprentice query, grounded answer payload, and attribution metadata."""

    id: int
    apprentice_worker_id: Optional[int]
    trade_id: Optional[int]
    language_code: str
    query_text: str
    matched_guide_id: Optional[int]
    retrieved_guide_ids: List[int] = Field(default_factory=list)
    retrieved_revision_ids: List[int] = Field(default_factory=list)
    is_refusal: bool = False
    response_summary: str
    structured_answer: Optional[ApprenticeAssistantAnswerRead] = None
    created_at: datetime
