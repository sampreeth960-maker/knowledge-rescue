"""Signed HMAC-SHA256 session auth, revocation, CSRF protection, rate limiting, and RBAC."""

import base64
from collections import defaultdict
import hashlib
import hmac
import json
import secrets
from threading import Lock
import time
from dataclasses import dataclass
from typing import Dict, List, Literal, Optional

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import ForbiddenError, RateLimitError, UnauthorizedError
from app.db.session import get_db
from app.models.worker import RevokedToken

SESSION_COOKIE_NAME = "kr_session"
CSRF_COOKIE_NAME = "kr_csrf"
CSRF_HEADER_NAME = "X-CSRF-Token"

AuthRole = Literal["master_mechanic", "electrician_reviewer", "apprentice"]

_STATE_CHANGING_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


@dataclass(frozen=True)
class AuthPrincipal:
    """Server-verified identity and role derived strictly from signed session token."""

    worker_id: int
    username: str
    full_name: str
    worker_role: str
    auth_role: AuthRole
    trade_id: Optional[int]
    trade_slug: Optional[str]
    is_demo: bool
    demo_restricted: bool = False
    jti: str = ""
    expires_at: int = 0


class LoginRateLimiter:
    """Thread-safe sliding-window login failure limiter."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._failures: Dict[str, List[float]] = defaultdict(list)

    def _prune(self, key: str, now: float, window: int) -> List[float]:
        cutoff = now - window
        kept = [ts for ts in self._failures.get(key, []) if ts > cutoff]
        if kept:
            self._failures[key] = kept
        else:
            self._failures.pop(key, None)
        return kept

    def check_allowed(
        self,
        *,
        client_ip: str,
        username: str,
        max_attempts: int,
        window_seconds: int,
    ) -> None:
        now = time.monotonic()
        user_key = f"user:{client_ip}:{username}"
        ip_key = f"ip:{client_ip}"
        with self._lock:
            user_hits = self._prune(user_key, now, window_seconds)
            ip_hits = self._prune(ip_key, now, window_seconds)
            if len(user_hits) >= max_attempts or len(ip_hits) >= max_attempts * 3:
                raise RateLimitError(
                    f"Too many failed login attempts. Retry after {window_seconds} seconds."
                )

    def record_failure(self, *, client_ip: str, username: str, window_seconds: int) -> None:
        now = time.monotonic()
        with self._lock:
            self._prune(f"user:{client_ip}:{username}", now, window_seconds)
            self._prune(f"ip:{client_ip}", now, window_seconds)
            self._failures[f"user:{client_ip}:{username}"].append(now)
            self._failures[f"ip:{client_ip}"].append(now)

    def clear(self, *, client_ip: str, username: str) -> None:
        with self._lock:
            self._failures.pop(f"user:{client_ip}:{username}", None)

    def reset_all(self) -> None:
        with self._lock:
            self._failures.clear()


login_rate_limiter = LoginRateLimiter()


def hash_pin(pin: str) -> str:
    """Hash a demo/worker PIN using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return f"pbkdf2_sha256${salt}${digest}"


def verify_pin(pin: str, stored_hash: str) -> bool:
    """Verify a candidate PIN against stored PBKDF2-HMAC-SHA256 hash in constant time."""
    if not stored_hash or "$" not in stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "pbkdf2_sha256":
        return False
    _, salt, expected_hex = parts
    candidate = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return hmac.compare_digest(candidate, expected_hex)


def resolve_worker_auth_role(worker_role: str, trade_slug: Optional[str]) -> AuthRole:
    """Map persisted worker role + trade into strict server authorization tier."""
    normalized = (worker_role or "").strip().lower()
    if "apprentice" in normalized:
        return "apprentice"
    if normalized in ("experienced_electrician", "reviewer") or (
        normalized == "master_worker" and trade_slug == "electrical-work"
    ):
        return "electrician_reviewer"
    return "master_mechanic"


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(raw: str) -> bytes:
    padding = "=" * (-len(raw) % 4)
    return base64.urlsafe_b64decode(f"{raw}{padding}".encode("ascii"))


