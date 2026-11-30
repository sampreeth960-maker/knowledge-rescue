/**
 * AI Studio Preview-Only Compatibility Layer — Express API Router.
 *
 * Implements the REST endpoints expected by /frontend/src/api/client.ts so the
 * unmodified Knowledge Rescue React SPA runs in Google AI Studio Build.
 *
 * Honesty & Safety Guarantees:
 * - Clearly identifies itself as an ephemeral in-memory preview adapter (NOT FastAPI/SQLite).
 * - Enforces server-side RBAC (apprentice isolation, electrical reviewer gate, demo_restricted limits).
 * - Returns explicit 501 Not Implemented for unsupported operations instead of faking success.
 */

import crypto from "node:crypto";
import express from "express";
import type { NextFunction, Request, Response, Router } from "express";
import {
  buildAdaptiveState,
  rebuildTranscript,
  synthesizeDraftFromSession,
  TRADE_CHECKLIST_KEYS,
  TRADE_FIELD_SPECS,
} from "./adaptiveEngine.ts";
import { answerApprenticeQuery } from "./assistantEngine.ts";
import { renderPreviewGuidePdf } from "./pdfBuilder.ts";
import {
  createInitialPreviewStore,
  CSRF_COOKIE_NAME,
  hashPin,
  resolveAuthRole,
  SESSION_COOKIE_NAME,
  signSessionToken,
  stripWorkerSecrets,
  verifyPin,
  verifySessionToken,
} from "./store.ts";
import type {
  AuthPrincipal,
  GuideApprovalLog,
  GuideRevision,
  GuideStatus,
  InternalPdfRecord,
  InternalWorkerRecord,
  InterviewQAEntry,
  InterviewSession,
  KnowledgeGuide,
  PdfDocumentMode,
  PdfDocumentRecord,
  WorkerRole,
} from "./types.ts";

interface AuthedRequest extends Request {
  principal?: AuthPrincipal | null;
}

const ALLOWED_TRANSITIONS: Record<GuideStatus, Set<GuideStatus>> = {
  draft: new Set(["pending_review", "archived"]),
  pending_review: new Set(["approved", "draft", "archived"]),
  approved: new Set(["archived", "pending_review"]),
  archived: new Set(["draft"]),
};

const QUALIFIED_ELEC_ROLES = new Set(["experienced_electrician", "master_worker", "reviewer"]);
const APPRENTICE_ROLES = new Set(["apprentice", "apprentice_mechanic", "apprentice_electrician"]);

function sendApiError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

function serializeGuideForAudience(
  guide: KnowledgeGuide,
  apprenticeOnly: boolean
): KnowledgeGuide {
  if (!apprenticeOnly) return guide;
  return {
    ...guide,
    latest_revision: guide.approved_revision,
  };
}

function stripPdfBuffer(pdf: InternalPdfRecord): PdfDocumentRecord {
  const { buffer: _ignored, ...meta } = pdf;
  return meta;
}

