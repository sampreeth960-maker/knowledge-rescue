"""Health check and application diagnostics schemas."""

from datetime import datetime
from typing import Dict, List

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Lightweight health check response for uptime probes and Docker healthcheck."""

    status: str
    service: str
    version: str
    environment: str
    database_status: str
    storage_status: str
    timestamp: datetime


class OptionalProviderStatus(BaseModel):
    """Status of an optional external AI/speech/translation integration."""

    provider_id: str
    name: str
    configured: bool
    active: bool
    status_message: str
    execution_mode: str
    local_fallback: str


class DiagnosticsCounts(BaseModel):
    """Sanitized entity counts for operational visibility."""

    trades: int
    languages: int
    workshops: int
    workers: int
    interview_sessions: int
    guides_total: int
    guides_approved: int
    guides_demo: int
    guides_verified: int


class DiagnosticsResponse(BaseModel):
    """Detailed non-sensitive operational diagnostics payload."""

    app_name: str
    version: str
    environment: str
    database_connected: bool
    sqlite_foreign_keys_enabled: bool
    storage_writable: bool
    deterministic_local_mode: bool
    optional_providers: List[OptionalProviderStatus]
    counts: DiagnosticsCounts
    security_posture: Dict[str, str]
    checked_at: datetime


class DemoResetRequest(BaseModel):
    """Explicit confirmation payload before resetting seeded demonstration records."""

    confirm_reset: bool = False