def create_session_token(principal: AuthPrincipal, settings: Settings) -> str:
    """Issue a signed HMAC-SHA256 bearer/cookie session token with unique JTI."""
    exp = principal.expires_at or (int(time.time()) + settings.auth_token_ttl_seconds)
    jti = principal.jti or secrets.token_urlsafe(16)
    payload = {
        "sub": principal.worker_id,
        "username": principal.username,
        "full_name": principal.full_name,
        "worker_role": principal.worker_role,
        "auth_role": principal.auth_role,
        "trade_id": principal.trade_id,
        "trade_slug": principal.trade_slug,
        "is_demo": principal.is_demo,
        "demo_restricted": principal.demo_restricted,
        "jti": jti,
        "exp": exp,
    }
    encoded = _b64url_encode(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    sig = hmac.new(
        settings.resolved_auth_secret.encode("utf-8"),
        encoded.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{encoded}.{_b64url_encode(sig)}"


def decode_session_token(token: str, settings: Settings) -> Optional[AuthPrincipal]:
    """Validate token signature, JTI, and expiration, returning ``AuthPrincipal`` or ``None``."""
    if not token or "." not in token:
        return None
    parts = token.split(".")
    if len(parts) != 2:
        return None
    encoded, sig_b64 = parts
    expected_sig = hmac.new(
        settings.resolved_auth_secret.encode("utf-8"),
        encoded.encode("ascii"),
        hashlib.sha256,
    ).digest()
    try:
        actual_sig = _b64url_decode(sig_b64)
    except Exception:
        return None
    if not hmac.compare_digest(actual_sig, expected_sig):
        return None

    try:
        payload = json.loads(_b64url_decode(encoded).decode("utf-8"))
        exp = int(payload.get("exp", 0))
        if exp < int(time.time()):
            return None
        jti = str(payload.get("jti", "")).strip()
        if not jti:
            return None
        auth_role = payload.get("auth_role")
        if auth_role not in ("master_mechanic", "electrician_reviewer", "apprentice"):
            return None
        return AuthPrincipal(
            worker_id=int(payload["sub"]),
            username=str(payload["username"]),
            full_name=str(payload["full_name"]),
            worker_role=str(payload["worker_role"]),
            auth_role=auth_role,
            trade_id=int(payload["trade_id"]) if payload.get("trade_id") is not None else None,
            trade_slug=str(payload["trade_slug"]) if payload.get("trade_slug") is not None else None,
            is_demo=bool(payload.get("is_demo", False)),
            demo_restricted=bool(payload.get("demo_restricted", False)),
            jti=jti,
            expires_at=exp,
        )
    except Exception:
        return None


def _extract_token(request: Request) -> tuple[Optional[str], bool]:
    """Return ``(token, via_cookie_only)``."""
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip(), False
    cookie_val = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_val:
        return cookie_val.strip(), True
    return None, False


def _verify_cookie_csrf(request: Request, settings: Settings) -> None:
    if request.method.upper() not in _STATE_CHANGING_METHODS:
        return

    origin = request.headers.get("Origin")
    if origin and origin not in settings.cors_origin_list:
        raise ForbiddenError("Cross-origin state-changing cookie request rejected.")

    csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME, "")
    csrf_header = request.headers.get(CSRF_HEADER_NAME, "")
    if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
        raise ForbiddenError("Missing or invalid CSRF token for cookie-authenticated request.")


def revoke_token(db: Session, principal: AuthPrincipal) -> None:
    """Persist token JTI in server revocation store so logout immediately invalidates it."""
    if not principal.jti:
        return
    if db.get(RevokedToken, principal.jti) is None:
        db.add(RevokedToken(jti=principal.jti, expires_at=principal.expires_at))
        db.flush()


def get_optional_principal(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Optional[AuthPrincipal]:
    """Return verified principal from Bearer header or HttpOnly cookie, enforcing revocation & CSRF."""
    token, via_cookie = _extract_token(request)
    if not token:
        return None
    principal = decode_session_token(token, settings)
    if principal is None:
        return None
    if db.get(RevokedToken, principal.jti) is not None:
        return None
    if via_cookie:
        _verify_cookie_csrf(request, settings)
    return principal


def require_principal(
    principal: Optional[AuthPrincipal] = Depends(get_optional_principal),
) -> AuthPrincipal:
    """Enforce that the request carries a valid, non-revoked signed session token."""
    if principal is None:
        raise UnauthorizedError("Valid sign-in session required to access this endpoint.")
    return principal


def require_master_or_reviewer(
    principal: AuthPrincipal = Depends(require_principal),
) -> AuthPrincipal:
    """Restrict authoring, review, workshop, and interview routes to senior roles."""
    if principal.auth_role not in ("master_mechanic", "electrician_reviewer"):
        raise ForbiddenError(
            "Apprentice accounts cannot author interviews, modify guides, or inspect unapproved drafts."
        )
    return principal
