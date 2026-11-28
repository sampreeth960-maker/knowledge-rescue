"""Knowledge guide, revision, approval log, and PDF metadata ORM models."""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class KnowledgeGuide(Base):
    """Structured practical guide with strict lifecycle and revision tracking."""

    __tablename__ = "knowledge_guides"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(160), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    trade_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("trade_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    author_worker_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("worker_profiles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    author_name_override: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    source_session_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("interview_sessions.id", ondelete="SET NULL"), nullable=True
    )
    language_code: Mapped[str] = mapped_column(
        String(16), ForeignKey("languages.code", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="draft", index=True
    )  # draft | pending_review | approved | archived
    origin_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="verified_capture", index=True
    )  # verified_capture | demo_sample
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    current_revision_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    approved_revision_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    approved_by_worker_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("worker_profiles.id", ondelete="SET NULL"), nullable=True
    )
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    trade = relationship("TradeCategory")
    author_worker = relationship("WorkerProfile", foreign_keys=[author_worker_id])
    approved_by_worker = relationship("WorkerProfile", foreign_keys=[approved_by_worker_id])
    source_session = relationship("InterviewSession")
    language = relationship("Language")
    revisions: Mapped[list["GuideRevision"]] = relationship(
        back_populates="guide",
        cascade="all, delete-orphan",
        order_by="GuideRevision.revision_number",
    )
    approval_logs: Mapped[list["GuideApprovalLog"]] = relationship(
        back_populates="guide",
        cascade="all, delete-orphan",
        order_by="GuideApprovalLog.created_at",
    )
    pdf_documents: Mapped[list["PdfDocument"]] = relationship(
        back_populates="guide",
        cascade="all, delete-orphan",
        order_by="PdfDocument.generated_at",
    )


class GuideRevision(Base):
    """Immutable revision snapshot of a knowledge guide."""

    __tablename__ = "guide_revisions"
    __table_args__ = (
        UniqueConstraint("guide_id", "revision_number", name="uq_guide_revision_number"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    guide_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("knowledge_guides.id", ondelete="CASCADE"), nullable=False, index=True
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    equipment_details: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    circuit_or_location: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    problem_description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    conditions: Mapped[str] = mapped_column(Text, nullable=False, default="")
    symptoms_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    possible_causes_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    diagnostic_observations_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    diagnostic_history_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    confirmed_findings_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    tools_required_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    safety_warnings_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    steps_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    missing_fields_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    field_sources_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    correction_history_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    trade_metadata_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    verification_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    change_summary: Mapped[str] = mapped_column(String(255), nullable=False, default="Initial draft")
    parent_revision_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    edited_by_worker_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("worker_profiles.id", ondelete="SET NULL"), nullable=True
    )
    reviewer_worker_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("worker_profiles.id", ondelete="SET NULL"), nullable=True
    )
    reviewer_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    reviewer_role_snapshot: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    review_checklist_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    approval_status_at_revision: Mapped[str] = mapped_column(
        String(32), nullable=False, default="draft"
    )
    is_published_snapshot: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    guide: Mapped["KnowledgeGuide"] = relationship(back_populates="revisions")
    edited_by_worker = relationship("WorkerProfile", foreign_keys=[edited_by_worker_id])
    reviewer_worker = relationship("WorkerProfile", foreign_keys=[reviewer_worker_id])


class GuideApprovalLog(Base):
    """Audit trail of status transitions and review decisions for knowledge guides."""

    __tablename__ = "guide_approval_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    guide_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("knowledge_guides.id", ondelete="CASCADE"), nullable=False, index=True
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    from_status: Mapped[str] = mapped_column(String(32), nullable=False)
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_worker_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("worker_profiles.id", ondelete="SET NULL"), nullable=True
    )
    reviewer_role_snapshot: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    checklist_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    guide: Mapped["KnowledgeGuide"] = relationship(back_populates="approval_logs")
    actor_worker = relationship("WorkerProfile")


class PdfDocument(Base):
    """Metadata for generated offline-printable PDF guides stored on disk."""

    __tablename__ = "pdf_documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    guide_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("knowledge_guides.id", ondelete="CASCADE"), nullable=False, index=True
    )
    revision_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("guide_revisions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    language_code: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    document_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="original")
    file_name: Mapped[str] = mapped_column(String(180), nullable=False)
    relative_storage_path: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sha256_checksum: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    page_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    generator_engine: Mapped[str] = mapped_column(
        String(64), nullable=False, default="reportlab_uharfbuzz_local"
    )
    approval_status_at_generation: Mapped[str] = mapped_column(
        String(32), nullable=False, default="draft"
    )
    document_type: Mapped[str] = mapped_column(
        String(48), nullable=False, default="motorcycle_guide"
    )
    generation_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="completed"
    )
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    guide: Mapped["KnowledgeGuide"] = relationship(back_populates="pdf_documents")
