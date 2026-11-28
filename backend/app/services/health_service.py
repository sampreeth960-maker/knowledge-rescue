"""Health check and operational diagnostics service."""

from datetime import datetime, timezone

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.diagnostics import evaluate_optional_providers
from app.models.interview import InterviewSession
from app.models.knowledge import KnowledgeGuide
from app.models.trade import Language, TradeCategory, Workshop
from app.models.worker import WorkerProfile
from app.schemas.health import DiagnosticsCounts, DiagnosticsResponse, HealthResponse
from app.services.storage_service import StorageService


def get_health_status(db: Session, settings: Settings) -> HealthResponse:
    """Run lightweight database and storage probes for health checks."""
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    storage_ok = StorageService(settings).is_writable()
    overall = "healthy" if (db_ok and storage_ok) else "degraded"

    return HealthResponse(
        status=overall,
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        database_status="connected" if db_ok else "unavailable",
        storage_status="writable" if storage_ok else "unavailable",
        timestamp=datetime.now(timezone.utc),
    )


def get_diagnostics(db: Session, settings: Settings) -> DiagnosticsResponse:
    """Return non-sensitive diagnostics for operators and setup verification."""
    db_connected = False
    fk_enabled = False
    try:
        db.execute(text("SELECT 1"))
        db_connected = True
        if settings.database_url.startswith("sqlite"):
            fk_row = db.execute(text("PRAGMA foreign_keys")).scalar()
            fk_enabled = bool(fk_row == 1)
    except Exception:
        db_connected = False

    storage_writable = StorageService(settings).is_writable()

    trades_count = int(db.scalar(select(func.count()).select_from(TradeCategory)) or 0)
    languages_count = int(db.scalar(select(func.count()).select_from(Language)) or 0)
    workshops_count = int(db.scalar(select(func.count()).select_from(Workshop)) or 0)
    workers_count = int(db.scalar(select(func.count()).select_from(WorkerProfile)) or 0)
    sessions_count = int(db.scalar(select(func.count()).select_from(InterviewSession)) or 0)
    guides_total = int(db.scalar(select(func.count()).select_from(KnowledgeGuide)) or 0)
    guides_approved = int(
        db.scalar(
            select(func.count())
            .select_from(KnowledgeGuide)
            .where(KnowledgeGuide.status == "approved")
        )
        or 0
    )
    guides_demo = int(
        db.scalar(
            select(func.count())
            .select_from(KnowledgeGuide)
            .where(KnowledgeGuide.origin_type == "demo_sample")
        )
        or 0
    )
    guides_verified = int(
        db.scalar(
            select(func.count())
            .select_from(KnowledgeGuide)
            .where(KnowledgeGuide.origin_type == "verified_capture")
        )
        or 0
    )

    return DiagnosticsResponse(
        app_name=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        database_connected=db_connected,
        sqlite_foreign_keys_enabled=fk_enabled,
        storage_writable=storage_writable,
        deterministic_local_mode=not settings.enable_optional_ai,
        optional_providers=evaluate_optional_providers(settings),
        counts=DiagnosticsCounts(
            trades=trades_count,
            languages=languages_count,
            workshops=workshops_count,
            workers=workers_count,
            interview_sessions=sessions_count,
            guides_total=guides_total,
            guides_approved=guides_approved,
            guides_demo=guides_demo,
            guides_verified=guides_verified,
        ),
        security_posture={
            "authentication": "prototype_signed_hmac_token_rbac",
            "public_registration_apprentice_only": "true",
            "token_revocation_on_logout": "true",
            "login_rate_limiting_enabled": "true",
            "cookie_csrf_protection": "true",
            "frontend_role_selector_trusted": "false",
            "server_side_authorization_enforced": "true",
            "api_exposure": "proxied_via_nginx_internal_backend",
            "input_validation": "pydantic_v2_enforced",
            "file_storage": "restricted_base_directory_path_checked",
            "secrets_policy": "no_mandatory_api_keys_ambient_keys_ignored",
        },
        checked_at=datetime.now(timezone.utc),
    )
