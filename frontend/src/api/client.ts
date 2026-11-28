export type GuideStatus = "draft" | "pending_review" | "approved" | "archived";
export type GuideOriginType = "verified_capture" | "demo_sample";
export type WorkerRole =
  | "master_mechanic"
  | "apprentice_mechanic"
  | "experienced_electrician"
  | "apprentice_electrician"
  | "master_worker"
  | "apprentice"
  | "reviewer";

export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  environment: string;
  database_status: string;
  storage_status: string;
  timestamp: string;
}

export interface OptionalProviderStatus {
  provider_id: string;
  name: string;
  configured: boolean;
  active: boolean;
  status_message: string;
  execution_mode: string;
  local_fallback: string;
}

export interface DiagnosticsPayload {
  app_name: string;
  version: string;
  environment: string;
  database_connected: boolean;
  sqlite_foreign_keys_enabled: boolean;
  storage_writable: boolean;
  deterministic_local_mode: boolean;
  optional_providers: OptionalProviderStatus[];
  counts: {
    trades: number;
    languages: number;
    workshops: number;
    workers: number;
    interview_sessions: number;
    guides_total: number;
    guides_approved: number;
    guides_demo: number;
    guides_verified: number;
  };
  security_posture: Record<string, string>;
  checked_at: string;
}

export interface TradeProfile {
  id: number;
  slug: string;
  name: string;
  description: string;
  pilot_status: "active_pilot" | "extensible_ready" | "planned" | string;
  is_active: boolean;
  default_prompts: string[];
  created_at: string;
  updated_at: string;
}

export interface LanguageProfile {
  code: string;
  name: string;
  native_name: string;
  script: string;
  is_active: boolean;
  created_at: string;
}

