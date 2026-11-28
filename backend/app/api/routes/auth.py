"""Prototype hackathon authentication, apprentice-only public signup, and controlled provisioning."""

import secrets
from typing import Optional

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.auth import (
    CSRF_COOKIE_NAME,
    SESSION_COOKIE_NAME,
    AuthPrincipal,
    create_session_token,
    get_optional_principal,
    hash_pin,
    login_rate_limiter,
    require_master_or_reviewer,
    resolve_worker_auth_role,
    revoke_token,
    verify_pin,
)
from app.core.config import Settings, get_settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from app.db.session import get_db
from app.models.trade import TradeCategory
from app.models.worker import WorkerProfile
from app.schemas.auth import (
    AuthSessionRead,
    AuthTokenResponse,
    AuthUserRead,
    DemoAccountInfo,
    DemoAccountListResponse,
    LoginRequest,
    ProvisionWorkerRequest,
    RegisterWorkerRequest,
    Round2DemoSessionRequest,
)
from app.schemas.common import MessageResponse
from app.schemas.worker import WorkerCreate, WorkerRead
from app.services import worker_service

router = APIRouter(prefix="/auth", tags=["Authentication"])

_ALLOWED_PUBLIC_ROLES = frozenset({"apprentice", "apprentice_mechanic", "apprentice_electrician"})


def _client_ip(request: Request) -> str:
    return request.client.host if request.client and request.client.host else "unknown"


def _principal_to_user(principal: AuthPrincipal) -> AuthUserRead:
    return AuthUserRead(
        worker_id=principal.worker_id,
        username=principal.username,
        full_name=principal.full_name,
        worker_role=principal.worker_role,
        auth_role=principal.auth_role,
        trade_id=principal.trade_id,
        trade_slug=principal.trade_slug,
        is_demo=principal.is_demo,
        demo_restricted=principal.demo_restricted,
    )


def _issue_session_response(
    response: Response,
    worker: WorkerProfile,
    trade_slug: Optional[str],
    settings: Settings,
    *,
    demo_restricted: bool = False,
) -> AuthTokenResponse:
    auth_role = resolve_worker_auth_role(worker.role, trade_slug)
    principal = AuthPrincipal(
        worker_id=worker.id,
        username=worker.username or f"worker_{worker.id}",
        full_name=worker.full_name,
        worker_role=worker.role,
        auth_role=auth_role,
        trade_id=worker.trade_id,
        trade_slug=trade_slug,
        is_demo=worker.is_demo,
        demo_restricted=demo_restricted,
        jti=secrets.token_urlsafe(16),
    )
    token = create_session_token(principal, settings)
    csrf_token = secrets.token_urlsafe(24)

    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=settings.auth_token_ttl_seconds,
        httponly=True,
        samesite="lax",
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=settings.auth_token_ttl_seconds,
        httponly=False,
        samesite="lax",
        path="/",
    )
    return AuthTokenResponse(access_token=token, user=_principal_to_user(principal))


