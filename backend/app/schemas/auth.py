"""Schemas for hackathon prototype authentication and session inspection."""

from typing import List, Literal, Optional

from pydantic import ConfigDict, Field

from app.schemas.common import ApiSchema
from app.schemas.worker import WorkerRole


class LoginRequest(ApiSchema):
    """Credentials to authenticate a worker/reviewer/apprentice session."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    username: str = Field(min_length=2, max_length=64)
    pin: str = Field(min_length=4, max_length=64)


class RegisterWorkerRequest(ApiSchema):
    """Public self-registration payload strictly limited to Apprentice accounts."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    full_name: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$")
    pin: str = Field(min_length=4, max_length=64)
    role: Optional[str] = Field(default=None, max_length=48)
    trade_id: int = Field(ge=1)
    workshop_id: Optional[int] = Field(default=None, ge=1)
    preferred_language_code: str = Field(default="en", min_length=2, max_length=16)
    years_experience: int = Field(default=0, ge=0, le=80)
    specialization: str = Field(default="", max_length=160)


class ProvisionWorkerRequest(ApiSchema):
    """Controlled provisioning payload restricted to authorized senior/reviewer accounts."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    full_name: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$")
    pin: str = Field(min_length=4, max_length=64)
    role: WorkerRole
    trade_id: int = Field(ge=1)
    workshop_id: Optional[int] = Field(default=None, ge=1)
    preferred_language_code: str = Field(default="en", min_length=2, max_length=16)
    years_experience: int = Field(default=0, ge=0, le=80)
    specialization: str = Field(default="", max_length=160)


class AuthUserRead(ApiSchema):
    """Non-sensitive authenticated worker/session summary."""

    worker_id: int
    username: str
    full_name: str
    worker_role: str
    auth_role: str
    trade_id: Optional[int]
    trade_slug: Optional[str]
    is_demo: bool
    demo_restricted: bool = False


class AuthTokenResponse(ApiSchema):
    """Login/register response containing bearer token and verified user claims."""

    access_token: str
    token_type: str = "bearer"
    user: AuthUserRead


class AuthSessionRead(ApiSchema):
    """Current authentication session status."""

    authenticated: bool
    user: Optional[AuthUserRead] = None
    round2_demo_access: bool = False


class Round2DemoSessionRequest(ApiSchema):
    """Temporary Round 2 role-selection payload strictly limited to demo master or apprentice."""

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    role: Literal["master", "apprentice"]


class DemoAccountInfo(ApiSchema):
    """Public metadata describing clearly labelled evaluation-only hackathon demo accounts."""

    username: str
    full_name: str
    worker_id: int
    worker_role: str
    auth_role: str
    trade_slug: Optional[str]
    demo_pin_note: str
    evaluation_pin: str = ""
    is_evaluation_only: bool = True


class DemoAccountListResponse(ApiSchema):
    """List of available demo accounts plus explicit prototype limitation disclosure."""

    accounts: List[DemoAccountInfo]
    limitation_notice: str
