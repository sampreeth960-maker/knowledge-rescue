"""Schemas for worker and mechanic profiles."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import Field

from app.schemas.common import ApiSchema

WorkerRole = Literal[
    "master_mechanic",
    "apprentice_mechanic",
    "experienced_electrician",
    "apprentice_electrician",
    "master_worker",
    "apprentice",
    "reviewer",
]


class WorkerCreate(ApiSchema):
    """Request payload to register a worker profile."""

    full_name: str = Field(min_length=2, max_length=120)
    role: WorkerRole
    trade_id: int = Field(ge=1)
    workshop_id: Optional[int] = Field(default=None, ge=1)
    preferred_language_code: str = Field(default="hi", min_length=2, max_length=16)
    years_experience: int = Field(default=0, ge=0, le=80)
    specialization: str = Field(default="", max_length=160)
    bio: str = Field(default="", max_length=1000)
    is_demo: bool = False


class WorkerUpdate(ApiSchema):
    """Partial update payload for an existing worker profile."""

    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role: Optional[WorkerRole] = None
    trade_id: Optional[int] = Field(default=None, ge=1)
    workshop_id: Optional[int] = Field(default=None, ge=1)
    preferred_language_code: Optional[str] = Field(default=None, min_length=2, max_length=16)
    years_experience: Optional[int] = Field(default=None, ge=0, le=80)
    specialization: Optional[str] = Field(default=None, max_length=160)
    bio: Optional[str] = Field(default=None, max_length=1000)
    is_active: Optional[bool] = None


class WorkerRead(ApiSchema):
    """Serialized worker profile."""

    id: int
    full_name: str
    role: str
    trade_id: int
    workshop_id: Optional[int]
    preferred_language_code: str
    years_experience: int
    specialization: str
    bio: str
    is_demo: bool
    is_active: bool
    created_at: datetime
    updated_at: datetime
