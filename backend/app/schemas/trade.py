"""Schemas for trade categories, languages, and workshops."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import Field

from app.schemas.common import ApiSchema

PilotStatus = Literal["active_pilot", "extensible_ready", "planned"]


class TradeCreate(ApiSchema):
    """Request payload for registering a new skilled trade category."""

    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=1000)
    pilot_status: PilotStatus = "planned"
    is_active: bool = True
    default_prompts: List[str] = Field(default_factory=list)


class TradeRead(ApiSchema):
    """Serialized trade category profile."""

    id: int
    slug: str
    name: str
    description: str
    pilot_status: str
    is_active: bool
    default_prompts: List[str]
    created_at: datetime
    updated_at: datetime


class LanguageRead(ApiSchema):
    """Supported language metadata."""

    code: str
    name: str
    native_name: str
    script: str
    is_active: bool
    created_at: datetime


class WorkshopCreate(ApiSchema):
    """Request payload for creating a workshop profile."""

    name: str = Field(min_length=2, max_length=150)
    city: str = Field(min_length=2, max_length=80)
    state: str = Field(min_length=2, max_length=80)
    trade_id: Optional[int] = Field(default=None, ge=1)
    address_notes: str = Field(default="", max_length=500)
    is_demo: bool = False


class WorkshopRead(ApiSchema):
    """Serialized workshop record."""

    id: int
    name: str
    city: str
    state: str
    trade_id: Optional[int]
    address_notes: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime
