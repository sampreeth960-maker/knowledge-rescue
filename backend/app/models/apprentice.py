"""Apprentice query log ORM model."""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class ApprenticeQuery(Base):
    """Records apprentice troubleshooting queries and matched approved guides."""

    __tablename__ = "apprentice_queries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    apprentice_worker_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("worker_profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    trade_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("trade_categories.id", ondelete="SET NULL"), nullable=True, index=True
    )
    language_code: Mapped[str] = mapped_column(
        String(16), ForeignKey("languages.code", ondelete="RESTRICT"), nullable=False, default="hi"
    )
    query_text: Mapped[str] = mapped_column(Text, nullable=False)
    matched_guide_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("knowledge_guides.id", ondelete="SET NULL"), nullable=True
    )
    retrieved_guide_ids_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    retrieved_revision_ids_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    answer_payload_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    response_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_refusal: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    apprentice_worker = relationship("WorkerProfile")
    trade = relationship("TradeCategory")
    matched_guide = relationship("KnowledgeGuide")
