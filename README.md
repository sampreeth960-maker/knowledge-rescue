# Knowledge Rescue

**Knowledge Rescue** is a voice-first, offline-capable practical knowledge preservation and grounded training platform for India's skilled workforce across five trades: **Motorcycle Mechanics**, **Electrical Work**, **Carpentry**, **Plumbing**, and **Welding & Fabrication**.

It captures senior technicians' practical workshop experience through adaptive interviews, preserves verbatim multilingual transcripts (including provisional interim speech), generates traceable A4 PDF guides after role-enforced review, and powers a strictly grounded Apprentice Knowledge Assistant—**without mandatory cloud LLMs, external AI APIs, or fabricated procedures**.

---

## Core Architecture

```
React 18 + TypeScript + Tailwind + Vite (Web Speech API + MediaRecorder + text fallback)
                     │  (/api/* proxy via Vite dev :5173 or Nginx :8081)
                     ▼
FastAPI + Pydantic v2 + HMAC-SHA256 Session RBAC
 ├── Adaptive Interview Engine (deterministic rule-based extraction & contradiction tracking)
 ├── Guide Lifecycle & Revision Service (draft -> pending_review -> approved -> archived)
 ├── Server-Side PDF Service (ReportLab 5 + uharfbuzz + SIL OFL Noto Sans fonts for 6 scripts)
 └── Grounded Apprentice Assistant (verified-only retrieval + mandatory safety rules)
                     │
                     ▼
SQLAlchemy 2.x + SQLite (FK-enforced)  +  Persistent PDF / Document Volume Storage
```

---

## Supported Trade Profiles

All five trades are operational in the database, UI, adaptive interview engine, guide generator, and trade-specific review checklists (`backend/app/services/adaptive_interview.py`, `guide_generator.py`, `knowledge_service.py`, `frontend/src/utils/tradeTerminology.ts`):

1. **Motorcycle Mechanics (`motorcycle-mechanics` — Active Pilot):** Engine, starting/battery, clutch, braking, mileage, overheating, fuel leakage, lighting, suspension, and wheel/chain faults. Approved by `master_mechanic`.
2. **Electrical Work (`electrical-work` — Extensible Ready):** MCB/RCCB tripping, socket faults, fan/capacitor checks, wiring/earthing, motor/pump starters, inverters, fuses, and voltage fluctuations. Enforces **qualified `electrician_reviewer` sign-off** (`qualified_electrical_review=true`), mandatory Electrical Safety Warnings, critical hazard alerts, and live-testing refusal.
3. **Carpentry (`carpentry` — Operational):** Joinery, door/shutter alignment, cabinet fitting, woodworking defects, finishing treatment, and dust/power-tool PPE precautions. Approved by `master_mechanic`.
4. **Plumbing (`plumbing` — Operational):** Supply and drainage systems, pipe materials (`CPVC`/`uPVC`/`PPR`/`GI`), leaks, blockages, valve/geyser isolation, and pressure testing. Approved by `master_mechanic`.
5. **Welding & Fabrication (`welding` — Operational):** Base metal grade/thickness, joint type/position (`1G`–`4G`), `SMAW`/`MIG`/`TIG` processes, distortion control, hot-work PPE, and weld inspection. Approved by `master_mechanic`.

> **Validation Scope Note:** Automated tests cover all five trades for question banks, adaptive interviews, guide structure, and UI terminology. Real-world workshop field pilots have **not** been conducted across any of the five trades.

---

## Multilingual & Voice Capabilities (Honest Scope)

- **Six Supported Languages / Scripts:** English (`en` / `en-IN`), Telugu (`te` / `te-IN`), Hindi (`hi` / `hi-IN`), Tamil (`ta` / `ta-IN`), Kannada (`kn` / `kn-IN`), and Malayalam (`ml` / `ml-IN`). *(Note: Marathi `mr` is seeded in the backend `languages` table for future expansion but does not have frontend voice or PDF font mapping.)*
- **Zero Machine Translation:** Knowledge Rescue performs **no automatic cross-language translation**. Worker statements are stored verbatim in their capture script. Requesting `english` or `bilingual` PDF mode on a non-English guide preserves the original text verbatim and displays an explicit non-translation disclosure notice. See [TRANSLATION_CAPABILITY_AUDIT.md](TRANSLATION_CAPABILITY_AUDIT.md) for full details.
- **Browser-Dependent Voice Capture & Playback:**
  - Speech-to-text uses the browser `Web Speech API` alongside independent `MediaRecorder` audio capture. Pending interim speech is preserved as **provisional segments** (`needsReview: true`) across silence endings, automatic restarts, pause, stop, and recoverable errors so spoken words are not silently discarded, and reconciled without duplication if finalized later.
  - Text-to-speech uses browser `SpeechSynthesis` and never silently switches to English when a regional OS voice is missing.
  - Accuracy and voice availability depend on the user's browser and OS; physical microphone/speaker testing in live Chrome is tracked separately in [docs/PHYSICAL_VOICE_CHECKLIST.md](docs/PHYSICAL_VOICE_CHECKLIST.md).
