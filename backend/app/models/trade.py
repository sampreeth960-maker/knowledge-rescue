"""Trade categories, supported languages, and workshop ORM models."""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class TradeCategory(Base):
    """Extensible skilled-trade domain definition (e.g., motorcycle mechanics, electrical)."""

    __tablename__ = "trade_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    pilot_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="planned"
    )  # active_pilot | extensible_ready | planned
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    default_prompts_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    workshops: Mapped[list["Workshop"]] = relationship(back_populates="trade")


class Language(Base):
    """Supported spoken/written languages for voice interviews and guides."""

    __tablename__ = "languages"

    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    native_name: Mapped[str] = mapped_column(String(64), nullable=False)
    script: Mapped[str] = mapped_column(String(32), nullable=False, default="Latin")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Workshop(Base):
    """Physical workshop or training center associated with workers."""

    __tablename__ = "workshops"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    state: Mapped[str] = mapped_column(String(80), nullable=False)
    trade_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("trade_categories.id", ondelete="SET NULL"), nullable=True
    )
    address_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    trade: Mapped[Optional["TradeCategory"]] = relationship(back_populates="workshops")
    workers: Mapped[list["WorkerProfile"]] = relationship(back_populates="workshop")
