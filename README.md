# Knowledge Rescue — Phase 1: Technical Foundation

Knowledge Rescue is a voice-first knowledge preservation platform for India's skilled workforce (initial pilot: **Motorcycle Mechanics**, extensible for **Electrical Work**, plumbing, carpentry, and welding).

## Phase 1 Scope

- Modular FastAPI + SQLAlchemy 2.x + SQLite backend with foreign-key enforcement and persistent document storage
- Structured knowledge guide lifecycle (`draft`, `pending_review`, `approved`, `archived`) with immutable revisions and apprentice access restricted to approved guides
- Clear separation of `demo_sample` vs `verified_capture` guides
- Zero mandatory API keys (deterministic local engines; ambient provider credentials ignored)
- Minimal React 18 + Vite + Tailwind + React Router + TypeScript foundation shell
- Docker Compose deployment with Nginx reverse proxy and persistent named volumes

## Quick Start (Docker Compose)

```bash
docker compose up --build
```

Once healthy, open `http://localhost:8080`.
Nginx serves the frontend and proxies `/api/*` internally to the backend container. The backend port (`8000`) and SQLite database are not exposed to the host.

## Stopping and Restarting Safely (Preserving Data)

To stop containers while keeping SQLite and generated documents intact:

```bash
docker compose stop
```

Or to remove containers and networks while preserving persistent named volumes:

```bash
docker compose down
```

To restart later using the existing persistent volumes:

```bash
docker compose up -d
```

> **WARNING:** Never run `docker compose down -v` as a routine cleanup command. The `-v` flag deletes the named volumes (`knowledge_rescue_sqlite_data`, `knowledge_rescue_documents_data`, and `knowledge_rescue_pdfs_data`) and permanently erases stored knowledge guides, SQLite metadata, and generated PDFs.

## Persistent PDF Storage & Backup (Phase 6)

- Generated A4 PDFs are stored on the persistent Docker volume `knowledge_rescue_pdfs_data` mounted at `/srv/storage/pdfs`, while metadata (`sha256_checksum`, `file_size_bytes`, `revision_id`, `approval_status_at_generation`) is stored in SQLite (`knowledge_rescue_sqlite_data`).
- Container restarts (`docker compose stop` / `docker compose up -d`) and image rebuilds (`docker compose up --build`) preserve both the SQLite database and previously generated PDF files.
- Approved revision PDFs retain a stable record and historical revisions are never overwritten when new revisions are approved.
- To back up both SQLite and generated PDFs without stopping volumes, copy `/data/db` and `/srv/storage/pdfs` from the running `backend` container or snapshot the named Docker volumes.

## Local Development (Without Docker)

### Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run backend tests:
```bash
cd backend
pytest
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Build frontend production bundle:
```bash
cd frontend
npm run build
```

## Manual Real-Device Chrome Voice Verification (Phase 3)

1. Start backend (`uvicorn app.main:app --port 8000`) and frontend (`npm run dev` on `http://localhost:5173`), or run `docker compose up --build` (`http://localhost:8080`).
2. Open Google Chrome (with microphone attached) and visit `/settings/voice` to inspect detected OS voices across `te-IN`, `en-IN`, `hi-IN`, `ta-IN`, `kn-IN`, and `ml-IN`.
3. Select a language without an installed OS voice (for example `te-IN` on desktop Windows if Telugu TTS is not installed) and click **Preview Master Voice** — verify the UI reports the missing voice honestly and does **not** silently fall back to English.
4. Switch to English (`en-IN`) or an installed voice, start **Preview Master Voice** (`0.95x`) and **Preview Apprentice Voice** (`0.85x`), and verify Pause, Resume, Stop, and Replay controls.
5. Open `/master/interview`, click **Speak Question**, and while audio is playing click **Start Microphone** — confirm browser prompts for microphone permission, TTS stops immediately upon mic activation, live interim text appears as you speak, and no duplicate final phrases are appended.
6. Test `/apprentice/assistant` on both Motorcycle Mechanics and Electrical Work: dictate or type an unmatched electrical question and confirm the trade-aware safety refusal appears and speaks at `0.85x`.
7. Resize Chrome DevTools viewport to mobile (`390x844`) and confirm the navigation drawer, voice controls, and typed fallback remain usable without horizontal overflow.

## Prototype Security Limitations (Phase 1–3)

- User authentication and role-based authorization tokens are not yet implemented; Phase 1 provides structural separation between author/review routes and apprentice routes without login enforcement.
- Local SQLite is intended for single-node pilot deployment; concurrent multi-writer production scaling will require PostgreSQL migration in a future phase.
- Optional cloud AI/speech/translation integrations are disabled by default and require explicit `KR_ENABLE_OPTIONAL_AI=true` plus `KR_OPTIONAL_*` keys.