export function createPreviewApiRouter(): Router {
  const router = express.Router();
  const store = createInitialPreviewStore();

  // Extract optional authenticated principal from Bearer header or HttpOnly cookie
  router.use((req: AuthedRequest, _res: Response, next: NextFunction) => {
    let rawToken: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      rawToken = authHeader.slice(7).trim();
    } else if (req.cookies?.[SESSION_COOKIE_NAME]) {
      rawToken = String(req.cookies[SESSION_COOKIE_NAME]);
    }
    req.principal = rawToken ? verifySessionToken(rawToken, store.revokedJtis) : null;
    next();
  });

  const requirePrincipal = (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.principal) {
      sendApiError(res, 401, "unauthorized", "Authentication required.");
      return;
    }
    next();
  };

  const requireMasterOrReviewer = (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.principal) {
      sendApiError(res, 401, "unauthorized", "Authentication required.");
      return;
    }
    if (req.principal.auth_role === "apprentice") {
      sendApiError(
        res,
        403,
        "forbidden",
        "Apprentice sessions cannot access Master or Reviewer endpoints."
      );
      return;
    }
    next();
  };

  const issueSession = (
    res: Response,
    worker: InternalWorkerRecord,
    demoRestricted: boolean
  ) => {
    const trade = store.trades.find((t) => t.id === worker.trade_id) ?? null;
    const tradeSlug = trade?.slug ?? null;
    const authRole = resolveAuthRole(worker.role, tradeSlug);
    const principal: AuthPrincipal = {
      worker_id: worker.id,
      username: worker.username,
      full_name: worker.full_name,
      worker_role: worker.role,
      auth_role: authRole,
      trade_id: worker.trade_id,
      trade_slug: tradeSlug,
      is_demo: worker.is_demo,
      demo_restricted: demoRestricted,
      jti: crypto.randomBytes(16).toString("base64url"),
    };
    const token = signSessionToken(principal);
    const csrf = crypto.randomBytes(24).toString("base64url");

    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 8 * 3600 * 1000,
    });
    res.cookie(CSRF_COOKIE_NAME, csrf, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 8 * 3600 * 1000,
    });

    const { jti: _jti, ...user } = principal;
    return {
      access_token: token,
      token_type: "bearer",
      user,
    };
  };

  // ── Health & Diagnostics ──────────────────────────────────────────────────

  router.get("/health", (_req: Request, res: Response) => {
    res.json({
      status: "preview_mode",
      service: "Knowledge Rescue (AI Studio Preview Adapter — FastAPI offline)",
      version: "0.1.0-aistudio-preview",
      environment: "aistudio-preview-in-memory",
      database_status: "in_memory_preview_non_persistent",
      storage_status: "ephemeral_memory_only",
      timestamp: new Date().toISOString(),
    });
  });

  router.get("/diagnostics", (_req: Request, res: Response) => {
    res.json({
      app_name: "Knowledge Rescue (AI Studio Preview Adapter)",
      version: "0.1.0-aistudio-preview",
      environment: "aistudio-preview-in-memory",
      database_connected: false,
      sqlite_foreign_keys_enabled: false,
      storage_writable: false,
      deterministic_local_mode: true,
      optional_providers: [
        {
          provider_id: "aistudio_preview_adapter",
          name: "AI Studio Node.js Preview Adapter",
          configured: true,
          active: true,
          status_message: "Preview-only in-memory mode (original Python FastAPI + SQLite not running)",
          execution_mode: "ephemeral_in_memory",
          local_fallback: "Run /backend with Python/FastAPI or Docker Compose outside AI Studio for full persistence.",
        },
        {
          provider_id: "pdf_engine",
          name: "PDF Rendering Engine",
          configured: true,
          active: true,
          status_message: "Preview PDFKit (ephemeral memory; ReportLab + uharfbuzz unavailable in Node runtime)",
          execution_mode: "preview_pdfkit",
          local_fallback: "Original ReportLab + uharfbuzz engine requires Python backend.",
        },
      ],
      counts: {
        trades: store.trades.length,
        languages: store.languages.length,
        workshops: store.workshops.length,
        workers: store.workers.length,
        interview_sessions: store.sessions.length,
        guides_total: store.guides.length,
        guides_approved: store.guides.filter((g) => g.status === "approved").length,
        guides_demo: store.guides.filter((g) => g.origin_type === "demo_sample").length,
        guides_verified: store.guides.filter((g) => g.origin_type === "verified_capture").length,
      },
      security_posture: {
        runtime_mode: "aistudio_preview_adapter_only",
        original_fastapi_running: "false",
        persistence: "ephemeral_in_memory_only",
        authentication: "preview_hmac_token_rbac",
        server_side_authorization_enforced: "true",
      },
      checked_at: new Date().toISOString(),
    });
  });

  router.post("/diagnostics/reset-demo", requireMasterOrReviewer, (_req: Request, res: Response) => {
    sendApiError(
      res,
      501,
      "not_implemented_in_preview",
      "SQLite demo database reset is unavailable in the AI Studio preview adapter. Restart the preview server to reset ephemeral in-memory state."
    );
  });

  // ── Authentication & Session ──────────────────────────────────────────────

  router.get("/auth/session", (req: AuthedRequest, res: Response) => {
    if (!req.principal) {
      res.json({
        authenticated: false,
        user: null,
        round2_demo_access: store.round2DemoAccess,
      });
      return;
    }
    const { jti: _jti, ...user } = req.principal;
    res.json({
      authenticated: true,
      user,
      round2_demo_access: store.round2DemoAccess,
    });
  });

  router.get("/auth/demo-accounts", (_req: Request, res: Response) => {
    res.json({
      accounts: [],
      limitation_notice:
        "AI Studio preview mode uses Round 2 role-based demo entry without exposing PINs. Electrician Reviewer approval still requires signing in with an authorized electrical reviewer account.",
    });
  });

  router.post("/auth/round2-demo-session", (req: Request, res: Response) => {
    if (!store.round2DemoAccess) {
      sendApiError(res, 403, "forbidden", "Round 2 temporary demonstration access is disabled.");
      return;
    }
    const role = String(req.body?.role ?? "").trim();
    if (role !== "master" && role !== "apprentice") {
      sendApiError(res, 422, "validation_error", "Role must be 'master' or 'apprentice'.");
      return;
    }
    const targetUsername = role === "master" ? "demo_master" : "demo_apprentice";
    const worker = store.workers.find(
      (w) => w.username === targetUsername && w.is_demo && w.is_active
    );
    if (!worker) {
      sendApiError(res, 404, "not_found", `Demo profile '${targetUsername}' not found.`);
      return;
    }
    res.json(issueSession(res, worker, true));
  });

  router.post("/auth/login", (req: Request, res: Response) => {
    const username = String(req.body?.username ?? "").trim().toLowerCase();
    const pin = String(req.body?.pin ?? "");
    const worker = store.workers.find((w) => w.username === username && w.is_active);
    if (!worker || !verifyPin(pin, worker.pin_hash)) {
      sendApiError(res, 401, "unauthorized", "Invalid username or PIN.");
      return;
    }
    res.json(issueSession(res, worker, false));
  });

  router.post("/auth/register", (req: Request, res: Response) => {
    const requestedRole = req.body?.role ? String(req.body.role).trim().toLowerCase() : null;
    if (requestedRole && !APPRENTICE_ROLES.has(requestedRole)) {
      sendApiError(
        res,
        403,
        "forbidden",
        "Public self-registration is restricted to apprentice accounts."
      );
      return;
    }
    const username = String(req.body?.username ?? "").trim().toLowerCase();
    const pin = String(req.body?.pin ?? "");
    const fullName = String(req.body?.full_name ?? "").trim();
    const tradeId = Number(req.body?.trade_id);
    if (!username || !pin || !fullName || !tradeId) {
      sendApiError(res, 422, "validation_error", "Missing required registration fields.");
      return;
    }
    if (store.workers.some((w) => w.username === username)) {
      sendApiError(res, 409, "conflict", `Username '${username}' is already registered.`);
      return;
    }
    const trade = store.trades.find((t) => t.id === tradeId);
    if (!trade) {
      sendApiError(res, 404, "not_found", `Trade category ${tradeId} was not found.`);
      return;
    }

    const now = new Date().toISOString();
    const enforcedRole: WorkerRole =
      trade.slug === "electrical-work"
        ? "apprentice_electrician"
        : trade.slug === "motorcycle-mechanics"
          ? "apprentice_mechanic"
          : "apprentice";

    const created: InternalWorkerRecord = {
      id: store.nextIds.worker++,
      username,
      pin_hash: hashPin(pin),
      full_name: fullName,
      role: enforcedRole,
      trade_id: tradeId,
      workshop_id: req.body?.workshop_id ? Number(req.body.workshop_id) : null,
      preferred_language_code: String(req.body?.preferred_language_code || "en"),
      years_experience: Math.min(Number(req.body?.years_experience ?? 0), 10),
      specialization: String(req.body?.specialization ?? ""),
      bio: "Preview-session registered apprentice account (ephemeral in-memory).",
      is_demo: false,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    store.workers.push(created);
    res.status(201).json(issueSession(res, created, false));
  });

  router.post("/auth/provision", requireMasterOrReviewer, (req: AuthedRequest, res: Response) => {
    if (req.principal?.demo_restricted) {
      sendApiError(
        res,
        403,
        "forbidden",
        "Temporary Round 2 demonstration sessions cannot provision permanent worker accounts."
      );
      return;
    }
    sendApiError(
      res,
      501,
      "not_implemented_in_preview",
      "Permanent worker provisioning requires the persistent SQLite/FastAPI backend outside AI Studio."
    );
  });

  router.post("/auth/logout", (req: AuthedRequest, res: Response) => {
    if (req.principal?.jti) {
      store.revokedJtis.add(req.principal.jti);
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    res.clearCookie(CSRF_COOKIE_NAME, { path: "/" });
    res.json({ message: "Signed out and preview token revoked cleanly." });
  });

  // ── Trades, Languages, Question Banks, Workshops ──────────────────────────

  router.get("/trades/question-banks/catalog", (_req: Request, res: Response) => {
    const perTrade: Record<string, { total_questions: number; categories: string[] }> = {};
    let total = 0;
    for (const [slug, specs] of Object.entries(TRADE_FIELD_SPECS)) {
      total += specs.length;
      perTrade[slug] = {
        total_questions: specs.length,
        categories: Array.from(new Set(specs.map((s) => s.category))),
      };
    }
    res.json({
      total_questions: total,
      trade_count: Object.keys(TRADE_FIELD_SPECS).length,
      trades: perTrade,
      preview_note: "Served by AI Studio preview adapter (subset of full Python question banks).",
    });
  });

  router.get("/trades/:slug/question-bank", (req: Request, res: Response) => {
    const slug = String(req.params.slug);
    const specs = TRADE_FIELD_SPECS[slug];
    if (!specs) {
      sendApiError(res, 404, "not_found", `Unsupported trade slug '${slug}'.`);
      return;
    }
    res.json({
      trade: slug,
      total_questions: specs.length,
      questions: specs.map((s) => ({
        question_id: `${slug}:${s.key}`,
        trade: slug,
        category: s.category,
        question_key: s.key,
        question_text: s.question_en,
        importance_level: s.importance_level,
        safety_classification: s.safety_classification,
      })),
    });
  });

  router.get("/trades", (req: Request, res: Response) => {
    const activeOnly = req.query.active_only === "true";
    res.json(activeOnly ? store.trades.filter((t) => t.is_active) : store.trades);
  });

  router.get("/trades/:slug", (req: Request, res: Response) => {
    const trade = store.trades.find((t) => t.slug === req.params.slug);
    if (!trade) {
      sendApiError(res, 404, "not_found", `Trade '${req.params.slug}' was not found.`);
      return;
    }
    res.json(trade);
  });

  router.get("/languages", (req: Request, res: Response) => {
    const activeOnly = req.query.active_only !== "false";
    res.json(activeOnly ? store.languages.filter((l) => l.is_active) : store.languages);
  });

  router.get("/workshops", requireMasterOrReviewer, (req: Request, res: Response) => {
    const tradeId = req.query.trade_id ? Number(req.query.trade_id) : null;
    const list = tradeId
      ? store.workshops.filter((w) => w.trade_id === tradeId)
      : store.workshops;
    res.json(list);
  });

  router.post("/workshops", requireMasterOrReviewer, (req: Request, res: Response) => {
    const name = String(req.body?.name ?? "").trim();
    const city = String(req.body?.city ?? "").trim();
    const state = String(req.body?.state ?? "").trim();
    if (!name || !city || !state) {
      sendApiError(res, 422, "validation_error", "Workshop name, city, and state are required.");
      return;
    }
    const now = new Date().toISOString();
    const created = {
      id: store.nextIds.workshop++,
      name,
      city,
      state,
      trade_id: req.body?.trade_id ? Number(req.body.trade_id) : null,
      address_notes: String(req.body?.address_notes ?? ""),
      is_demo: Boolean(req.body?.is_demo ?? true),
      created_at: now,
      updated_at: now,
    };
    store.workshops.push(created);
    res.status(201).json(created);
  });

  // ── Workers ───────────────────────────────────────────────────────────────

  router.get("/workers", requireMasterOrReviewer, (req: AuthedRequest, res: Response) => {
    const tradeId = req.query.trade_id ? Number(req.query.trade_id) : null;
    const role = req.query.role ? String(req.query.role) : null;
    const demoOnly = Boolean(req.principal?.demo_restricted);
    const list = store.workers
      .filter((w) => {
        if (demoOnly && !w.is_demo) return false;
        if (tradeId && w.trade_id !== tradeId) return false;
        if (role && w.role !== role) return false;
        return true;
      })
      .map(stripWorkerSecrets);
    res.json(list);
  });

  router.get("/workers/:id", requireMasterOrReviewer, (req: AuthedRequest, res: Response) => {
    const worker = store.workers.find((w) => w.id === Number(req.params.id));
    if (!worker) {
      sendApiError(res, 404, "not_found", "Worker profile not found.");
      return;
    }
    if (req.principal?.demo_restricted && !worker.is_demo) {
      sendApiError(
        res,
        403,
        "forbidden",
        "Real worker records cannot be accessed through temporary demo access."
      );
      return;
    }
    res.json(stripWorkerSecrets(worker));
  });

  router.post("/workers", requireMasterOrReviewer, (req: AuthedRequest, res: Response) => {
    const isDemo = Boolean(req.body?.is_demo);
    if (req.principal?.demo_restricted && !isDemo) {
      sendApiError(
        res,
        403,
        "forbidden",
        "Temporary Round 2 demo sessions cannot create non-demo worker records."
      );
      return;
    }
    const tradeId = Number(req.body?.trade_id);
    const trade = store.trades.find((t) => t.id === tradeId);
    if (!trade) {
      sendApiError(res, 404, "not_found", `Trade ${tradeId} was not found.`);
      return;
    }
    const role = String(req.body?.role ?? "master_mechanic") as WorkerRole;
    if (
      resolveAuthRole(role, trade.slug) === "electrician_reviewer" &&
      req.principal?.auth_role !== "electrician_reviewer"
    ) {
      sendApiError(
        res,
        403,
        "forbidden",
        "Only an authorized Electrician Reviewer may register qualified electrical reviewer profiles."
      );
      return;
    }
    const now = new Date().toISOString();
    const created: InternalWorkerRecord = {
      id: store.nextIds.worker++,
      username: `worker_${store.nextIds.worker}`,
      pin_hash: "",
      full_name: String(req.body?.full_name ?? "Worker").trim(),
      role,
      trade_id: tradeId,
      workshop_id: req.body?.workshop_id ? Number(req.body.workshop_id) : null,
      preferred_language_code: String(req.body?.preferred_language_code ?? "en"),
      years_experience: Number(req.body?.years_experience ?? 0),
      specialization: String(req.body?.specialization ?? ""),
      bio: String(req.body?.bio ?? ""),
      is_demo: isDemo,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    store.workers.push(created);
    res.status(201).json(stripWorkerSecrets(created));
  });

  router.patch("/workers/:id", requireMasterOrReviewer, (req: AuthedRequest, res: Response) => {
    const worker = store.workers.find((w) => w.id === Number(req.params.id));
    if (!worker) {
      sendApiError(res, 404, "not_found", "Worker profile not found.");
      return;
    }
    if (req.principal?.demo_restricted && !worker.is_demo) {
      sendApiError(
        res,
        403,
        "forbidden",
        "Real worker records cannot be modified through temporary demo access."
      );
      return;
    }
    const patch = req.body ?? {};
    if (patch.full_name !== undefined) worker.full_name = String(patch.full_name);
    if (patch.preferred_language_code !== undefined) {
      worker.preferred_language_code = String(patch.preferred_language_code);
    }
    if (patch.years_experience !== undefined) {
      worker.years_experience = Number(patch.years_experience);
    }
    if (patch.specialization !== undefined) worker.specialization = String(patch.specialization);
    if (patch.bio !== undefined) worker.bio = String(patch.bio);
    worker.updated_at = new Date().toISOString();
    res.json(stripWorkerSecrets(worker));
  });

  // ── Interviews ────────────────────────────────────────────────────────────

  router.get("/interviews", requireMasterOrReviewer, (req: Request, res: Response) => {
    const workerId = req.query.worker_id ? Number(req.query.worker_id) : null;
    const tradeId = req.query.trade_id ? Number(req.query.trade_id) : null;
    const statusFilter = req.query.status ? String(req.query.status) : null;
    const list = store.sessions
      .filter((s) => {
        if (workerId && s.worker_id !== workerId) return false;
        if (tradeId && s.trade_id !== tradeId) return false;
        if (statusFilter && s.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => b.id - a.id);
    res.json(list);
  });

  router.get("/interviews/:id", requireMasterOrReviewer, (req: Request, res: Response) => {
    const session = store.sessions.find((s) => s.id === Number(req.params.id));
    if (!session) {
      sendApiError(res, 404, "not_found", `Interview session ${req.params.id} was not found.`);
      return;
    }
    res.json(session);
  });

  router.post("/interviews", requireMasterOrReviewer, (req: AuthedRequest, res: Response) => {
    const workerId = Number(req.body?.worker_id || req.principal?.worker_id || 1);
    const worker = store.workers.find((w) => w.id === workerId) ?? store.workers[0];
    const tradeId = Number(req.body?.trade_id || worker?.trade_id || 1);
    const trade = store.trades.find((t) => t.id === tradeId) ?? store.trades[0];
    const topic = String(req.body?.topic ?? "").trim();
    if (!topic) {
      sendApiError(res, 422, "validation_error", "Interview topic is required.");
      return;
    }

    const now = new Date().toISOString();
    const sessionId = store.nextIds.session++;
    const session: InterviewSession = {
      id: sessionId,
      worker_id: worker.id,
      master_name: String(req.body?.master_name || worker.full_name).trim(),
      trade_id: trade.id,
      trade_slug: trade.slug,
      trade_name: trade.name,
      language_code: String(req.body?.language_code || worker.preferred_language_code || "en"),
      topic,
      equipment_or_vehicle: String(req.body?.equipment_or_vehicle ?? "").trim(),
      initial_problem: String(req.body?.initial_problem ?? "").trim(),
      status: "in_progress",
      capture_mode: String(req.body?.capture_mode || "voice_local"),
      is_demo: Boolean(req.body?.is_demo ?? false),
      started_at: now,
      paused_at: null,
      completed_at: null,
      created_at: now,
      updated_at: now,
      suggested_prompts: trade.default_prompts,
      qa_entries: [],
      transcript: null,
      adaptive_state: null,
    };

    const tBuilt = rebuildTranscript(session);
    session.transcript = {
      id: store.nextIds.transcript++,
      session_id: sessionId,
      language_code: session.language_code,
      raw_text: tBuilt.raw_text,
      normalized_text: tBuilt.normalized_text,
      engine_used: "aistudio_preview_in_memory",
      word_count: tBuilt.word_count,
      created_at: now,
      updated_at: now,
    };
    session.adaptive_state = buildAdaptiveState(session);
    store.sessions.push(session);
    res.status(201).json(session);
  });

  router.post("/interviews/:id/qa", requireMasterOrReviewer, (req: Request, res: Response) => {
    const session = store.sessions.find((s) => s.id === Number(req.params.id));
    if (!session) {
      sendApiError(res, 404, "not_found", `Interview session ${req.params.id} was not found.`);
      return;
    }
    const now = new Date().toISOString();
    const answerText = String(req.body?.answer_text ?? "").trim();
    const statusTag = String(
      req.body?.status_tag ?? (req.body?.is_skipped ? "skipped" : "answered")
    );
    const entry: InterviewQAEntry = {
      id: store.nextIds.qa++,
      session_id: session.id,
      sequence_no: session.qa_entries.length + 1,
      question_key: String(req.body?.question_key ?? `q_${session.qa_entries.length + 1}`),
      question_text: String(req.body?.question_text ?? ""),
      answer_text: answerText,
      original_answer_text: answerText,
      status_tag: statusTag,
      is_skipped: statusTag === "skipped" || Boolean(req.body?.is_skipped),
      audio_relative_path: null,
      duration_seconds:
        req.body?.duration_seconds !== undefined ? Number(req.body.duration_seconds) : null,
      created_at: now,
    };
    session.qa_entries.push(entry);
    session.updated_at = now;

    const tBuilt = rebuildTranscript(session);
    if (session.transcript) {
      session.transcript.raw_text = tBuilt.raw_text;
      session.transcript.normalized_text = tBuilt.normalized_text;
      session.transcript.word_count = tBuilt.word_count;
      session.transcript.updated_at = now;
    }
    session.adaptive_state = buildAdaptiveState(session);
    res.status(201).json(session);
  });

  router.patch("/interviews/:id/qa/:qaId", requireMasterOrReviewer, (req: Request, res: Response) => {
    const session = store.sessions.find((s) => s.id === Number(req.params.id));
    if (!session) {
      sendApiError(res, 404, "not_found", "Interview session not found.");
      return;
    }
    const qa = session.qa_entries.find((q) => q.id === Number(req.params.qaId));
    if (!qa) {
      sendApiError(res, 404, "not_found", "Interview Q&A entry not found.");
      return;
    }
    const now = new Date().toISOString();
    if (req.body?.answer_text !== undefined) {
      qa.answer_text = String(req.body.answer_text).trim();
    }
    if (req.body?.status_tag !== undefined) {
      qa.status_tag = String(req.body.status_tag);
      qa.is_skipped = qa.status_tag === "skipped";
    }
    session.updated_at = now;

    const tBuilt = rebuildTranscript(session);
    if (session.transcript) {
      session.transcript.raw_text = tBuilt.raw_text;
      session.transcript.normalized_text = tBuilt.normalized_text;
      session.transcript.word_count = tBuilt.word_count;
      session.transcript.updated_at = now;
    }
    session.adaptive_state = buildAdaptiveState(session);
    res.json(session);
  });

  router.post("/interviews/:id/pause", requireMasterOrReviewer, (req: Request, res: Response) => {
    const session = store.sessions.find((s) => s.id === Number(req.params.id));
    if (!session) {
      sendApiError(res, 404, "not_found", "Interview session not found.");
      return;
    }
    const now = new Date().toISOString();
    session.status = "paused";
    session.paused_at = now;
    session.updated_at = now;
    res.json(session);
  });

  router.post("/interviews/:id/resume", requireMasterOrReviewer, (req: Request, res: Response) => {
    const session = store.sessions.find((s) => s.id === Number(req.params.id));
    if (!session) {
      sendApiError(res, 404, "not_found", "Interview session not found.");
      return;
    }
    const now = new Date().toISOString();
    session.status = "in_progress";
    session.paused_at = null;
    session.updated_at = now;
    session.adaptive_state = buildAdaptiveState(session);
    res.json(session);
  });

  router.post("/interviews/:id/complete", requireMasterOrReviewer, (req: Request, res: Response) => {
    const session = store.sessions.find((s) => s.id === Number(req.params.id));
    if (!session) {
      sendApiError(res, 404, "not_found", "Interview session not found.");
      return;
    }
    const now = new Date().toISOString();
    session.status = "completed";
    session.completed_at = now;
    session.updated_at = now;
    session.adaptive_state = buildAdaptiveState(session);
    res.json(session);
  });

  router.post(
    "/interviews/:id/generate-guide",
    requireMasterOrReviewer,
    (req: AuthedRequest, res: Response) => {
      const session = store.sessions.find((s) => s.id === Number(req.params.id));
      if (!session) {
        sendApiError(res, 404, "not_found", "Interview session not found.");
        return;
      }
      const now = new Date().toISOString();
      const draft = synthesizeDraftFromSession(session);
      const guideId = store.nextIds.guide++;
      const revId = store.nextIds.revision++;
      const slugBase = draft.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 80);

      const worker = store.workers.find((w) => w.id === session.worker_id);
      const workshop = worker?.workshop_id
        ? store.workshops.find((ws) => ws.id === worker.workshop_id)
        : null;

      const revision: GuideRevision = {
        id: revId,
        guide_id: guideId,
        revision_number: 1,
        parent_revision_number: null,
        ...draft,
        change_summary: `Initial draft synthesized from interview #${session.id} (AI Studio preview)`,
        edited_by_worker_id: req.principal?.worker_id ?? session.worker_id,
        reviewer_worker_id: null,
        reviewer_name_snapshot: "",
        reviewer_role_snapshot: "",
        review_checklist: {},
        approval_status_at_revision: "draft",
        is_published_snapshot: false,
        created_at: now,
      };

      const guide: KnowledgeGuide = {
        id: guideId,
        slug: `${slugBase || "knowledge-guide"}-${crypto.randomBytes(4).toString("hex")}`,
        title: revision.title,
        summary: revision.summary,
        trade_id: session.trade_id,
        author_worker_id: session.worker_id,
        source_session_id: session.id,
        language_code: session.language_code,
        status: "draft",
        origin_type: "verified_capture",
        is_demo: false,
        current_revision_number: 1,
        approved_revision_number: null,
        approved_by_worker_id: null,
        approved_at: null,
        created_at: now,
        updated_at: now,
        trade_slug: session.trade_slug,
        trade_name: session.trade_name,
        author_name: session.master_name || worker?.full_name || "Master Technician",
        workshop_name: workshop?.name ?? "AI Studio Preview Session",
        source_transcript_text: session.transcript?.raw_text ?? null,
        latest_revision: revision,
        approved_revision: null,
      };

      store.guides.push(guide);
      store.revisionsByGuide.set(guideId, [revision]);
      store.approvalLogsByGuide.set(guideId, []);
      res.status(201).json(guide);
    }
  );

  // ── Knowledge Guides (Master / Reviewer) ──────────────────────────────────

  router.get("/guides", requireMasterOrReviewer, (req: Request, res: Response) => {
    const status = req.query.status ? String(req.query.status) : null;
    const tradeId = req.query.trade_id ? Number(req.query.trade_id) : null;
    const originType = req.query.origin_type ? String(req.query.origin_type) : null;
    const list = store.guides
      .filter((g) => {
        if (status && g.status !== status) return false;
        if (tradeId && g.trade_id !== tradeId) return false;
        if (originType && g.origin_type !== originType) return false;
        return true;
      })
      .sort((a, b) => b.id - a.id);
    res.json(list);
  });

  router.get("/guides/:id", requireMasterOrReviewer, (req: Request, res: Response) => {
    const guide = store.guides.find((g) => g.id === Number(req.params.id));
    if (!guide) {
      sendApiError(res, 404, "not_found", `Knowledge guide ${req.params.id} was not found.`);
      return;
    }
    res.json(guide);
  });

  router.patch("/guides/:id", requireMasterOrReviewer, (req: AuthedRequest, res: Response) => {
    const guide = store.guides.find((g) => g.id === Number(req.params.id));
    if (!guide || !guide.latest_revision) {
      sendApiError(res, 404, "not_found", `Knowledge guide ${req.params.id} was not found.`);
      return;
    }
    const base = guide.latest_revision;
    const body = req.body ?? {};
    const now = new Date().toISOString();
    const nextRevNo = guide.current_revision_number + 1;

    const newRev: GuideRevision = {
      ...base,
      id: store.nextIds.revision++,
      revision_number: nextRevNo,
      parent_revision_number: base.revision_number,
      title: body.title !== undefined ? String(body.title) : base.title,
      summary: body.summary !== undefined ? String(body.summary) : base.summary,
      equipment_details:
        body.equipment_details !== undefined ? String(body.equipment_details) : base.equipment_details,
      circuit_or_location:
        body.circuit_or_location !== undefined
          ? String(body.circuit_or_location)
          : base.circuit_or_location,
      problem_description:
        body.problem_description !== undefined
          ? String(body.problem_description)
          : base.problem_description,
      conditions: body.conditions !== undefined ? String(body.conditions) : base.conditions,
      symptoms: Array.isArray(body.symptoms) ? body.symptoms.map(String) : base.symptoms,
      possible_causes: Array.isArray(body.possible_causes)
        ? body.possible_causes.map(String)
        : base.possible_causes,
      diagnostic_observations: Array.isArray(body.diagnostic_observations)
        ? body.diagnostic_observations.map(String)
        : base.diagnostic_observations,
      diagnostic_history: Array.isArray(body.diagnostic_history)
        ? body.diagnostic_history.map(String)
        : base.diagnostic_history,
      confirmed_findings: Array.isArray(body.confirmed_findings)
        ? body.confirmed_findings.map(String)
        : base.confirmed_findings,
      tools_required: Array.isArray(body.tools_required)
        ? body.tools_required.map(String)
        : base.tools_required,
      safety_warnings: Array.isArray(body.safety_warnings)
        ? body.safety_warnings.map(String)
        : base.safety_warnings,
      steps: Array.isArray(body.steps) ? body.steps : base.steps,
      verification_notes:
        body.verification_notes !== undefined
          ? String(body.verification_notes)
          : base.verification_notes,
      change_summary: String(body.change_summary || "Edited guide revision"),
      edited_by_worker_id:
        body.edited_by_worker_id !== undefined
          ? Number(body.edited_by_worker_id)
          : req.principal?.worker_id ?? null,
      reviewer_worker_id: null,
      reviewer_name_snapshot: "",
      reviewer_role_snapshot: "",
      review_checklist: {},
      approval_status_at_revision: "draft",
      is_published_snapshot: false,
      created_at: now,
    };

    const revList = store.revisionsByGuide.get(guide.id) ?? [];
    revList.push(newRev);
    store.revisionsByGuide.set(guide.id, revList);

    guide.current_revision_number = nextRevNo;
    guide.latest_revision = newRev;
    guide.title = newRev.title;
    guide.summary = newRev.summary;
    // Editing an approved guide creates a new draft revision while preserving approved_revision snapshot!
    if (guide.status !== "draft") {
      guide.status = "draft";
    }
    guide.updated_at = now;
    res.json(guide);
  });

  router.post(
    "/guides/:id/status",
    requireMasterOrReviewer,
    (req: AuthedRequest, res: Response) => {
      const guide = store.guides.find((g) => g.id === Number(req.params.id));
      if (!guide || !guide.latest_revision) {
        sendApiError(res, 404, "not_found", `Knowledge guide ${req.params.id} was not found.`);
        return;
      }

      const targetStatus = String(req.body?.target_status ?? "") as GuideStatus;
      const allowed = ALLOWED_TRANSITIONS[guide.status];
      if (!allowed || !allowed.has(targetStatus)) {
        sendApiError(
          res,
          422,
          "invalid_transition",
          `Cannot transition guide from '${guide.status}' to '${targetStatus}'.`
        );
        return;
      }

      const actorWorkerId = Number(req.body?.actor_worker_id || req.principal?.worker_id || 0);
      const actor = store.workers.find((w) => w.id === actorWorkerId) ?? null;
      const isElec = guide.trade_slug === "electrical-work";
      const checklist: Record<string, boolean> =
        req.body?.checklist && typeof req.body.checklist === "object" ? req.body.checklist : {};

      if (targetStatus === "approved") {
        if (!actor || APPRENTICE_ROLES.has(actor.role)) {
          sendApiError(
            res,
            403,
            "forbidden",
            "Apprentice profiles are not authorized to approve knowledge guides."
          );
          return;
        }
        if (isElec) {
          if (req.principal?.auth_role !== "electrician_reviewer") {
            sendApiError(
              res,
              403,
              "forbidden",
              "Only an authenticated qualified Electrician Reviewer may approve Electrical Work guides."
            );
            return;
          }
          if (!req.body?.qualified_electrical_review || !QUALIFIED_ELEC_ROLES.has(actor.role)) {
            sendApiError(
              res,
              403,
              "forbidden",
              "Electrical Work guides require qualified electrical review confirmation."
            );
            return;
          }
        }

        const requiredKeys = (
          TRADE_CHECKLIST_KEYS[guide.trade_slug ?? "motorcycle-mechanics"] ??
          TRADE_CHECKLIST_KEYS["motorcycle-mechanics"]
        ).filter((k) => k !== "verification_documented");

        if (Object.keys(checklist).length > 0) {
          const missing = requiredKeys.filter((k) => !checklist[k]);
          if (missing.length > 0) {
            sendApiError(
              res,
              422,
              "validation_error",
              `All mandatory verification checklist items must be completed before approval (missing: ${missing.join(", ")}).`
            );
            return;
          }
        }

        const now = new Date().toISOString();
        const revList = store.revisionsByGuide.get(guide.id) ?? [];
        for (const r of revList) {
          r.is_published_snapshot = r.revision_number === guide.current_revision_number;
        }
        guide.latest_revision.approval_status_at_revision = "approved";
        guide.latest_revision.reviewer_worker_id = actor.id;
        guide.latest_revision.reviewer_name_snapshot = actor.full_name;
        guide.latest_revision.reviewer_role_snapshot = actor.role;
        guide.latest_revision.review_checklist = checklist;
        guide.approved_revision_number = guide.current_revision_number;
        guide.approved_revision = guide.latest_revision;
        guide.approved_by_worker_id = actor.id;
        guide.approved_at = now;
      } else {
        guide.latest_revision.approval_status_at_revision = targetStatus;
      }

      const prevStatus = guide.status;
      guide.status = targetStatus;
      guide.updated_at = new Date().toISOString();

      const log: GuideApprovalLog = {
        id: store.nextIds.approvalLog++,
        guide_id: guide.id,
        revision_number: guide.current_revision_number,
        from_status: prevStatus,
        to_status: targetStatus,
        actor_worker_id: actor?.id ?? null,
        reviewer_role_snapshot: actor?.role ?? "",
        checklist,
        notes: String(req.body?.notes ?? "").trim(),
        created_at: guide.updated_at,
      };
      const logs = store.approvalLogsByGuide.get(guide.id) ?? [];
      logs.push(log);
      store.approvalLogsByGuide.set(guide.id, logs);

      res.json(guide);
    }
  );

  router.get("/guides/:id/revisions", requireMasterOrReviewer, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!store.guides.some((g) => g.id === id)) {
      sendApiError(res, 404, "not_found", `Knowledge guide ${id} was not found.`);
      return;
    }
    res.json(store.revisionsByGuide.get(id) ?? []);
  });

  router.get(
    "/guides/:id/approval-logs",
    requireMasterOrReviewer,
    (req: Request, res: Response) => {
      const id = Number(req.params.id);
      if (!store.guides.some((g) => g.id === id)) {
        sendApiError(res, 404, "not_found", `Knowledge guide ${id} was not found.`);
        return;
      }
      res.json(store.approvalLogsByGuide.get(id) ?? []);
    }
  );

  // ── Apprentice Approved Knowledge & Grounded Assistant ────────────────────

  router.get("/apprentice/guides", requirePrincipal, (req: Request, res: Response) => {
    const tradeId = req.query.trade_id ? Number(req.query.trade_id) : null;
    const list = store.guides
      .filter((g) => {
        if (g.is_demo || g.origin_type === "demo_sample") return false;
        if (g.status === "archived" || g.approved_revision === null) return false;
        if (tradeId && g.trade_id !== tradeId) return false;
        return true;
      })
      .map((g) => serializeGuideForAudience(g, true));
    res.json(list);
  });

  router.get("/apprentice/guides/:id", requirePrincipal, (req: Request, res: Response) => {
    const guide = store.guides.find((g) => g.id === Number(req.params.id));
    if (!guide) {
      sendApiError(res, 404, "not_found", `Knowledge guide ${req.params.id} was not found.`);
      return;
    }
    if (
      guide.is_demo ||
      guide.origin_type === "demo_sample" ||
      guide.status === "archived" ||
      !guide.approved_revision
    ) {
      sendApiError(
        res,
        403,
        "forbidden",
        "Only verified, approved knowledge guides are accessible to apprentices."
      );
      return;
    }
    res.json(serializeGuideForAudience(guide, true));
  });

  router.post("/apprentice/queries", requirePrincipal, (req: AuthedRequest, res: Response) => {
    const queryText = String(req.body?.query_text ?? "").trim();
    if (!queryText) {
      sendApiError(res, 422, "validation_error", "Query text is required.");
      return;
    }
    const tradeId = req.body?.trade_id ? Number(req.body.trade_id) : null;
    const trade = tradeId ? store.trades.find((t) => t.id === tradeId) : undefined;
    const languageCode = String(req.body?.language_code ?? "en");

    let workerId: number | null =
      req.body?.apprentice_worker_id !== undefined && req.body?.apprentice_worker_id !== null
        ? Number(req.body.apprentice_worker_id)
        : req.principal?.worker_id ?? null;

    if (req.principal?.auth_role === "apprentice") {
      if (workerId !== null && workerId !== req.principal.worker_id) {
        sendApiError(
          res,
          403,
          "forbidden",
          "Apprentice accounts cannot submit queries under another worker ID."
        );
        return;
      }
      workerId = req.principal.worker_id;
    }

    const result = answerApprenticeQuery({
      queryText,
      languageCode,
      trade,
      approvedGuides: store.guides,
    });

    const record = {
      id: store.nextIds.apprenticeQuery++,
      apprentice_worker_id: workerId,
      trade_id: tradeId,
      language_code: languageCode,
      query_text: queryText,
      matched_guide_id: result.matchedGuideId,
      retrieved_guide_ids: result.retrievedGuideIds,
      retrieved_revision_ids: result.retrievedRevisionIds,
      is_refusal: result.answer.is_refusal,
      response_summary: result.responseSummary,
      structured_answer: result.answer,
      created_at: new Date().toISOString(),
    };
    store.apprenticeQueries.unshift(record);
    res.status(201).json(record);
  });

  router.get("/apprentice/queries", requirePrincipal, (req: AuthedRequest, res: Response) => {
    const tradeId = req.query.trade_id ? Number(req.query.trade_id) : null;
    const limit = Math.min(Math.max(Number(req.query.limit ?? 20), 1), 100);
    const scopedWorker =
      req.principal?.auth_role === "apprentice" ? req.principal.worker_id : null;

    const list = store.apprenticeQueries
      .filter((q) => {
        if (tradeId && q.trade_id !== tradeId) return false;
        if (scopedWorker && q.apprentice_worker_id !== scopedWorker) return false;
        return true;
      })
      .slice(0, limit);
    res.json(list);
  });

  // ── PDF Generation, Metadata, Preview & Download (Preview PDFKit) ─────────

  const enforcePdfAudience = (
    principal: AuthPrincipal,
    requested: string
  ): "master" | "apprentice" | null => {
    if (principal.auth_role === "apprentice") {
      if (requested !== "apprentice") return null;
      return "apprentice";
    }
    return requested === "apprentice" ? "apprentice" : "master";
  };

  router.post(
    "/guides/:id/pdfs",
    requirePrincipal,
    async (req: AuthedRequest, res: Response) => {
      const audience = enforcePdfAudience(req.principal!, String(req.body?.audience ?? "master"));
      if (!audience) {
        sendApiError(
          res,
          403,
          "forbidden",
          "Apprentice sessions cannot request master-level draft or unapproved PDF access."
        );
        return;
      }

      const guide = store.guides.find((g) => g.id === Number(req.params.id));
      if (!guide) {
        sendApiError(res, 404, "not_found", `Knowledge guide ${req.params.id} was not found.`);
        return;
      }

      const isApprentice = audience === "apprentice";
      if (isApprentice) {
        if (guide.is_demo || guide.origin_type === "demo_sample") {
          sendApiError(
            res,
            403,
            "forbidden",
            "Demonstration guide PDFs are not accessible as verified apprentice knowledge."
          );
          return;
        }
        if (guide.status === "archived" || guide.approved_revision_number === null) {
          sendApiError(
            res,
            403,
            "forbidden",
            "Only approved knowledge guide PDFs are accessible to apprentices."
          );
          return;
        }
      }

      const targetRevNo = isApprentice
        ? guide.approved_revision_number!
        : Number(req.body?.revision_number || guide.current_revision_number);

      const revList = store.revisionsByGuide.get(guide.id) ?? [];
      const revision = revList.find((r) => r.revision_number === targetRevNo);
      if (!revision) {
        sendApiError(
          res,
          404,
          "not_found",
          `Revision ${targetRevNo} for guide ${guide.id} was not found.`
        );
        return;
      }
      if (isApprentice && revision.approval_status_at_revision !== "approved") {
        sendApiError(res, 403, "forbidden", "Only approved revisions can be rendered for apprentices.");
        return;
      }

      const documentMode = (String(req.body?.document_mode || "original") as PdfDocumentMode);
      try {
        const built = await renderPreviewGuidePdf({ guide, revision, documentMode });
        const docTypeMap: Record<string, string> = {
          "electrical-work": "electrical_guide",
          carpentry: "carpentry_guide",
          plumbing: "plumbing_guide",
          welding: "welding_guide",
          "motorcycle-mechanics": "motorcycle_guide",
        };
        const fileName = `preview_guide_${guide.id}_rev_${revision.revision_number}_${documentMode}_${crypto
          .randomBytes(4)
          .toString("hex")}.pdf`;

        const pdfRecord: InternalPdfRecord = {
          id: store.nextIds.pdf++,
          guide_id: guide.id,
          revision_id: revision.id,
          revision_number: revision.revision_number,
          language_code: guide.language_code,
          document_mode: documentMode,
          file_name: fileName,
          file_size_bytes: built.sizeBytes,
          sha256_checksum: built.sha256,
          page_count: built.pageCount,
          generator_engine: "aistudio_preview_pdfkit_ephemeral",
          approval_status_at_generation: revision.approval_status_at_revision,
          document_type: docTypeMap[guide.trade_slug ?? ""] ?? "general_guide",
          generation_status: "completed",
          generated_at: new Date().toISOString(),
          buffer: built.buffer,
        };
        store.pdfs.unshift(pdfRecord);
        res.status(201).json(stripPdfBuffer(pdfRecord));
      } catch (err) {
        sendApiError(
          res,
          500,
          "pdf_generation_error",
          err instanceof Error ? err.message : "Failed to generate preview PDF."
        );
      }
    }
  );

  router.get("/guides/:id/pdfs", requirePrincipal, (req: AuthedRequest, res: Response) => {
    const audience = enforcePdfAudience(
      req.principal!,
      String(req.query.audience ?? "master")
    );
    if (!audience) {
      sendApiError(res, 403, "forbidden", "Apprentice sessions cannot request master PDF listings.");
      return;
    }
    const guideId = Number(req.params.id);
    const list = store.pdfs
      .filter((p) => {
        if (p.guide_id !== guideId) return false;
        if (audience === "apprentice" && p.approval_status_at_generation !== "approved") {
          return false;
        }
        return true;
      })
      .map(stripPdfBuffer);
    res.json(list);
  });

  router.get("/apprentice/guides/:id/pdfs", requirePrincipal, (req: Request, res: Response) => {
    const guideId = Number(req.params.id);
    const guide = store.guides.find((g) => g.id === guideId);
    if (!guide || guide.is_demo || guide.origin_type === "demo_sample" || !guide.approved_revision) {
      sendApiError(
        res,
        403,
        "forbidden",
        "Only verified approved guide PDFs are accessible to apprentices."
      );
      return;
    }
    const list = store.pdfs
      .filter(
        (p) =>
          p.guide_id === guideId &&
          p.revision_number === guide.approved_revision_number &&
          p.approval_status_at_generation === "approved"
      )
      .map(stripPdfBuffer);
    res.json(list);
  });

  router.get("/pdfs/:id/status", requirePrincipal, (req: AuthedRequest, res: Response) => {
    const audience = enforcePdfAudience(
      req.principal!,
      String(req.query.audience ?? "master")
    );
    if (!audience) {
      sendApiError(res, 403, "forbidden", "Forbidden audience.");
      return;
    }
    const doc = store.pdfs.find((p) => p.id === Number(req.params.id));
    if (!doc) {
      sendApiError(res, 404, "not_found", "PDF document not found.");
      return;
    }
    if (audience === "apprentice" && doc.approval_status_at_generation !== "approved") {
      sendApiError(res, 403, "forbidden", "Unapproved PDFs are inaccessible to apprentices.");
      return;
    }
    res.json({
      document_id: doc.id,
      guide_id: doc.guide_id,
      revision_number: doc.revision_number,
      generation_status: doc.generation_status,
      file_present_on_disk: false,
      sha256_checksum: doc.sha256_checksum,
      file_size_bytes: doc.file_size_bytes,
    });
  });

  const servePdf = (
    req: AuthedRequest,
    res: Response,
    forcedAudience: "master" | "apprentice" | null,
    disposition: "inline" | "attachment"
  ) => {
    const requested = forcedAudience ?? String(req.query.audience ?? "master");
    const audience = enforcePdfAudience(req.principal!, requested);
    if (!audience) {
      sendApiError(res, 403, "forbidden", "Forbidden audience.");
      return;
    }
    const doc = store.pdfs.find((p) => p.id === Number(req.params.id));
    if (!doc) {
      sendApiError(res, 404, "not_found", "PDF document not found.");
      return;
    }
    if (audience === "apprentice" && doc.approval_status_at_generation !== "approved") {
      sendApiError(res, 403, "forbidden", "Unapproved PDFs are inaccessible to apprentices.");
      return;
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${disposition}; filename="${doc.file_name}"`);
    res.send(doc.buffer);
  };

  router.get("/pdfs/:id/preview", requirePrincipal, (req: AuthedRequest, res: Response) => {
    servePdf(req, res, null, "inline");
  });
  router.get("/pdfs/:id/download", requirePrincipal, (req: AuthedRequest, res: Response) => {
    servePdf(req, res, null, "attachment");
  });
  router.get(
    "/apprentice/pdfs/:id/preview",
    requirePrincipal,
    (req: AuthedRequest, res: Response) => {
      servePdf(req, res, "apprentice", "inline");
    }
  );
  router.get(
    "/apprentice/pdfs/:id/download",
    requirePrincipal,
    (req: AuthedRequest, res: Response) => {
      servePdf(req, res, "apprentice", "attachment");
    }
  );

  // Explicit 501 for any unimplemented /api/* endpoint — never silently fake success
  router.use((req: Request, res: Response) => {
    sendApiError(
      res,
      501,
      "not_implemented_in_preview",
      `Endpoint ${req.method} /api${req.path} is not implemented in the AI Studio preview adapter. Run the original Python/FastAPI backend outside AI Studio for full functionality.`
    );
  });

  return router;
}