- **Deterministic Retrieval Limitations:** The Apprentice Assistant uses deterministic keyword/synonym matching and a small curated cross-script workshop hint dictionary (~35 Indic terms) rather than neural NLU. When no approved guide matches, it explicitly refuses rather than inventing steps.

---

## Authentication, Authorization & Round 2 Demo Mode

Server-side authentication uses **HMAC-SHA256 signed session tokens** (Bearer token + `HttpOnly; SameSite=Lax` cookie) and **PBKDF2-HMAC-SHA256 PIN hashing** (`backend/app/core/auth.py`):

| Role (`auth_role`) | Capabilities | Restrictions |
| :--- | :--- | :--- |
| `master_mechanic` | Create/edit interviews & guides, approve non-electrical trade guides, preview/download all PDFs, manage workers | **Cannot** approve Electrical Work guides (`403 Forbidden`) |
| `electrician_reviewer` | Create/edit interviews & guides, review & approve **Electrical Work** guides (`qualified_electrical_review=true`), generate/download PDFs | **Cannot** approve non-electrical guides (`403 Forbidden`) |
| `apprentice` | Browse approved non-demo guides (`/api/apprentice/guides`), download approved revision PDFs, query Apprentice Assistant (own query history) | Blocked (`403 Forbidden`) from drafts, pending revisions, archived guides, interviews, worker/workshop directories, and `?audience=master` spoofing |

### Round 2 Demo Access Behavior (`KR_ROUND2_DEMO_ACCESS`)

- Disabled by default (`KR_ROUND2_DEMO_ACCESS=false`) and strictly blocked (`403 Forbidden` / startup `ValueError`) when `KR_APP_ENV=production`.
- When enabled locally for demonstration (`KR_ROUND2_DEMO_ACCESS=true` in a local `backend/.env`), `/role` presents a **Master View / Apprentice View** role-selection screen backed by `POST /api/auth/round2-demo-session`, restricted to `localhost`/`127.0.0.1` and allowlisted `KR_CORS_ORIGINS`.
- Round 2 sessions issue `demo_restricted=true` tokens for `demo_master` and `demo_apprentice` without exposing PINs in frontend code, block `/api/auth/provision` (`403`), isolate `is_demo=false` worker records, and **do not** grant `electrician_reviewer` approval privileges.
- See [ROUND2_DEMO_ACCESS_NOTES.md](ROUND2_DEMO_ACCESS_NOTES.md) for the exact restoration steps to standard PIN login and public apprentice registration.

> **Security & Privacy Disclosures:**
> - Public self-registration (`POST /api/auth/register`) creates **Apprentice accounts only** (`403 Forbidden` on privileged role attempts). Senior/reviewer provisioning (`POST /api/auth/provision`) requires an authenticated matching-tier account. Prototype auth does **not** verify physical Aadhaar, workshop employment, or electrical licensing credentials.
> - Sessions enforce expiration (`KR_AUTH_TOKEN_TTL_SECONDS`), **server-side JTI token revocation on `/api/auth/logout`** (`revoked_tokens`), **sliding-window login rate limiting** (`429`), **double-submit `kr_csrf` / `X-CSRF-Token` + `Origin` verification**, and `KR_AUTH_SECRET_KEY` minimum 32-character validation (with optional `KR_REQUIRE_PERSISTENT_AUTH_SECRET=true` in production).
> - Never commit a real `.env` file, database backups, or private recordings/PDFs.

---

## Quick Start (Docker Compose)

