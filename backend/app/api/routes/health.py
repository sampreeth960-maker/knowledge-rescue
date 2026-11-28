"""Health check and operational diagnostics routes."""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.auth import AuthPrincipal, require_master_or_reviewer
from app.core.config import Settings, get_settings
from app.core.errors import ForbiddenError, ValidationAppError
from app.db.init_db import reset_demo_records
from app.db.session import get_db
from app.schemas.common import MessageResponse
from app.schemas.health import DemoResetRequest, DiagnosticsResponse, HealthResponse
from app.services import health_service

router = APIRouter(tags=["Health & Diagnostics"])


@router.get("/health", response_model=HealthResponse, summary="Application health check")
def health_check(
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    """Return service, database, and storage readiness status."""
    result = health_service.get_health_status(db, settings)
    if result.status != "healthy":
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return result


@router.get(
    "/diagnostics",
    response_model=DiagnosticsResponse,
    summary="Non-sensitive application diagnostics",
)
def diagnostics(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DiagnosticsResponse:
    """Return optional provider status, FK check, counts, and prototype security posture."""
    return health_service.get_diagnostics(db, settings)


@router.post(
    "/diagnostics/reset-demo",
    response_model=MessageResponse,
    summary="Reset demonstration sample records (disabled unless demo seeding enabled)",
)
def reset_demo_data(
    payload: DemoResetRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    _principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> MessageResponse:
    """Reject demo data resets when demonstration seeding is disabled."""
    if not settings.seed_demo_data:
        raise ForbiddenError("Demonstration data seeding and reset are disabled.")
    if not payload.confirm_reset:
        raise ValidationAppError("Confirmation (confirm_reset=true) is required before resetting demo data.")
    reset_demo_records(db)
    return MessageResponse(
        message="Demonstration sample records have been reset cleanly. Verified captures were preserved."
    )
