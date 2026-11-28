# Knowledge Rescue — Hackathon Submission Package & 3-Minute Demo Script

> **Important Honesty Note:** Knowledge Rescue starts with a **clean, empty knowledge library** (no pre-seeded guides or synthetic workshop records). This repository contains **no fabricated field pilot metrics, customer counts, workshop testimonials, or partner claims**.

---

## 1. Concise Project Description

**Knowledge Rescue** is an offline-capable, voice-first knowledge preservation and verified training platform for India's skilled workforce across five operational trades: **Motorcycle Mechanics**, **Electrical Work**, **Carpentry**, **Plumbing**, and **Welding & Fabrication**. It captures practical workshop troubleshooting from senior technicians through deterministic adaptive interviews, preserves verbatim multilingual transcripts (including provisional interim speech across natural pauses), generates traceable knowledge guides and Unicode A4 PDFs after role-enforced approval, and equips apprentices with a grounded safety-first Q&A assistant that refuses to invent unverified procedures.

## 2. Problem Statement & Target Users

- **Problem:** Across informal workshops, experienced tradespeople carry decades of practical diagnostic intuition (sounds, tolerances, safety traps) that disappears when they retire, while apprentices risk costly equipment damage or serious safety hazards when improvising without verified instructions.
- **Target Users:**
  1. **Senior Technicians / Master Tradespeople** (capturing real diagnostic workflows across Motorcycle Mechanics, Carpentry, Plumbing, and Welding & Fabrication)
  2. **Qualified Electrical Reviewers** (capturing and strictly auditing de-energized Electrical Work procedures)
  3. **Apprentices** (browsing approved guides, downloading multilingual PDFs, and querying the grounded Assistant)

## 3. Verified Technical Capabilities

- **Zero Mandatory Paid AI / Cloud Keys:** Works end-to-end with deterministic Python adaptive interviewing, guide generation, and retrieval — ambient third-party API keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) are explicitly ignored.
- **Reliable Voice Capture & Provisional Transcript Preservation:** Independent `MediaRecorder` audio capture runs alongside `Web Speech API` recognition. Pending interim speech is preserved as provisional segments (`needsReview: true`) across silence endings, pause, stop, and recoverable errors, and reconciled without duplication when finalized.
- **Provenance Without Fabrication:** Distinguishes suspected causes from confirmed findings, flags missing fields explicitly (`"Not provided."`), and preserves original worker transcripts verbatim alongside edit histories.
- **Role-Enforced Safety & Approval:** Server-side HMAC-SHA256 session tokens separate `master_mechanic`, `electrician_reviewer`, and `apprentice` permissions. Mandatory safety/quality checklist items must be completed before approval, Electrical Work guides require `electrician_reviewer` sign-off (`qualified_electrical_review=true`), and critical electrical hazard keywords trigger immediate safety alerts forbidding energized testing.
- **Server-Side Multilingual A4 PDFs:** Uses ReportLab 5 + HarfBuzz (`uharfbuzz`) + bundled SIL OFL Noto Sans fonts (`en`, `te`, `hi`, `ta`, `kn`, `ml`) saved persistently to disk with SHA-256 verification.

## 4. Five-Trade Coverage

All five trades are selectable on `/trade` and supported by trade-specific adaptive interview question banks, guide field mapping, safety policies, terminology, and approval checklists:
1. **Motorcycle Mechanics** (`motorcycle-mechanics`)
2. **Electrical Work** (`electrical-work`)
3. **Carpentry** (`carpentry`)
4. **Plumbing** (`plumbing`)
5. **Welding & Fabrication** (`welding`)

## 5. Dependencies & Deployment Summary

- **Frontend:** React 18, TypeScript, Vite (`5173` in local dev), Tailwind CSS, React Router v6, Vitest + Testing Library
- **Backend:** Python 3.13, FastAPI, SQLAlchemy 2.x, Pydantic v2, SQLite (FK-enabled), ReportLab 5 + `uharfbuzz`, `pypdf`, `pypdfium2`
- **Infrastructure:** Docker, Docker Compose, Nginx (`8081` host proxy via `.env.example` to internal backend `8000`) with named volumes (`knowledge_rescue_sqlite_data`, `knowledge_rescue_documents_data`, `knowledge_rescue_pdfs_data`). See [README.md](../README.md) for full run and verification commands.

## 6. Three-Minute Live Demonstration Script (Clean-Library Flow)

