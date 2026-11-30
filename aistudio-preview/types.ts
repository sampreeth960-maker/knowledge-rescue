/**
 * AI Studio Preview-Only Compatibility Layer — Shared API Contract Types.
 *
 * Mirrors the exact request/response schemas expected by /frontend/src/api/client.ts.
 * This layer is isolated for Google AI Studio preview (ephemeral in-memory) and can be
 * removed without affecting the original /backend FastAPI application.
 */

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

export type AuthRole = "master_mechanic" | "electrician_reviewer" | "apprentice";
export type PdfDocumentMode = "original" | "english" | "bilingual";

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
  pilot_status: string;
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

export interface InternalWorkerRecord extends WorkerProfile {
  username: string;
  pin_hash: string;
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
  not_applicable_fields: string[];
  asked_bank_question_ids: string[];
  confidence_scores: Record<string, number>;
  original_statements: Array<Record<string, unknown>>;
  correction_history: Array<Record<string, unknown>>;
  unclassified_statements: string[];
  next_question: AdaptiveQuestion | null;
  interview_sufficient: boolean;
  completion_percent: number;
  safety_alert: AdaptiveSafetyAlert;
  completeness_assessment: CompletenessAssessment | null;
  safety_disclaimer: string;
}

export interface InterviewSession {
  id: number;
  worker_id: number;
  master_name: string;
  trade_id: number;
  trade_slug: string | null;
  trade_name: string | null;
  language_code: string;
  topic: string;
  equipment_or_vehicle: string;
  initial_problem: string;
  status: "in_progress" | "paused" | "completed" | "archived" | string;
  capture_mode: "voice_local" | "text_fallback" | string;
  is_demo: boolean;
  started_at: string;
  paused_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  suggested_prompts: string[];
  qa_entries: InterviewQAEntry[];
  transcript: TranscriptRecord | null;
  adaptive_state: AdaptiveInterviewState | null;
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
  parent_revision_number: number | null;
  title: string;
  summary: string;
  equipment_details: string;
  circuit_or_location: string;
  problem_description: string;
  conditions: string;
  symptoms: string[];
  possible_causes: string[];
  diagnostic_observations: string[];
  diagnostic_history: string[];
  confirmed_findings: string[];
  tools_required: string[];
  safety_warnings: string[];
  steps: GuideStep[];
  missing_fields: string[];
  field_sources: Record<string, string>;
  correction_history: Array<Record<string, unknown>>;
  trade_metadata: Record<string, unknown>;
  verification_notes: string;
  change_summary: string;
  edited_by_worker_id: number | null;
  reviewer_worker_id: number | null;
  reviewer_name_snapshot: string;
  reviewer_role_snapshot: string;
  review_checklist: Record<string, boolean>;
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
  reviewer_role_snapshot: string;
  checklist: Record<string, boolean>;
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
  trade_metadata: Record<string, unknown>;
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
  trade_safety_warning: string;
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
  retrieved_guide_ids: number[];
  retrieved_revision_ids: number[];
  is_refusal: boolean;
  response_summary: string;
  structured_answer: ApprenticeAssistantAnswer | null;
  created_at: string;
}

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

export interface InternalPdfRecord extends PdfDocumentRecord {
  buffer: Buffer;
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

export interface AuthUser {
  worker_id: number;
  username: string;
  full_name: string;
  worker_role: string;
  auth_role: AuthRole;
  trade_id: number | null;
  trade_slug: string | null;
  is_demo: boolean;
  demo_restricted: boolean;
}

export interface AuthPrincipal extends AuthUser {
  jti: string;
}

export interface AuthSessionState {
  authenticated: boolean;
  user: AuthUser | null;
  round2_demo_access: boolean;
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
