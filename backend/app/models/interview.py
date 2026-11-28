"""Interview session, Q&A capture, and transcript ORM models."""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class InterviewSession(Base):
    """Voice-first or structured text interview session with an experienced worker."""

    __tablename__ = "interview_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    worker_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("worker_profiles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    master_name: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    trade_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("trade_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    language_code: Mapped[str] = mapped_column(
        String(16), ForeignKey("languages.code", ondelete="RESTRICT"), nullable=False
    )
    topic: Mapped[str] = mapped_column(String(200), nullable=False)
    equipment_or_vehicle: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    initial_problem: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="in_progress", index=True
    )  # in_progress | completed | archived
    capture_mode: Mapped[str] = mapped_column(
        String(32), nullable=False, default="voice_local"
    )  # voice_local | text_fallback
    adaptive_state_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    paused_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    worker = relationship("WorkerProfile")
    trade = relationship("TradeCategory")
    language = relationship("Language")
    qa_entries: Mapped[list["InterviewQA"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="InterviewQA.sequence_no",
    )
    transcript: Mapped[Optional["Transcript"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        uselist=False,
    )
    answer_revisions: Mapped[list["InterviewAnswerRevision"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="InterviewAnswerRevision.id",
    )


class InterviewAnswerRevision(Base):
    """Immutable correction history for edited worker answers in an interview."""

    __tablename__ = "interview_answer_revisions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    qa_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("interview_qa.id", ondelete="CASCADE"), nullable=False, index=True
    )
    revision_no: Mapped[int] = mapped_column(Integer, nullable=False)
    previous_text: Mapped[str] = mapped_column(Text, nullable=False)
    new_text: Mapped[str] = mapped_column(Text, nullable=False)
    reason: Mapped[str] = mapped_column(String(200), nullable=False, default="Worker answer edited")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    session: Mapped["InterviewSession"] = relationship(back_populates="answer_revisions")


class InterviewQA(Base):
    """Individual question and worker response within an interview session."""

    __tablename__ = "interview_qa"
    __table_args__ = (
        UniqueConstraint("session_id", "sequence_no", name="uq_interview_qa_session_seq"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sequence_no: Mapped[int] = mapped_column(Integer, nullable=False)
    question_key: Mapped[str] = mapped_column(String(64), nullable=False, default="custom")
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    answer_text: Mapped[str] = mapped_column(Text, nullable=False)
    original_answer_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status_tag: Mapped[str] = mapped_column(String(24), nullable=False, default="answered")
    is_skipped: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    audio_relative_path: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    duration_seconds: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    session: Mapped["InterviewSession"] = relationship(back_populates="qa_entries")


class Transcript(Base):
    """Assembled transcript produced from an interview session."""

    __tablename__ = "transcripts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("interview_sessions.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    language_code: Mapped[str] = mapped_column(
        String(16), ForeignKey("languages.code", ondelete="RESTRICT"), nullable=False
    )
    raw_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    normalized_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    engine_used: Mapped[str] = mapped_column(
        String(64), nullable=False, default="deterministic_local"
    )
    word_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    session: Mapped["InterviewSession"] = relationship(back_populates="transcript")