> **Preparation:** Start backend + frontend (or `cp .env.example .env && docker compose up --build`) and open `http://localhost:5173` (local dev) or `http://localhost:8081` (Docker). The knowledge library starts empty—everything shown is captured live during the demo.

1. **[0:00–0:20] The Knowledge-Loss Problem (`/`)**: Introduce Knowledge Rescue on the landing page, highlighting offline-first deterministic capture, verbatim provenance, and strict safety gating vs AI hallucination.
2. **[0:20–0:40] Enter Master View & Select Trade/Language (`/role` → `/trade`)**: Choose **Master View** on `/role` (in Round 2 demo mode, or sign in with your configured local credentials when `KR_ROUND2_DEMO_ACCESS=false`), then show all five operational trades and select **Motorcycle Mechanics** (or **Carpentry / Plumbing / Welding & Fabrication**) and **English / Telugu**.
3. **[0:40–1:15] Create a New Knowledge Capture & Adaptive Interview (`/master/record` → `/master/interview`)**: Start a new capture (e.g., commuter motorcycle clutch slip uphill), dictate or enter the initial observation, pause naturally or edit the transcript to show provisional speech preservation and verbatim edit tracking, and answer 2–3 adaptive follow-up questions.
4. **[1:15–1:45] Generate, Review & Approve Guide (`/master/guide/:id` → `/master/guide/:id/approve`)**: Generate the structured guide showing suspected causes separate from confirmed findings and explicit missing-field markers, submit to `pending_review`, complete the mandatory checklist items, and approve.
5. **[1:45–2:10] Server-Side A4 PDF Generation (`/pdf/:id`)**: Generate an A4 PDF (`original` or `bilingual`), inspect the live embedded preview showing the `APPROVED FIELD KNOWLEDGE GUIDE` banner, SHA-256 checksum, and verbatim transcript, and download.
6. **[2:10–3:00] Apprentice Mode, Grounded Answer, Refusal & Safety Alert (`/role` → `/apprentice/library` → `/apprentice/assistant`)**: Switch to **Apprentice View** (`Master View` locked), confirm the newly approved guide appears in the library, query the Apprentice Assistant for the newly captured topic (showing grounded attribution) and an uncaptured topic (showing explicit refusal), and optionally test an Electrical Work hazard query (`"burning smell and sparks inside isolator box"`) to show the mandatory Critical Electrical Hazard alert.

## 7. Pitch Deck Outline (Short Presentation)

- **Slide 1 — Title & Mission:** Knowledge Rescue: Voice-first knowledge preservation for India's skilled workshops.
- **Slide 2 — Problem:** Tacit troubleshooting skill leaves workshops when veteran tradespeople retire; generic AI chatbots invent dangerous repairs.
- **Slide 3 — Solution & Core Principles:** Adaptive capture -> Provenance-preserving review -> Verified A4 PDFs -> Strictly grounded apprentice Q&A.
- **Slide 4 — Architecture (Offline-First & Deterministic):** React/Vite + FastAPI/SQLite + ReportLab/HarfBuzz (5 trades, 6 Indian scripts, zero mandatory external LLM keys).
- **Slide 5 — Safety & Governance:** Server-enforced RBAC (`master_mechanic`, `electrician_reviewer`, `apprentice`), immutable revisions, mandatory checklist gating, electrical safety blocks.
- **Slide 6 — Expansion & Roadmap:** PostgreSQL scaling, reviewed multilingual translation workflow, real-workshop usability pilots, and optional opt-in ASR/translation plug-ins.

## 8. Verified Capabilities vs. Future Roadmap

- **Verified Prototype Capabilities:** Five-trade adaptive interview banks and guide generation; provisional interim speech preservation in mocked browser tests; role-separated approval workflows; ReportLab + HarfBuzz A4 PDFs across 6 scripts; deterministic grounded retrieval and refusal; HMAC-SHA256 sessions, CSRF protection, token revocation, and login rate limiting.
- **Current Limitations:** Prototype auth does not verify physical government IDs or electrical licenses; zero cross-language machine translation is implemented; deterministic retrieval relies on keyword/synonym matching rather than neural NLU; OS-level voice synthesis/recognition varies by browser/device and physical Chrome mic testing remains manual; single-node SQLite targets pilot loads.
- **Future Roadmap:** Multi-tenant PostgreSQL storage, human-reviewed `GuideRevisionTranslation` workflow (see [TRANSLATION_CAPABILITY_AUDIT.md](../TRANSLATION_CAPABILITY_AUDIT.md)), formal trade-board credential integration, and controlled real-workshop usability pilots.
