"""Worker and mechanic profile ORM models."""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class WorkerProfile(Base):
    """Profile for a master worker, experienced technician, or apprentice."""

    __tablename__ = "worker_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[Optional[str]] = mapped_column(String(64), unique=True, nullable=True, index=True)
    pin_hash: Mapped[str] = mapped_column(String(256), nullable=False, default="")
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(
        String(48), nullable=False, index=True
    )  # master_mechanic | apprentice_mechanic | experienced_electrician | apprentice_electrician | reviewer
    trade_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("trade_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    workshop_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("workshops.id", ondelete="SET NULL"), nullable=True, index=True
    )
    preferred_language_code: Mapped[str] = mapped_column(
        String(16), ForeignKey("languages.code", ondelete="RESTRICT"), nullable=False, default="hi"
    )
    years_experience: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    specialization: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    bio: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    trade = relationship("TradeCategory")
    workshop = relationship("Workshop", back_populates="workers")
    preferred_language = relationship("Language")


class RevokedToken(Base):
    """Server-side blacklist of revoked session token JTIs on explicit sign-out."""

    __tablename__ = "revoked_tokens"

    jti: Mapped[str] = mapped_column(String(64), primary_key=True)
    expires_at: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    revoked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