1. Copy the example configuration and set a persistent secret (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   `.env.example` configures `KR_FRONTEND_PORT=8081` and matching `KR_CORS_ORIGINS` (`http://localhost:8081`, `http://127.0.0.1:8081`). *(Note: `docker-compose.yml` falls back to `8080` only if `KR_FRONTEND_PORT` is unset.)*
2. Build and start the containers:
   ```bash
   docker compose up --build
   ```
3. Verify the running services:
   - Frontend & Nginx reverse proxy: `http://localhost:8081`
   - Health check endpoint (via Nginx proxy): `http://localhost:8081/api/health`
   - Internal backend health check (container-to-container): `http://127.0.0.1:8000/api/health` *(backend port `8000` is exposed internally to Nginx, not published directly to the host)*
   - OpenAPI docs via proxy: `http://localhost:8081/api/docs`

### Persistent Storage & Safe Restarts

- `knowledge_rescue_sqlite_data` → `/data/db` (SQLite database & immutable guide revisions)
- `knowledge_rescue_documents_data` → `/data/documents` (uploaded audio/exports)
- `knowledge_rescue_pdfs_data` → `/srv/storage/pdfs` (server-generated A4 PDFs with SHA-256 verification)

```bash
docker compose stop       # Stop containers cleanly (preserves all volumes)
docker compose up -d      # Restart with existing database, guides & PDFs intact
```

> **WARNING:** Never run `docker compose down -v` routinely—`-v` deletes persistent SQLite, document, and PDF volumes.

---

## Local Development (Without Docker)

### Secure Local Environment Setup
Create a local `.env` from `.env.example` (never commit `.env` to version control). Leave `KR_ENABLE_OPTIONAL_AI=false` for deterministic offline operation; ambient `OPENAI_API_KEY`, `GEMINI_API_KEY`, and `ANTHROPIC_API_KEY` variables are ignored.

### Backend (Python 3.13)
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate      # Windows PowerShell (or source .venv/bin/activate on Linux/macOS)
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend (Node 18+ / React 18)
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## Testing & Verification Commands

### Backend (`pytest`)
```bash
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

Covers: database persistence & SQLite migrations, clean startup without demo seeding, adaptive interview scenarios and 5-trade question banks, guide generation & mandatory/optional checklist approval, ReportLab/HarfBuzz Unicode A4 PDFs across 6 scripts (`pypdf` + `pypdfium2`), grounded assistant retrieval & refusal, and RBAC / security hardening.

### Frontend (`vitest`, `tsc`, Vite build)
```bash
cd frontend
npm test -- --run
npx tsc --noEmit
npm run build
```

---

## Key API Endpoints & Limitations

- `GET /api/health` & `GET /api/diagnostics` — service/DB/storage health and non-sensitive diagnostics
- `POST /api/auth/login`, `POST /api/auth/register` (apprentice-only), `POST /api/auth/provision` (authenticated senior/reviewer), `POST /api/auth/round2-demo-session` (local Round 2 demo only), `POST /api/auth/logout` (server token revocation), `GET /api/auth/session`
- `GET /api/trades`, `GET /api/languages`, `GET/POST /api/workshops`, `GET/POST/PATCH /api/workers`
- `GET/POST /api/interviews`, `/pause`, `/resume`, `/complete`, `/qa`, `/generate-guide` (Master/Reviewer roles only)
- `GET/POST/PATCH /api/guides`, `/status`, `/revisions`, `/approval-logs` (role-separated approval by trade; mandatory checklist items enforced)
- `GET /api/apprentice/guides`, `/api/apprentice/guides/{id}`, `POST/GET /api/apprentice/queries` (approved non-demo guides only; returns no matches when library is empty)
- `POST/GET /api/guides/{id}/pdfs`, `GET /api/pdfs/{id}/preview|download|status`, `GET /api/apprentice/pdfs/{id}/preview|download`

---

## Additional Documentation & Licensing

- **Physical-Device Voice & Docker Checklist:** [docs/PHYSICAL_VOICE_CHECKLIST.md](docs/PHYSICAL_VOICE_CHECKLIST.md)
- **Hackathon Pitch & 3-Minute Demo Script:** [docs/HACKATHON_SUBMISSION.md](docs/HACKATHON_SUBMISSION.md)
- **Round 2 Demo Access & Restoration Guide:** [ROUND2_DEMO_ACCESS_NOTES.md](ROUND2_DEMO_ACCESS_NOTES.md)
- **Translation Capability Audit:** [TRANSLATION_CAPABILITY_AUDIT.md](TRANSLATION_CAPABILITY_AUDIT.md)
- **Software License:** [LICENSE](LICENSE) (MIT)
- **Font Licenses:** [backend/assets/fonts/FONT_LICENSES.md](backend/assets/fonts/FONT_LICENSES.md) (SIL OFL 1.1)
