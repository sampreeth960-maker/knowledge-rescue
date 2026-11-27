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

> **WARNING:** Never run `docker compose down -v` as a routine cleanup command. The `-v` flag deletes the named volumes (`knowledge_rescue_sqlite_data` and `knowledge_rescue_documents_data`) and permanently erases stored knowledge guides and files.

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

## Prototype Security Limitations (Phase 1)

- User authentication and role-based authorization tokens are not yet implemented; Phase 1 provides structural separation between author/review routes and apprentice routes without login enforcement.
- Local SQLite is intended for single-node pilot deployment; concurrent multi-writer production scaling will require PostgreSQL migration in a future phase.
- Optional cloud AI/speech/translation integrations are disabled by default and require explicit `KR_ENABLE_OPTIONAL_AI=true` plus `KR_OPTIONAL_*` keys.
