"""Phase 8.1 security hardening tests: privilege escalation, session revocation, rate limiting, CSRF, secrets."""

import time
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.core.auth import (
    AuthPrincipal,
    create_session_token,
    login_rate_limiter,
)
from app.core.config import Settings
from app.main import create_app
from tests.conftest import auth_login


@pytest.mark.parametrize(
    "attempted_role",
    [
        "master_mechanic",
        "experienced_electrician",
        "reviewer",
        "master_worker",
        "admin",
        "superuser",
    ],
)
def test_public_registration_rejects_privileged_roles(anon_client: TestClient, attempted_role: str) -> None:
    """Public signup MUST reject any privileged or unrecognized role with 403 Forbidden."""
    elec = anon_client.get("/api/trades/electrical-work").json()
    resp = anon_client.post(
        "/api/auth/register",
        json={
            "full_name": "Escalation Attacker",
            "username": f"attacker_{attempted_role}",
            "pin": "7788",
            "role": attempted_role,
            "trade_id": elec["id"],
            "preferred_language_code": "en",
            "years_experience": 20,
        },
    )
    assert resp.status_code == 403
    assert "apprentice" in resp.json()["error"]["message"].lower()


def test_public_registration_rejects_extra_payload_fields_and_locks_electrical_signup_to_apprentice(
    anon_client: TestClient,
) -> None:
    """Extra auth_role fields must be forbidden (422), and electrical self-signup yields apprentice only."""
    elec = anon_client.get("/api/trades/electrical-work").json()

    tampered = anon_client.post(
        "/api/auth/register",
        json={
            "full_name": "Tampered Payload",
            "username": "tampered_payload_user",
            "pin": "5566",
            "trade_id": elec["id"],
            "preferred_language_code": "en",
            "auth_role": "electrician_reviewer",
        },
    )
    assert tampered.status_code == 422

    # Omitting role defaults cleanly to apprentice_electrician (never reviewer)
    signup = anon_client.post(
        "/api/auth/register",
        json={
            "full_name": "Public Elec Apprentice",
            "username": "public_elec_appr",
            "pin": "5566",
            "trade_id": elec["id"],
            "preferred_language_code": "en",
            "years_experience": 15,
        },
    )
    assert signup.status_code == 201
    user = signup.json()["user"]
    assert user["worker_role"] == "apprentice_electrician"
    assert user["auth_role"] == "apprentice"

    anon_client.headers["Authorization"] = f"Bearer {signup.json()['access_token']}"
    assert anon_client.get("/api/guides").status_code == 403
    assert (
        anon_client.post(
            "/api/guides",
            json={
                "title": "Unauthorized Electrical Guide",
                "summary": "Should not be allowed",
                "equipment_details": "MCB",
                "problem_description": "Test",
                "tools_required": [],
                "safety_warnings": [],
                "steps": [{"step_number": 1, "instruction": "Test", "check_point": ""}],
                "trade_id": elec["id"],
                "author_worker_id": user["worker_id"],
            },
        ).status_code
        == 403
    )


def test_controlled_provisioning_and_worker_role_escalation_protection(make_test_settings) -> None:
    """Only authorized roles of the matching governance tier can provision/assign senior roles."""
    login_rate_limiter.reset_all()
    settings = make_test_settings(db_name="phase8_1_provisioning.db")
    app = create_app(settings)
    with TestClient(app) as c:
        moto = c.get("/api/trades/motorcycle-mechanics").json()
        elec = c.get("/api/trades/electrical-work").json()

        # Unauthenticated provisioning -> 401
        unauth = c.post(
            "/api/auth/provision",
            json={
                "full_name": "No Auth Master",
                "username": "noauth_master",
                "pin": "4321",
                "role": "master_mechanic",
                "trade_id": moto["id"],
            },
        )
        assert unauth.status_code == 401

        # Apprentice provisioning -> 403
        auth_login(c, "apprentice_demo", settings.demo_apprentice_pin)
        appr_try = c.post(
            "/api/auth/provision",
            json={
                "full_name": "Apprentice Try",
                "username": "appr_try_prov",
                "pin": "4321",
                "role": "master_mechanic",
                "trade_id": moto["id"],
            },
        )
        assert appr_try.status_code == 403

        # Master Mechanic cannot provision an Electrician Reviewer
        auth_login(c, "master_moto", settings.demo_master_pin)
        cross_elec = c.post(
            "/api/auth/provision",
            json={
                "full_name": "Cross Role Elec",
                "username": "cross_elec",
                "pin": "4321",
                "role": "experienced_electrician",
                "trade_id": elec["id"],
            },
        )
        assert cross_elec.status_code == 403

        # Master Mechanic cannot escalate apprentice via PATCH /api/workers/{id} to electrical reviewer
        workers = c.get("/api/workers").json()
        appr_worker = next(w for w in workers if w["role"] == "apprentice_mechanic")
        patch_cross = c.patch(f"/api/workers/{appr_worker['id']}", json={"role": "experienced_electrician"})
        assert patch_cross.status_code == 403

        # Electrician Reviewer cannot provision a Master Mechanic
        auth_login(c, "reviewer_elec", settings.demo_reviewer_pin)
        cross_moto = c.post(
            "/api/auth/provision",
            json={
                "full_name": "Cross Role Moto",
                "username": "cross_moto",
                "pin": "4321",
                "role": "master_mechanic",
                "trade_id": moto["id"],
            },
        )
        assert cross_moto.status_code == 403

        # Same-tier authorized provisioning succeeds and login works
        ok_elec = c.post(
            "/api/auth/provision",
            json={
                "full_name": "Verified Reviewer Anand",
                "username": "verified_anand",
                "pin": "6789",
                "role": "experienced_electrician",
                "trade_id": elec["id"],
                "years_experience": 16,
            },
        )
        assert ok_elec.status_code == 201
        auth_login(c, "verified_anand", "6789")
        assert c.get("/api/auth/session").json()["user"]["auth_role"] == "electrician_reviewer"