export interface WorkshopProfile {
  id: number;
  name: string;
  city: string;
  state: string;
  trade_id: number | null;
  address_notes: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkerProfile {
  id: number;
  full_name: string;
  role: WorkerRole;
  trade_id: number;
  workshop_id: number | null;
  preferred_language_code: string;
  years_experience: number;
  specialization: string;
  bio: string;
  is_demo: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InterviewQAEntry {
  id: number;
  session_id: number;
  sequence_no: number;
  question_key: string;
  question_text: string;
  answer_text: string;
  original_answer_text: string;
  status_tag: "answered" | "skipped" | "unknown" | "not_applicable" | string;
  is_skipped: boolean;
  audio_relative_path: string | null;
  duration_seconds: number | null;
  created_at: string;
}

export interface TranscriptRecord {
  id: number;
  session_id: number;
  language_code: string;
  raw_text: string;
  normalized_text: string;
  engine_used: string;
  word_count: number;
  created_at: string;
  updated_at: string;
}

export interface AdaptiveQuestion {
  question_key: string;
  label: string;
  question_text: string;
  reason: string;
  question_id?: string | null;
  category?: string | null;
  importance_level?: string | null;
  safety_classification?: string | null;
  question_intent?: string | null;
  expected_information?: string | null;
}

export interface CompletenessDimension {
  key: string;
  label: string;
  status:
    | "provided"
    | "not_provided"
    | "uncertain"
    | "conflicting"
    | "requires_expert_verification";
  summary: string;
  expert_verification_required: boolean;
}

export interface CompletenessAssessment {
  dimensions: CompletenessDimension[];
  provided_count: number;
  not_provided_count: number;
  uncertain_count: number;
  conflicting_count: number;
  expert_verification_count: number;
  critical_gaps: string[];
  technical_correctness_verified: boolean;
  completeness_note: string;
  bank_total_questions: number;
  bank_asked_count: number;
}

export interface UnclearFact {
  field: string;
  reason: string;
}

export interface ConflictingFact {
  field: string;
  previous_value: unknown;
  new_value: unknown;
  summary: string;
}

export interface AdaptiveSafetyAlert {
  level: string;
  hazards_detected: string[];
  warning_message: string;
  energized_work_prohibited: boolean;
}

export interface AdaptiveInterviewState {
  trade_slug: string;
  engine: string;
  known_facts: Record<string, unknown>;
  missing_facts: string[];
  unclear_facts: UnclearFact[];
  conflicting_facts: ConflictingFact[];
  questions_asked: string[];
  questions_awaiting: AdaptiveQuestion[];
  unknown_fields: string[];
  skipped_fields: string[];
  not_applicable_fields?: string[];
  asked_bank_question_ids?: string[];
  confidence_scores: Record<string, number>;
  original_statements: Array<Record<string, unknown>>;
  correction_history: Array<Record<string, unknown>>;
  unclassified_statements: string[];
  next_question: AdaptiveQuestion | null;
  interview_sufficient: boolean;
  completion_percent: number;
  safety_alert: AdaptiveSafetyAlert;
  completeness_assessment?: CompletenessAssessment | null;
  safety_disclaimer?: string;
}

export interface InterviewSession {
  id: number;
  worker_id: number;
  master_name?: string;
  trade_id: number;
  trade_slug?: string | null;
  trade_name?: string | null;
  language_code: string;
  topic: string;
  equipment_or_vehicle: string;
  initial_problem: string;
  status: "in_progress" | "paused" | "completed" | "archived" | string;
  capture_mode: "voice_local" | "text_fallback" | string;
  is_demo: boolean;
  started_at: string;
  paused_at?: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  suggested_prompts: string[];
  qa_entries: InterviewQAEntry[];
  transcript: TranscriptRecord | null;
  adaptive_state?: AdaptiveInterviewState | null;
}

export interface GuideStep {
  step_number: number;
  instruction: string;
  check_point: string;
}

export interface GuideRevision {
  id: number;
  guide_id: number;
  revision_number: number;
  parent_revision_number?: number | null;
  title: string;
  summary: string;
  equipment_details: string;
  circuit_or_location?: string;
  problem_description: string;
  conditions: string;
  symptoms: string[];
  possible_causes: string[];
  diagnostic_observations: string[];
  diagnostic_history?: string[];
  confirmed_findings: string[];
  tools_required: string[];
  safety_warnings: string[];
  steps: GuideStep[];
  missing_fields?: string[];
  field_sources?: Record<string, string>;
  correction_history?: Array<Record<string, unknown>>;
  trade_metadata?: Record<string, unknown>;
  verification_notes: string;
  change_summary: string;
  edited_by_worker_id: number | null;
  reviewer_worker_id?: number | null;
  reviewer_name_snapshot?: string;
  reviewer_role_snapshot?: string;
  review_checklist?: Record<string, boolean>;
  approval_status_at_revision: string;
  is_published_snapshot: boolean;
  created_at: string;
}

export interface KnowledgeGuide {
  id: number;
  slug: string;
  title: string;
  summary: string;
  trade_id: number;
  author_worker_id: number;
  source_session_id: number | null;
  language_code: string;
  status: GuideStatus;
  origin_type: GuideOriginType;
  is_demo: boolean;
  current_revision_number: number;
  approved_revision_number: number | null;
  approved_by_worker_id: number | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  trade_slug: string | null;
  trade_name: string | null;
  author_name: string | null;
  workshop_name: string | null;
  source_transcript_text: string | null;
  latest_revision: GuideRevision | null;
  approved_revision: GuideRevision | null;
}

export interface GuideApprovalLog {
  id: number;
  guide_id: number;
  revision_number: number;
  from_status: string;
  to_status: string;
  actor_worker_id: number | null;
  reviewer_role_snapshot?: string;
  checklist?: Record<string, boolean>;
  notes: string;
  created_at: string;
}

export interface ApprenticeAnswerSource {
  guide_id: number;
  revision_id: number;
  revision_number: number;
  approval_status: string;
  title: string;
  trade_name: string;
  author_name: string;
  workshop_name: string;
  reviewer_name: string;
  approved_at: string | null;
  relevance_score: number;
  matched_terms: string[];
  problem_description: string;
  equipment_details: string;
  circuit_or_location: string;
  conditions: string;
  symptoms: string[];
  diagnostic_observations: string[];
  diagnostic_history: string[];
  possible_causes: string[];
  confirmed_findings: string[];
  tools_required: string[];
  steps: GuideStep[];
  safety_warnings: string[];
  trade_metadata?: Record<string, unknown>;
  verification_notes: string;
  missing_details: string[];
}

export interface ApprenticeAssistantAnswer {
  grounded: boolean;
  is_refusal: boolean;
  transparent_notice: string;
  refusal_message: string;
  direct_answer: string;
  electrical_safety_warning: string;
  trade_safety_warning?: string;
  critical_hazards: string[];
  language_note: string;
  missing_details: string[];
  sources: ApprenticeAnswerSource[];
}

export interface ApprenticeQueryRecord {
  id: number;
  apprentice_worker_id: number | null;
  trade_id: number | null;
  language_code: string;
  query_text: string;
  matched_guide_id: number | null;
  retrieved_guide_ids?: number[];
  retrieved_revision_ids?: number[];
  is_refusal?: boolean;
  response_summary: string;
  structured_answer?: ApprenticeAssistantAnswer | null;
  created_at: string;
}

export type PdfDocumentMode = "original" | "english" | "bilingual";

export interface PdfDocumentRecord {
  id: number;
  guide_id: number;
  revision_id: number | null;
  revision_number: number;
  language_code: string;
  document_mode: PdfDocumentMode | string;
  file_name: string;
  file_size_bytes: number;
  sha256_checksum: string;
  page_count: number;
  generator_engine: string;
  approval_status_at_generation: string;
  document_type: string;
  generation_status: string;
  generated_at: string;
}

export interface PdfDocumentStatusRecord {
  document_id: number;
  guide_id: number;
  revision_number: number;
  generation_status: string;
  file_present_on_disk: boolean;
  sha256_checksum: string;
  file_size_bytes: number;
}

export type AuthRole = "master_mechanic" | "electrician_reviewer" | "apprentice";

export interface AuthUser {
  worker_id: number;
  username: string;
  full_name: string;
  worker_role: string;
  auth_role: AuthRole;
  trade_id: number | null;
  trade_slug: string | null;
  is_demo: boolean;
  demo_restricted?: boolean;
}

export interface AuthSessionState {
  authenticated: boolean;
  user: AuthUser | null;
  round2_demo_access?: boolean;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface DemoAccountInfo {
  username: string;
  full_name: string;
  worker_id: number;
  worker_role: string;
  auth_role: AuthRole;
  trade_slug: string | null;
  demo_pin_note: string;
  evaluation_pin?: string;
  is_evaluation_only?: boolean;
}

export interface DemoAccountsPayload {
  accounts: DemoAccountInfo[];
  limitation_notice: string;
}

const TOKEN_STORAGE_KEY = "kr.accessToken";
let memoryAccessToken: string | null = null;

export function getAuthToken(): string | null {
  if (memoryAccessToken) return memoryAccessToken;
  try {
    return typeof window !== "undefined" ? window.sessionStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  memoryAccessToken = token;
  try {
    if (typeof window !== "undefined") {
      if (token) {
        window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage restriction
  }
}

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "api_error") {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const method = (options?.method ?? "GET").toUpperCase();
  const csrfToken =
    method !== "GET" && method !== "HEAD" && method !== "OPTIONS" ? getCookie("kr_csrf") : null;
  const response = await fetch(url, {
    credentials: "include",
    ...options,
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...(options?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code = "api_error";
    try {
      const payload = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      if (payload?.error?.message) {
        message = payload.error.message;
      }
      if (payload?.error?.code) {
        code = payload.error.code;
      }
    } catch {
      // keep HTTP fallback message
    }
    throw new ApiClientError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export const apiClient = {
  getAuthSession: () => requestJson<AuthSessionState>("/api/auth/session"),
  enterRound2DemoRole: async (role: "master" | "apprentice"): Promise<AuthTokenResponse> => {
    const res = await requestJson<AuthTokenResponse>("/api/auth/round2-demo-session", {
      method: "POST",
      body: JSON.stringify({ role }),
    });
    setAuthToken(res.access_token);
    return res;
  },
  getDemoAccounts: () => requestJson<DemoAccountsPayload>("/api/auth/demo-accounts"),
  login: async (username: string, pin: string): Promise<AuthTokenResponse> => {
    const res = await requestJson<AuthTokenResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, pin }),
    });
    setAuthToken(res.access_token);
    return res;
  },
  registerAccount: async (payload: {
    full_name: string;
    username: string;
    pin: string;
    role?: WorkerRole;
    trade_id: number;
    workshop_id?: number | null;
    preferred_language_code: string;
    years_experience: number;
    specialization?: string;
  }): Promise<AuthTokenResponse> => {
    const res = await requestJson<AuthTokenResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setAuthToken(res.access_token);
    return res;
  },
  provisionAccount: async (payload: {
    full_name: string;
    username: string;
    pin: string;
    role: WorkerRole;
    trade_id: number;
    workshop_id?: number | null;
    preferred_language_code: string;
    years_experience: number;
    specialization?: string;
  }): Promise<WorkerProfile> =>
    requestJson<WorkerProfile>("/api/auth/provision", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: async (): Promise<{ message: string }> => {
    const res = await requestJson<{ message: string }>("/api/auth/logout", { method: "POST" });
    setAuthToken(null);
    return res;
  },

  getHealth: () => requestJson<HealthStatus>("/api/health"),
  getDiagnostics: () => requestJson<DiagnosticsPayload>("/api/diagnostics"),

  getTrades: () => requestJson<TradeProfile[]>("/api/trades"),
  getLanguages: () => requestJson<LanguageProfile[]>("/api/languages"),
  getWorkshops: () => requestJson<WorkshopProfile[]>("/api/workshops"),
  createWorkshop: (payload: {
    name: string;
    city: string;
    state: string;
    trade_id?: number | null;
    address_notes?: string;
    is_demo?: boolean;
  }) =>
    requestJson<WorkshopProfile>("/api/workshops", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getWorkers: (params?: { trade_id?: number; role?: string }) => {
    const query = new URLSearchParams();
    if (params?.trade_id) query.set("trade_id", String(params.trade_id));
    if (params?.role) query.set("role", params.role);
    const qs = query.toString();
    return requestJson<WorkerProfile[]>(`/api/workers${qs ? `?${qs}` : ""}`);
  },
  createWorker: (payload: {
    full_name: string;
    role: WorkerRole;
    trade_id: number;
    workshop_id?: number | null;
    preferred_language_code: string;
    years_experience: number;
    specialization?: string;
    bio?: string;
    is_demo?: boolean;
  }) =>
    requestJson<WorkerProfile>("/api/workers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateWorker: (
    workerId: number,
    payload: Partial<{
      full_name: string;
      role: WorkerRole;
      trade_id: number;
      workshop_id: number | null;
      preferred_language_code: string;
      years_experience: number;
      specialization: string;
      bio: string;
    }>
  ) =>
    requestJson<WorkerProfile>(`/api/workers/${workerId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getInterviews: (params?: { worker_id?: number; trade_id?: number; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.worker_id) query.set("worker_id", String(params.worker_id));
    if (params?.trade_id) query.set("trade_id", String(params.trade_id));
    if (params?.status) query.set("status", params.status);
    const qs = query.toString();
    return requestJson<InterviewSession[]>(`/api/interviews${qs ? `?${qs}` : ""}`);
  },
  getInterview: (sessionId: number) =>
    requestJson<InterviewSession>(`/api/interviews/${sessionId}`),
  createInterview: (payload: {
    worker_id?: number;
    master_name?: string;
    trade_id?: number;
    language_code?: string;
    topic: string;
    equipment_or_vehicle?: string;
    initial_problem?: string;
    capture_mode?: "voice_local" | "text_fallback";
    is_demo?: boolean;
  }) =>
    requestJson<InterviewSession>("/api/interviews", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  appendInterviewQA: (
    sessionId: number,
    payload: {
      question_key: string;
      question_text: string;
      answer_text: string;
      status_tag?: "answered" | "skipped" | "unknown" | "not_applicable";
      is_skipped?: boolean;
      duration_seconds?: number;
    }
  ) =>
    requestJson<InterviewSession>(`/api/interviews/${sessionId}/qa`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateInterviewQA: (
    sessionId: number,
    qaId: number,
    payload: {
      answer_text: string;
      status_tag?: "answered" | "skipped" | "unknown" | "not_applicable";
    }
  ) =>
    requestJson<InterviewSession>(`/api/interviews/${sessionId}/qa/${qaId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  completeInterview: (sessionId: number) =>
    requestJson<InterviewSession>(`/api/interviews/${sessionId}/complete`, {
      method: "POST",
    }),
  pauseInterview: (sessionId: number) =>
    requestJson<InterviewSession>(`/api/interviews/${sessionId}/pause`, {
      method: "POST",
    }),
  resumeInterview: (sessionId: number) =>
    requestJson<InterviewSession>(`/api/interviews/${sessionId}/resume`, {
      method: "POST",
    }),
  generateGuideFromInterview: (sessionId: number) =>
    requestJson<KnowledgeGuide>(`/api/interviews/${sessionId}/generate-guide`, {
      method: "POST",
    }),

  getGuides: (params?: {
    status?: GuideStatus;
    trade_id?: number;
    origin_type?: GuideOriginType;
  }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.trade_id) query.set("trade_id", String(params.trade_id));
    if (params?.origin_type) query.set("origin_type", params.origin_type);
    const qs = query.toString();
    return requestJson<KnowledgeGuide[]>(`/api/guides${qs ? `?${qs}` : ""}`);
  },
  getGuide: (guideId: number) => requestJson<KnowledgeGuide>(`/api/guides/${guideId}`),
  updateGuide: (
    guideId: number,
    payload: {
      title?: string;
      summary?: string;
      equipment_details?: string;
      circuit_or_location?: string;
      problem_description?: string;
      conditions?: string;
      symptoms?: string[];
      possible_causes?: string[];
      diagnostic_observations?: string[];
      diagnostic_history?: string[];
      confirmed_findings?: string[];
      tools_required?: string[];
      safety_warnings?: string[];
      steps?: GuideStep[];
      verification_notes?: string;
      change_summary: string;
      edited_by_worker_id?: number;
    }
  ) =>
    requestJson<KnowledgeGuide>(`/api/guides/${guideId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  transitionGuideStatus: (
    guideId: number,
    payload: {
      target_status: GuideStatus;
      actor_worker_id?: number;
      notes?: string;
      checklist_confirmed?: boolean;
      qualified_electrical_review?: boolean;
      checklist?: Record<string, boolean>;
    }
  ) =>
    requestJson<KnowledgeGuide>(`/api/guides/${guideId}/status`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getGuideRevisions: (guideId: number) =>
    requestJson<GuideRevision[]>(`/api/guides/${guideId}/revisions`),
  getGuideApprovalLogs: (guideId: number) =>
    requestJson<GuideApprovalLog[]>(`/api/guides/${guideId}/approval-logs`),

  getApprenticeGuides: (params?: { trade_id?: number }) => {
    const query = new URLSearchParams();
    if (params?.trade_id) query.set("trade_id", String(params.trade_id));
    const qs = query.toString();
    return requestJson<KnowledgeGuide[]>(`/api/apprentice/guides${qs ? `?${qs}` : ""}`);
  },
  getApprenticeGuide: (guideId: number) =>
    requestJson<KnowledgeGuide>(`/api/apprentice/guides/${guideId}`),
  submitApprenticeQuery: (payload: {
    apprentice_worker_id?: number | null;
    trade_id?: number | null;
    language_code: string;
    query_text: string;
  }) =>
    requestJson<ApprenticeQueryRecord>("/api/apprentice/queries", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getApprenticeQueries: (params?: { trade_id?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.trade_id) query.set("trade_id", String(params.trade_id));
    if (params?.limit) query.set("limit", String(params.limit));
    const qs = query.toString();
    return requestJson<ApprenticeQueryRecord[]>(
      `/api/apprentice/queries${qs ? `?${qs}` : ""}`
    );
  },

  generateGuidePdf: (
    guideId: number,
    payload: {
      revision_number?: number;
      document_mode: PdfDocumentMode;
      audience: "master" | "apprentice";
    }
  ) =>
    requestJson<PdfDocumentRecord>(`/api/guides/${guideId}/pdfs`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listGuidePdfs: (guideId: number, audience: "master" | "apprentice" = "master") =>
    requestJson<PdfDocumentRecord[]>(
      audience === "apprentice"
        ? `/api/apprentice/guides/${guideId}/pdfs`
        : `/api/guides/${guideId}/pdfs?audience=master`
    ),
  getPdfStatus: (documentId: number, audience: "master" | "apprentice" = "master") =>
    requestJson<PdfDocumentStatusRecord>(
      `/api/pdfs/${documentId}/status?audience=${audience}`
    ),
  getPdfPreviewUrl: (documentId: number, audience: "master" | "apprentice" = "master") =>
    audience === "apprentice"
      ? `/api/apprentice/pdfs/${documentId}/preview`
      : `/api/pdfs/${documentId}/preview?audience=master`,
  getPdfDownloadUrl: (documentId: number, audience: "master" | "apprentice" = "master") =>
    audience === "apprentice"
      ? `/api/apprentice/pdfs/${documentId}/download`
      : `/api/pdfs/${documentId}/download?audience=master`,
};