@router.get(
    "/demo-accounts",
    response_model=DemoAccountListResponse,
    summary="Evaluation-only hackathon demo accounts directory",
)
def list_demo_accounts(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DemoAccountListResponse:
    """Return strictly the two evaluation-only hackathon demo accounts when provisioned and enabled.

    Never exposes pin_hash, and explicitly excludes Electrician Reviewer / privileged reviewer accounts.
    """
    if settings.round2_demo_access and settings.app_env.lower() != "production":
        return DemoAccountListResponse(
            accounts=[],
            limitation_notice=(
                "Round 2 temporary role-selection mode is active without disclosing evaluation PINs."
            ),
        )
    if not settings.enable_hackathon_demo:
        return DemoAccountListResponse(
            accounts=[],
            limitation_notice=(
                "Demonstration accounts are disabled. Public self-registration creates apprentice accounts only; "
                "Master Mechanic and Electrician Reviewer accounts require authorized provisioning."
            ),
        )

    candidates = [
        (settings.hackathon_demo_master_username.strip().lower(), settings.hackathon_demo_master_pin),
        (
            settings.hackathon_demo_apprentice_username.strip().lower(),
            settings.hackathon_demo_apprentice_pin,
        ),
    ]
    accounts: list[DemoAccountInfo] = []

    for uname, eval_pin in candidates:
        if not uname or not eval_pin:
            continue
        worker = db.scalar(
            select(WorkerProfile)
            .where(WorkerProfile.username == uname, WorkerProfile.is_active.is_(True))
            .options(selectinload(WorkerProfile.trade))
        )
        if worker is None or not verify_pin(eval_pin, worker.pin_hash):
            continue
        trade_slug = worker.trade.slug if worker.trade else None
        auth_role = resolve_worker_auth_role(worker.role, trade_slug)
        if auth_role == "electrician_reviewer":
            continue
        accounts.append(
            DemoAccountInfo(
                username=uname,
                full_name=worker.full_name,
                worker_id=worker.id,
                worker_role=worker.role,
                auth_role=auth_role,
                trade_slug=trade_slug,
                demo_pin_note="Evaluation-only account. Auto-fill credentials, then click Sign In.",
                evaluation_pin=eval_pin,
                is_evaluation_only=True,
            )
        )

    return DemoAccountListResponse(
        accounts=accounts,
        limitation_notice=(
            "Evaluation-only hackathon demo access for Master Mechanic (demo_master) and Apprentice "
            "(demo_apprentice). Electrician Reviewer approval workflows still require authorized "
            "electrician provisioning."
        ),
    )


@router.post("/login", response_model=AuthTokenResponse, summary="Sign in with username and PIN")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthTokenResponse:
    """Authenticate a worker, reviewer, or apprentice with sliding-window rate limiting."""
    uname = payload.username.strip().lower()
    client_ip = _client_ip(request)
    login_rate_limiter.check_allowed(
        client_ip=client_ip,
        username=uname,
        max_attempts=settings.auth_max_failed_logins,
        window_seconds=settings.auth_rate_window_seconds,
    )

    worker = db.scalar(
        select(WorkerProfile)
        .where(WorkerProfile.username == uname, WorkerProfile.is_active.is_(True))
        .options(selectinload(WorkerProfile.trade))
    )
    if worker is None or not verify_pin(payload.pin, worker.pin_hash):
        login_rate_limiter.record_failure(
            client_ip=client_ip,
            username=uname,
            window_seconds=settings.auth_rate_window_seconds,
        )
        raise UnauthorizedError("Invalid username or PIN.")

    login_rate_limiter.clear(client_ip=client_ip, username=uname)
    trade_slug = worker.trade.slug if worker.trade else None
    return _issue_session_response(response, worker, trade_slug, settings)


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Public apprentice-only account registration",
)
def register_worker_account(
    payload: RegisterWorkerRequest,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthTokenResponse:
    """Create a non-privileged Apprentice account only.

    Any attempt to self-register as a Master Mechanic, Electrician Reviewer,
    or other privileged role is rejected with 403 Forbidden.
    """
    if payload.role is not None and payload.role.strip().lower() not in _ALLOWED_PUBLIC_ROLES:
        raise ForbiddenError(
            "Public self-registration is restricted to apprentice accounts. "
            "Privileged Master Mechanic or Electrician Reviewer accounts require authorized provisioning."
        )

    trade = db.get(TradeCategory, payload.trade_id)
    if trade is None:
        raise NotFoundError(f"Trade category {payload.trade_id} was not found.")

    uname = payload.username.strip().lower()
    if db.scalar(select(WorkerProfile.id).where(WorkerProfile.username == uname)) is not None:
        raise ConflictError(f"Username '{uname}' is already registered.")

    enforced_role = (
        "apprentice_electrician"
        if trade.slug == "electrical-work"
        else "apprentice_mechanic"
        if trade.slug == "motorcycle-mechanics"
        else "apprentice"
    )

    created = worker_service.create_worker(
        db,
        WorkerCreate(
            full_name=payload.full_name,
            role=enforced_role,
            trade_id=payload.trade_id,
            workshop_id=payload.workshop_id,
            preferred_language_code=payload.preferred_language_code,
            years_experience=min(payload.years_experience, 10),
            specialization=payload.specialization,
            bio="Publicly registered apprentice account.",
            is_demo=False,
        ),
    )
    created.username = uname
    created.pin_hash = hash_pin(payload.pin)
    db.flush()
    return _issue_session_response(response, created, trade.slug, settings)


@router.post(
    "/provision",
    response_model=WorkerRead,
    status_code=status.HTTP_201_CREATED,
    summary="Controlled provisioning of senior or reviewer accounts",
)
def provision_worker_account(
    payload: ProvisionWorkerRequest,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_master_or_reviewer),
) -> WorkerRead:
    """Provision a named worker account strictly under authorized senior/reviewer governance."""
    if principal.demo_restricted:
        raise ForbiddenError(
            "Temporary Round 2 demonstration sessions cannot provision permanent worker accounts."
        )
    trade = db.get(TradeCategory, payload.trade_id)
    if trade is None:
        raise NotFoundError(f"Trade category {payload.trade_id} was not found.")

    target_auth_role = resolve_worker_auth_role(payload.role, trade.slug)
    if target_auth_role == "electrician_reviewer" and principal.auth_role != "electrician_reviewer":
        raise ForbiddenError(
            "Only an authorized Electrician Reviewer may provision qualified electrical reviewer accounts."
        )
    if target_auth_role == "master_mechanic" and principal.auth_role != "master_mechanic":
        raise ForbiddenError(
            "Only an authorized Master Mechanic may provision master mechanic accounts."
        )

    uname = payload.username.strip().lower()
    if db.scalar(select(WorkerProfile.id).where(WorkerProfile.username == uname)) is not None:
        raise ConflictError(f"Username '{uname}' is already registered.")

    created = worker_service.create_worker(
        db,
        WorkerCreate(
            full_name=payload.full_name,
            role=payload.role,
            trade_id=payload.trade_id,
            workshop_id=payload.workshop_id,
            preferred_language_code=payload.preferred_language_code,
            years_experience=payload.years_experience,
            specialization=payload.specialization,
            bio=f"Provisioned by authorized {principal.auth_role}.",
            is_demo=False,
        ),
    )
    created.username = uname
    created.pin_hash = hash_pin(payload.pin)
    db.flush()
    db.refresh(created)
    return WorkerRead.model_validate(created)


