# Knowledge Rescue — Round 2 Temporary Demo Access & Round 3 Restoration Guide

This document describes the temporary Round 2 role-selection demonstration mode gated behind `ROUND2_DEMO_ACCESS` (`KR_ROUND2_DEMO_ACCESS`), keeping full PIN authentication, public apprentice registration, and server-side RBAC intact for Round 3 restoration.

## 1. Configuration Flag

- **Backend flag**: `KR_ROUND2_DEMO_ACCESS` (also accepts `ROUND2_DEMO_ACCESS`) in `backend/.env` / `backend/app/core/config.py` (`Settings.round2_demo_access`, default `False`).
- **Environment safety**:
  - Defaults to `False` in code and when `app_env="test"` (unless explicitly enabled).
  - Explicitly rejected (`ValueError`) at startup and `403 Forbidden` at runtime if `KR_APP_ENV=production`.
  - Restricted on `/api/auth/round2-demo-session` to local demonstration hosts (`localhost`, `127.0.0.1`) and configured same-origin `KR_CORS_ORIGINS`.

## 2. Modified Files

- **Backend**
  - `backend/app/core/config.py` — Added `round2_demo_access` setting, production guard, and test `.env` isolation.
  - `backend/app/core/auth.py` — Added `demo_restricted` signed claim on `AuthPrincipal` / HMAC session tokens.
  - `backend/app/schemas/auth.py` — Added `round2_demo_access` to `AuthSessionRead`, `demo_restricted` to `AuthUserRead`, and strict `Round2DemoSessionRequest`.
  - `backend/app/db/init_db.py` — Added idempotent `_ensure_round2_demo_accounts` (only creates `is_demo=True` `demo_master` and `demo_apprentice` when `KR_ROUND2_DEMO_ACCESS=true` outside production).
  - `backend/app/api/routes/auth.py` — Added `POST /api/auth/round2-demo-session`, blocked permanent provisioning for `demo_restricted` sessions, suppressed `/api/auth/demo-accounts` PINs while Round 2 access is active, and preserved `login`, `register`, `provision`, `logout`, `session`.
  - `backend/app/api/routes/workers.py` — Enforced `is_demo=True` isolation for `demo_restricted` sessions so real (`is_demo=False`) worker records cannot be listed, read, created, or modified.
  - `backend/.env` & `.env.example` — Set `KR_ROUND2_DEMO_ACCESS=true` for local Round 2 demo; documented `KR_ROUND2_DEMO_ACCESS=false` default.
  - `backend/tests/test_round2_demo_access.py` — Automated backend RBAC, isolation, workflow, and restoration tests.
- **Frontend**
  - `frontend/src/api/client.ts` — Added `round2_demo_access` field & `enterRound2DemoRole` API helper.
  - `frontend/src/context/AppContext.tsx` — Added `round2DemoAccess` state synced from `/api/auth/session` and `enterDemoRole` action.
  - `frontend/src/pages/RoleSelectionPage.tsx` — Conditionally renders the clean two-card Round 2 Role Selection screen (Master View & Apprentice View) while retaining the Round 3 Sign In card and `ENABLE_PUBLIC_APPRENTICE_REGISTRATION` flow intact.
  - `frontend/src/App.tsx` — Redirects `/login`, `/signin`, `/register`, `/signup`, `/apprentice/register` cleanly to `/role`.
  - `frontend/src/components/SiteChrome.tsx`, `frontend/src/pages/LandingPage.tsx`, `frontend/src/pages/MasterDashboardPage.tsx`, `frontend/src/pages/ApprenticeDashboardPage.tsx`, `frontend/src/pages/LibraryPage.tsx`, `frontend/src/pages/NewRecordingPage.tsx` — Adapted `"Sign In"` labels dynamically when `round2DemoAccess` is enabled.
  - `frontend/src/test/Phase8SecurityAndE2E.test.tsx` — Automated UI tests for Round 2 Role Selection and Round 3 Sign In restoration.

## 3. Preserved Server-Side Security Boundaries

1. **No credentials in frontend code**: Frontend never sends or stores PINs; it submits `{ role: "master" | "apprentice" }` to `POST /api/auth/round2-demo-session`, which sets an `HttpOnly` HMAC-SHA256 cookie + CSRF cookie.
2. **All domain endpoints remain authenticated**: `/api/guides`, `/api/interviews`, `/api/workers`, `/api/apprentice/*`, `/api/pdfs/*`, and `/api/auth/provision` still enforce `require_principal` / `require_master_or_reviewer`.
3. **No Electrician Reviewer bypass**: `/api/auth/round2-demo-session` only accepts `"master"` or `"apprentice"`; Electrical Work guide approval (`electrical-work`) remains restricted to `electrician_reviewer` (`403 Forbidden` for `demo_master`).
4. **No real worker record exposure & no permanent provisioning**: Sessions issued via Round 2 carry `demo_restricted=True`, blocking `/api/auth/provision` (`403`) and filtering/blocking all `is_demo=False` worker records in `/api/workers`.
5. **Apprentice isolation unchanged**: Apprentices receive `403 Forbidden` on Master endpoints and can retrieve only `approved`, non-demo guides and apprentice PDFs.

## 4. Exact Round 3 Restoration Procedure

1. Open `C:\Users\sampr\OneDrive\Desktop\Knowledge-Rescue-Antigravity\backend\.env` and change:
   ```env
   KR_ROUND2_DEMO_ACCESS=false
   ```
   (Optionally disable `KR_ENABLE_HACKATHON_DEMO=false` for full production-style PIN login with zero demo cards.)
2. To restore public Apprentice self-registration in Round 3, set in `frontend/src/pages/RoleSelectionPage.tsx`:
   ```ts
   export const ENABLE_PUBLIC_APPRENTICE_REGISTRATION = true;
   ```
   and re-enable direct registration routes in `frontend/src/App.tsx` if a standalone registration route is desired.
3. Restart the backend Uvicorn server (`KR_APP_ENV=development` or `KR_APP_ENV=production` with a 32+ char `KR_AUTH_SECRET_KEY`). No authentication or database rebuild is required: existing PIN hashing, login rate limiting, CSRF protection, and registration endpoints activate immediately.