def test_session_token_revocation_on_logout_and_expiry_enforcement(make_test_settings) -> None:
    """Logout revokes JTI server-side immediately for both Bearer tokens and cookies; expired tokens fail."""
    login_rate_limiter.reset_all()
    settings = make_test_settings(db_name="phase8_1_revocation.db")
    app = create_app(settings)
    with TestClient(app) as c:
        login_resp = c.post("/api/auth/login", json={"username": "master_moto", "pin": settings.demo_master_pin})
        assert login_resp.status_code == 200
        bearer_token = login_resp.json()["access_token"]
        csrf_cookie = c.cookies.get("kr_csrf")
        assert csrf_cookie

        # Bearer works before logout
        assert (
            c.get("/api/guides", headers={"Authorization": f"Bearer {bearer_token}"}).status_code
            == 200
        )

        # Logout revokes JTI server-side
        logout_resp = c.post("/api/auth/logout", headers={"Authorization": f"Bearer {bearer_token}"})
        assert logout_resp.status_code == 200

        # Replaying old Bearer token after logout fails immediately
        replay_guides = c.get("/api/guides", headers={"Authorization": f"Bearer {bearer_token}"})
        assert replay_guides.status_code == 401
        replay_session = c.get("/api/auth/session", headers={"Authorization": f"Bearer {bearer_token}"})
        assert replay_session.json()["authenticated"] is False

        # Expired token is rejected
        expired_principal = AuthPrincipal(
            worker_id=1,
            username="master_moto",
            full_name="Expired Master",
            worker_role="master_mechanic",
            auth_role="master_mechanic",
            trade_id=1,
            trade_slug="motorcycle-mechanics",
            is_demo=True,
            jti="expired-jti-check",
            expires_at=int(time.time()) - 30,
        )
        expired_token = create_session_token(expired_principal, settings)
        assert c.get("/api/guides", headers={"Authorization": f"Bearer {expired_token}"}).status_code == 401


def test_cookie_csrf_and_login_rate_limiting(make_test_settings) -> None:
    """Cookie-authenticated state-changing requests enforce CSRF double-submit & Origin; login rate-limits."""
    login_rate_limiter.reset_all()
    settings = make_test_settings(db_name="phase8_1_csrf_rate.db")
    app = create_app(settings)
    with TestClient(app) as c:
        # 5 bad logins succeed up to threshold, 6th triggers 429 Too Many Requests
        for _ in range(settings.auth_max_failed_logins):
            bad = c.post("/api/auth/login", json={"username": "master_moto", "pin": "0000"})
            assert bad.status_code == 401
        throttled = c.post("/api/auth/login", json={"username": "master_moto", "pin": settings.demo_master_pin})
        assert throttled.status_code == 429

        login_rate_limiter.reset_all()

        # Login sets HttpOnly kr_session + kr_csrf cookies
        ok = c.post("/api/auth/login", json={"username": "master_moto", "pin": settings.demo_master_pin})
        assert ok.status_code == 200
        csrf_val = c.cookies.get("kr_csrf")
        assert csrf_val

        moto = c.get("/api/trades/motorcycle-mechanics").json()
        worker_id = ok.json()["user"]["worker_id"]
        payload = {
            "worker_id": worker_id,
            "trade_id": moto["id"],
            "language_code": "en",
            "topic": "CSRF Protected Session",
            "equipment_or_vehicle": "Splendor",
            "initial_problem": "Testing CSRF guard.",
        }

        # Cookie-only POST without X-CSRF-Token -> 403
        no_csrf = c.post("/api/interviews", json=payload)
        assert no_csrf.status_code == 403

        # Disallowed cross-origin Origin -> 403
        bad_origin = c.post(
            "/api/interviews",
            json=payload,
            headers={"X-CSRF-Token": csrf_val, "Origin": "https://evil.example"},
        )
        assert bad_origin.status_code == 403

        # Matching double-submit X-CSRF-Token + allowed Origin -> 201
        valid_cookie_post = c.post(
            "/api/interviews",
            json=payload,
            headers={"X-CSRF-Token": csrf_val, "Origin": "http://localhost:5173"},
        )
        assert valid_cookie_post.status_code == 201


def test_secret_policy_validation_and_zero_secret_leakage(anon_client: TestClient, tmp_path: Path) -> None:
    """Explicit weak HMAC secret (<32 chars) must fail; diagnostics/demo endpoints never leak secrets or DB paths."""
    with pytest.raises(ValueError, match="32"):
        Settings(
            app_env="test",
            database_url=f"sqlite:///{(tmp_path / 'a.db').as_posix()}",
            documents_dir=tmp_path / "docs",
            auth_secret_key="too-short-secret",
        )

    with pytest.raises(ValueError, match="KR_AUTH_SECRET_KEY"):
        Settings(
            app_env="production",
            require_persistent_auth_secret=True,
            database_url=f"sqlite:///{(tmp_path / 'b.db').as_posix()}",
            documents_dir=tmp_path / "docs2",
            auth_secret_key="",
        )

    for endpoint in ("/api/health", "/api/diagnostics", "/api/auth/demo-accounts"):
        body = anon_client.get(endpoint).text
        for forbidden_substr in ("KR-MOTO-2026", "KR-ELEC-2026", "KR-APPR-2026", "pbkdf2_sha256", "test_knowledge_rescue.db"):
            assert forbidden_substr not in body