@router.post("/logout", response_model=MessageResponse, summary="Sign out and revoke session token")
def logout(
    response: Response,
    db: Session = Depends(get_db),
    principal: Optional[AuthPrincipal] = Depends(get_optional_principal),
) -> MessageResponse:
    """Revoke active session JTI server-side and clear session/CSRF cookies."""
    if principal is not None:
        revoke_token(db, principal)
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(key=CSRF_COOKIE_NAME, path="/")
    return MessageResponse(message="Signed out and token revoked cleanly.")


@router.post(
    "/round2-demo-session",
    response_model=AuthTokenResponse,
    summary="Temporary Round 2 role-based demo session entry (disabled unless ROUND2_DEMO_ACCESS=true)",
)
def enter_round2_demo_session(
    payload: Round2DemoSessionRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthTokenResponse:
    """Issue a scoped, demo-restricted session cookie exclusively in Round 2 demonstration environments.

    Never grants Electrician Reviewer privileges, never touches real/non-demo worker accounts,
    and automatically refuses requests in production or when ROUND2_DEMO_ACCESS is disabled.
    """
    env = settings.app_env.lower()
    if not settings.round2_demo_access or env not in ("development", "demo", "local", "test"):
        raise ForbiddenError("Round 2 temporary demonstration access is disabled.")

    origin = request.headers.get("Origin")
    if origin and origin not in settings.cors_origin_list:
        raise ForbiddenError("Cross-origin Round 2 demo session request rejected.")

    host_only = (request.headers.get("host") or "").split(":")[0].strip("[]").lower()
    allowed_hosts = {"", "localhost", "127.0.0.1"}
    if env == "test":
        allowed_hosts.add("testserver")
    if host_only not in allowed_hosts:
        raise ForbiddenError(
            "Round 2 temporary demonstration access is restricted to local demonstration hosts."
        )

    target_username = (
        (settings.hackathon_demo_master_username or "demo_master").strip().lower()
        if payload.role == "master"
        else (settings.hackathon_demo_apprentice_username or "demo_apprentice").strip().lower()
    )
    worker = db.scalar(
        select(WorkerProfile)
        .where(
            WorkerProfile.username == target_username,
            WorkerProfile.is_demo.is_(True),
            WorkerProfile.is_active.is_(True),
        )
        .options(selectinload(WorkerProfile.trade))
    )
    if worker is None:
        raise NotFoundError(
            f"Demo profile '{target_username}' is not provisioned for Round 2 demonstration."
        )

    trade_slug = worker.trade.slug if worker.trade else None
    resolved_role = resolve_worker_auth_role(worker.role, trade_slug)
    if resolved_role == "electrician_reviewer":
        raise ForbiddenError(
            "Electrician Reviewer privileges cannot be issued through Round 2 demonstration access."
        )
    if payload.role == "master" and resolved_role != "master_mechanic":
        raise ForbiddenError("Demo master target account does not hold Master Mechanic role.")
    if payload.role == "apprentice" and resolved_role != "apprentice":
        raise ForbiddenError("Demo apprentice target account does not hold Apprentice role.")

    return _issue_session_response(
        response,
        worker,
        trade_slug,
        settings,
        demo_restricted=True,
    )


@router.get("/session", response_model=AuthSessionRead, summary="Inspect active authenticated session")
def get_session(
    principal: Optional[AuthPrincipal] = Depends(get_optional_principal),
    settings: Settings = Depends(get_settings),
) -> AuthSessionRead:
    """Return server-verified identity and role from signed cookie or bearer token."""
    round2_enabled = bool(settings.round2_demo_access and settings.app_env.lower() != "production")
    if principal is None:
        return AuthSessionRead(
            authenticated=False,
            user=None,
            round2_demo_access=round2_enabled,
        )
    return AuthSessionRead(
        authenticated=True,
        user=_principal_to_user(principal),
        round2_demo_access=round2_enabled,
    )
