/**
 * AI Studio Preview-Only Compatibility Layer — Ephemeral In-Memory Store & Auth Helper.
 *
 * IMPORTANT:
 * - Data stored here is strictly EPHEMERAL IN-MEMORY for Google AI Studio preview only.
 * - It is NOT persistent and does NOT use SQLite or the original Python FastAPI backend.
 * - All preview/demo records are clearly labeled.
 * - Preserves server-side RBAC boundaries (Apprentice isolation, Electrician Reviewer gate,
 *   demo_restricted provisioning block, HMAC-SHA256 tokens, logout revocation).
 */

import crypto from "node:crypto";
import type {
  ApprenticeQueryRecord,
  AuthPrincipal,
  AuthRole,
  GuideApprovalLog,
  GuideRevision,
  InternalPdfRecord,
  InternalWorkerRecord,
  InterviewSession,
  KnowledgeGuide,
  LanguageProfile,
  TradeProfile,
  WorkerProfile,
  WorkshopProfile,
} from "./types.ts";
import { buildAdaptiveState, rebuildTranscript } from "./adaptiveEngine.ts";

export const SESSION_COOKIE_NAME = "kr_session";
export const CSRF_COOKIE_NAME = "kr_csrf";

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const derivedHex = crypto.scryptSync(pin, salt, 32).toString("hex");
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(derivedHex, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function resolveAuthRole(workerRole: string, tradeSlug: string | null): AuthRole {
  if (
    workerRole === "apprentice" ||
    workerRole === "apprentice_mechanic" ||
    workerRole === "apprentice_electrician"
  ) {
    return "apprentice";
  }
  if (
    workerRole === "experienced_electrician" ||
    workerRole === "reviewer" ||
    (workerRole === "master_worker" && tradeSlug === "electrical-work")
  ) {
    return "electrician_reviewer";
  }
  return "master_mechanic";
}

export function signSessionToken(principal: AuthPrincipal): string {
  const payload = {
    ...principal,
    exp: Math.floor(Date.now() / 1000) + 8 * 3600,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", EPHEMERAL_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  revokedJtis: Set<string>
): AuthPrincipal | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac("sha256", EPHEMERAL_SECRET)
    .update(encoded)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as AuthPrincipal & {
      exp?: number;
    };
    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!parsed.jti || revokedJtis.has(parsed.jti)) return null;
    return {
      worker_id: parsed.worker_id,
      username: parsed.username,
      full_name: parsed.full_name,
      worker_role: parsed.worker_role,
      auth_role: parsed.auth_role,
      trade_id: parsed.trade_id,
      trade_slug: parsed.trade_slug,
      is_demo: Boolean(parsed.is_demo),
      demo_restricted: Boolean(parsed.demo_restricted),
      jti: parsed.jti,
    };
  } catch {
    return null;
  }
}

export function stripWorkerSecrets(w: InternalWorkerRecord): WorkerProfile {
  return {
    id: w.id,
    full_name: w.full_name,
    role: w.role,
    trade_id: w.trade_id,
    workshop_id: w.workshop_id,
    preferred_language_code: w.preferred_language_code,
    years_experience: w.years_experience,
    specialization: w.specialization,
    bio: w.bio,
    is_demo: w.is_demo,
    is_active: w.is_active,
    created_at: w.created_at,
    updated_at: w.updated_at,
  };
}

export interface PreviewStore {
  round2DemoAccess: boolean;
  revokedJtis: Set<string>;
  trades: TradeProfile[];
  languages: LanguageProfile[];
  workshops: WorkshopProfile[];
  workers: InternalWorkerRecord[];
  sessions: InterviewSession[];
  guides: KnowledgeGuide[];
  revisionsByGuide: Map<number, GuideRevision[]>;
  approvalLogsByGuide: Map<number, GuideApprovalLog[]>;
  apprenticeQueries: ApprenticeQueryRecord[];
  pdfs: InternalPdfRecord[];
  nextIds: {
    trade: number;
    workshop: number;
    worker: number;
    session: number;
    qa: number;
    transcript: number;
    guide: number;
    revision: number;
    approvalLog: number;
    apprenticeQuery: number;
    pdf: number;
  };
}

export function createInitialPreviewStore(): PreviewStore {
  const now = new Date().toISOString();

  const languages: LanguageProfile[] = [
    { code: "te", name: "Telugu", native_name: "తెలుగు", script: "Telugu", is_active: true, created_at: now },
    { code: "en", name: "English", native_name: "English", script: "Latin", is_active: true, created_at: now },
    { code: "hi", name: "Hindi", native_name: "हिन्दी", script: "Devanagari", is_active: true, created_at: now },
    { code: "ta", name: "Tamil", native_name: "தமிழ்", script: "Tamil", is_active: true, created_at: now },
    { code: "kn", name: "Kannada", native_name: "ಕನ್ನಡ", script: "Kannada", is_active: true, created_at: now },
    { code: "ml", name: "Malayalam", native_name: "മലയാളം", script: "Malayalam", is_active: true, created_at: now },
    { code: "mr", name: "Marathi", native_name: "मराठी", script: "Devanagari", is_active: false, created_at: now },
  ];

  const trades: TradeProfile[] = [
    {
      id: 1,
      slug: "motorcycle-mechanics",
      name: "Motorcycle Mechanics",
      description:
        "Two-wheeler servicing, engine diagnostics, carburetor/FI tuning, clutch, brakes, and electrical faults.",
      pilot_status: "active_pilot",
      is_active: true,
      default_prompts: [
        "What exact symptom, sound, or bike behavior does the customer describe?",
        "Under what riding conditions (cold start, uphill load, high RPM) does it happen?",
        "Which spanners, feeler gauges, or spare seals should be ready first?",
        "What safety checks (hot exhaust, fuel shutoff, center stand) apply?",
        "Walk step-by-step through the workshop check and repair procedure.",
        "How do you road-test and verify the repair before delivery?",
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      slug: "electrical-work",
      name: "Electrical Work",
      description:
        "Domestic and commercial wiring, MCB/RCCB fault finding, earthing checks, and inverter/motor diagnostics.",
      pilot_status: "extensible_ready",
      is_active: true,
      default_prompts: [
        "What fault symptom or tripping pattern is occurring?",
        "Which electrical system or circuit/equipment is affected and under what load conditions?",
        "Which insulated tools, tester, and multimeter settings are required?",
        "What lockout, isolation, and PPE safety steps are mandatory?",
        "Explain the diagnostic observations and step-by-step isolation checks.",
        "How do you verify earthing, polarity, and load stability safely?",
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 3,
      slug: "plumbing",
      name: "Plumbing",
      description:
        "Domestic and commercial water supply, drainage lines, pipe joints, valves, leak diagnostics, and pressure testing.",
      pilot_status: "operational",
      is_active: true,
      default_prompts: [
        "Which plumbing system and location (bathroom, kitchen, overhead tank, drainage stack) is affected?",
        "What pipe material and diameter (CPVC, uPVC, PPR, GI, 15mm-110mm) and fittings are involved?",
        "What leakage, blockage, or pressure symptom is observed, and is it supply or drainage?",
        "Which tools, isolation valves, and safety checks (hot water, fumes, electrical geyser/pump isolation) apply?",
        "Walk step-by-step through the inspection and repair procedure.",
        "How do you pressure-test and maintain the system afterward?",
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 4,
      slug: "carpentry",
      name: "Carpentry",
      description:
        "Woodworking, joinery, shutter and door alignment, cabinet installation, finishing treatment, and structural repair.",
      pilot_status: "operational",
      is_active: true,
      default_prompts: [
        "What type of carpentry work or defect is being handled, and what wood/sheet material is used?",
        "What exact dimensions, thicknesses, and joint construction (mortise-tenon, dovetail, butt, concealed hinge) apply?",
        "What defect or alignment problem did inspection reveal?",
        "Which saws, planes, chisels, clamps, and power-tool/dust PPE precautions are mandatory?",
        "Walk step-by-step through the cutting, fitting, repair, and finishing treatment.",
        "How do you check alignment, squareness, and finish quality?",
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 5,
      slug: "welding",
      name: "Welding & Fabrication",
      description:
        "Metal fabrication, structural repair, SMAW/MIG/TIG welding procedures, distortion control, and weld defect inspection.",
      pilot_status: "operational",
      is_active: true,
      default_prompts: [
        "What fabrication or repair task, base metal grade, and plate/pipe thickness are involved?",
        "Which joint type, welding position (1G/2F/3G/4G), process, and electrode or filler rod apply?",
        "What weld defect, fit-up issue, or contamination was observed during inspection?",
        "What arc-flash PPE, fire clearance, fume ventilation, and cylinder safety rules are required?",
        "Walk step-by-step through edge preparation, tack welding, passes, and finishing checks.",
        "How do you inspect weld integrity, deslagging, and dimensional accuracy?",
      ],
      created_at: now,
      updated_at: now,
    },
  ];

  const workshops: WorkshopProfile[] = [
    {
      id: 1,
      name: "Secunderabad & Pune Two-Wheeler Pilot Garage (Preview Demo)",
      city: "Hyderabad",
      state: "Telangana",
      trade_id: 1,
      address_notes: "AI Studio preview in-memory demo workshop record (non-persistent)",
      is_demo: true,
      created_at: now,
      updated_at: now,
    },
  ];

  const workers: InternalWorkerRecord[] = [
    {
      id: 1,
      username: "demo_master",
      pin_hash: hashPin("KR-MOTO-2026"),
      full_name: "Workshop Master Session (Preview Demo)",
      role: "master_mechanic",
      trade_id: 1,
      workshop_id: 1,
      preferred_language_code: "en",
      years_experience: 18,
      specialization: "Multi-trade master knowledge capture session (AI Studio preview)",
      bio: "Preview-only demo master profile.",
      is_demo: true,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      username: "demo_apprentice",
      pin_hash: hashPin("KR-APPR-2026"),
      full_name: "Suresh Jadhav (Preview Demo Apprentice)",
      role: "apprentice_mechanic",
      trade_id: 1,
      workshop_id: 1,
      preferred_language_code: "en",
      years_experience: 1,
      specialization: "Routine service and verified apprentice retrieval (Preview)",
      bio: "Preview-only demo apprentice profile.",
      is_demo: true,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 3,
      username: "reviewer_elec",
      pin_hash: hashPin("KR-ELEC-2026"),
      full_name: "Mahesh Nair (Preview Demo Electrician Reviewer)",
      role: "experienced_electrician",
      trade_id: 2,
      workshop_id: null,
      preferred_language_code: "en",
      years_experience: 16,
      specialization: "Single-phase distribution boards and RCCB troubleshooting",
      bio: "Preview-only demo electrician reviewer profile.",
      is_demo: true,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 4,
      username: "master_moto",
      pin_hash: hashPin("KR-MOTO-2026"),
      full_name: "Ramesh Kulkarni (Preview Demo Master)",
      role: "master_mechanic",
      trade_id: 1,
      workshop_id: 1,
      preferred_language_code: "te",
      years_experience: 22,
      specialization: "100cc-160cc commuter engine & clutch diagnostics",
      bio: "Preview-only demo master mechanic profile.",
      is_demo: true,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];

  // Seed 1 preview interview session matching init_db.py
  const demoSession: InterviewSession = {
    id: 1,
    worker_id: 4,
    master_name: "Ramesh Kulkarni (Preview Demo Master)",
    trade_id: 1,
    trade_slug: "motorcycle-mechanics",
    trade_name: "Motorcycle Mechanics",
    language_code: "te",
    topic: "[PREVIEW DEMO] 125cc Commuter Clutch Slip Diagnosis",
    equipment_or_vehicle: "Hero Splendor / 125cc Commuter Motorcycle",
    initial_problem: "High RPM with poor pickup on flyover slopes after recent oil top-up.",
    status: "in_progress",
    capture_mode: "text_fallback",
    is_demo: true,
    started_at: now,
    paused_at: null,
    completed_at: null,
    created_at: now,
    updated_at: now,
    suggested_prompts: trades[0].default_prompts,
    qa_entries: [
      {
        id: 1,
        session_id: 1,
        sequence_no: 1,
        question_key: "symptoms",
        question_text: "What exact symptom, sound, or bike behavior does the customer describe?",
        answer_text:
          "Engine revs rise quickly in 3rd and 4th gear uphill, but road speed barely increases and a burning oil smell comes from the right crankcase.",
        original_answer_text:
          "Engine revs rise quickly in 3rd and 4th gear uphill, but road speed barely increases and a burning oil smell comes from the right crankcase.",
        status_tag: "answered",
        is_skipped: false,
        audio_relative_path: null,
        duration_seconds: null,
        created_at: now,
      },
    ],
    transcript: null,
    adaptive_state: null,
  };
  const builtTranscript = rebuildTranscript(demoSession);
  demoSession.transcript = {
    id: 1,
    session_id: 1,
    language_code: "te",
    raw_text: builtTranscript.raw_text,
    normalized_text: builtTranscript.normalized_text,
    engine_used: "aistudio_preview_in_memory",
    word_count: builtTranscript.word_count,
    created_at: now,
    updated_at: now,
  };
  demoSession.adaptive_state = buildAdaptiveState(demoSession);

  // Seed guides:
  // 1-2: Clearly labeled [PREVIEW SAMPLE] approved guides available to Apprentice Library & Assistant out of the box.
  // 3: Clearly labeled [PREVIEW DEMO] draft guide (hidden from apprentices, editable & approvable by Master).
  const rev1: GuideRevision = {
    id: 1,
    guide_id: 1,
    revision_number: 1,
    parent_revision_number: null,
    title: "[PREVIEW SAMPLE] Commuter Motorcycle Clutch Slip Inspection",
    summary:
      "AI Studio preview in-memory sample guide (non-persistent). Demonstrates approved motorcycle diagnostic retrieval and PDF export.",
    equipment_details: "100cc-125cc Commuter Motorcycle (Cable Wet Clutch)",
    circuit_or_location: "Right crankcase clutch assembly & handlebar cable adjuster",
    problem_description: "Loss of climbing torque and engine revving higher than wheel speed under load.",
    conditions: "Warm engine under uphill or pillion load in 3rd/4th gear.",
    symptoms: ["High RPM with weak acceleration uphill", "Burning clutch oil smell from right crankcase"],
    possible_causes: [
      "Zero clutch cable free play keeping plates partially disengaged",
      "Car engine oil (non-JASO MA2) causing wet-clutch slip",
      "Glazed or worn friction plates",
    ],
    diagnostic_observations: [
      "Lever tip free play measured 0 mm instead of 10-15 mm.",
      "Customer recently topped up engine oil at a roadside stall.",
    ],
    diagnostic_history: [],
    confirmed_findings: ["Tight clutch cable adjuster and incorrect oil viscosity confirmed."],
    tools_required: ["10mm and 12mm open-end spanners", "Feeler gauge", "Oil drain pan"],
    safety_warnings: [
      "Place motorcycle on center stand on level ground",
      "Allow engine cover and exhaust silencer to cool before opening",
    ],
    steps: [
      {
        step_number: 1,
        instruction: "Check clutch lever free play (10-15 mm at lever tip) and loosen barrel adjuster.",
        check_point: "Ensure smooth cable return without binding.",
      },
      {
        step_number: 2,
        instruction: "Inspect engine oil grade/level before dismantling clutch cover.",
        check_point: "Drain and refill with JASO MA2 4T oil if contaminated.",
      },
    ],
    missing_fields: [],
    field_sources: { symptoms: "Preview seed", repair_steps: "Preview seed" },
    correction_history: [],
    trade_metadata: {},
    verification_notes: "Verify clean take-off in 2nd gear on mild incline with zero slip.",
    change_summary: "Initial AI Studio preview sample seed (ephemeral in-memory)",
    edited_by_worker_id: 4,
    reviewer_worker_id: 4,
    reviewer_name_snapshot: "Ramesh Kulkarni (Preview Demo Master)",
    reviewer_role_snapshot: "master_mechanic",
    review_checklist: {
      problem_accurate: true,
      vehicle_info_correct: true,
      observations_recorded: true,
      causes_separated: true,
      procedure_reviewed: true,
      safety_present: true,
      verification_documented: true,
    },
    approval_status_at_revision: "approved",
    is_published_snapshot: true,
    created_at: now,
  };

  const rev2: GuideRevision = {
    id: 2,
    guide_id: 2,
    revision_number: 1,
    parent_revision_number: null,
    title: "[PREVIEW SAMPLE] Single-Phase RCCB Earth Leakage Check",
    summary:
      "AI Studio preview in-memory sample guide (non-persistent). Demonstrates approved electrical safety isolation and grounded retrieval.",
    equipment_details: "Single-Phase 230V Distribution Board (30mA RCCB + MCB)",
    circuit_or_location: "Bathroom geyser sub-circuit and main distribution board",
    problem_description:
      "30mA RCCB trips intermittently whenever bathroom geyser or wet-area socket is switched on.",
    conditions: "High humidity or appliance heating cycle active.",
    symptoms: ["30mA RCCB trips immediately on appliance switch-on", "Tingling sensation near damp wall box"],
    possible_causes: [
      "Neutral-to-earth fault inside damp junction box",
      "Breakdown of heating element insulation",
    ],
    diagnostic_observations: [
      "Visual scorch marks absent on main busbar; moisture condensation found in outlet box.",
    ],
    diagnostic_history: [],
    confirmed_findings: ["Dead-circuit insulation resistance test showed < 0.5 MΩ on geyser spur."],
    tools_required: [
      "Insulated screwdriver set (1000V rated)",
      "Digital multimeter",
      "500V Insulation Resistance Tester",
    ],
    safety_warnings: [
      "CRITICAL: Switch OFF main isolator and lock out before opening DB cover; apprentices must NEVER work on energized circuits.",
      "If burning smell, sparks, electric shock, exposed conductors, or overheating are observed, de-energize main breaker immediately.",
    ],
    steps: [
      {
        step_number: 1,
        instruction: "Isolate main double-pole breaker and prove dead with a calibrated voltage tester.",
        check_point: "Zero voltage verified between L-N, L-E, and N-E.",
      },
      {
        step_number: 2,
        instruction: "Disconnect load-side neutral and phase on suspected sub-circuit and test insulation resistance.",
        check_point: "Healthy circuit must read > 1 MΩ at 500V DC.",
      },
    ],
    missing_fields: [],
    field_sources: { observed_fault: "Preview seed", work_performed: "Preview seed" },
    correction_history: [],
    trade_metadata: {},
    verification_notes: "Qualified senior electrician re-energizes and verifies RCCB test-button trip.",
    change_summary: "Initial AI Studio preview electrical sample seed (ephemeral in-memory)",
    edited_by_worker_id: 3,
    reviewer_worker_id: 3,
    reviewer_name_snapshot: "Mahesh Nair (Preview Demo Electrician Reviewer)",
    reviewer_role_snapshot: "experienced_electrician",
    review_checklist: {
      equipment_circuit_reviewed: true,
      observations_accurate: true,
      causes_separated: true,
      no_live_circuit_instructions: true,
      safety_warnings_correct: true,
      qualified_electrician_review: true,
      verification_documented: true,
    },
    approval_status_at_revision: "approved",
    is_published_snapshot: true,
    created_at: now,
  };

  const rev3: GuideRevision = {
    id: 3,
    guide_id: 3,
    revision_number: 1,
    parent_revision_number: null,
    title: "[PREVIEW DEMO] Carburetor Idle Surge Tuning (Draft)",
    summary:
      "AI Studio preview draft sample (non-persistent). Remains hidden from apprentices until reviewed and approved.",
    equipment_details: "BS4 Carburetor Commuter Motorcycle",
    circuit_or_location: "Intake manifold & pilot air screw",
    problem_description: "Unsteady idle RPM and stalling at traffic stops.",
    conditions: "Hot engine after 15 minutes of city riding.",
    symptoms: ["Engine stalls at traffic signal", "Idle RPM fluctuates"],
    possible_causes: ["Air screw misadjusted", "Cracked intake manifold boot"],
    diagnostic_observations: ["Idle drops sharply when turning handlebar left."],
    diagnostic_history: [],
    confirmed_findings: [],
    tools_required: ["Flathead screwdriver", "Tachometer"],
    safety_warnings: ["Work in ventilated area away from sparks", "Allow exhaust header to cool"],
    steps: [
      {
        step_number: 1,
        instruction: "Warm engine for 3 minutes before adjusting idle screw.",
        check_point: "Stable idle around 1400 RPM.",
      },
    ],
    missing_fields: ["confirmed_findings"],
    field_sources: { problem_description: "Preview seed" },
    correction_history: [],
    trade_metadata: {},
    verification_notes: "Draft demo sample; not approved for apprentices.",
    change_summary: "Initial AI Studio preview draft seed (ephemeral in-memory)",
    edited_by_worker_id: 4,
    reviewer_worker_id: null,
    reviewer_name_snapshot: "",
    reviewer_role_snapshot: "",
    review_checklist: {},
    approval_status_at_revision: "draft",
    is_published_snapshot: false,
    created_at: now,
  };

  const guides: KnowledgeGuide[] = [
    {
      id: 1,
      slug: "preview-sample-commuter-bike-clutch-slip-check",
      title: rev1.title,
      summary: rev1.summary,
      trade_id: 1,
      author_worker_id: 4,
      source_session_id: 1,
      language_code: "en",
      status: "approved",
      origin_type: "verified_capture",
      is_demo: false,
      current_revision_number: 1,
      approved_revision_number: 1,
      approved_by_worker_id: 4,
      approved_at: now,
      created_at: now,
      updated_at: now,
      trade_slug: "motorcycle-mechanics",
      trade_name: "Motorcycle Mechanics",
      author_name: "Ramesh Kulkarni (Preview Demo Master)",
      workshop_name: workshops[0].name,
      source_transcript_text: demoSession.transcript?.raw_text ?? null,
      latest_revision: rev1,
      approved_revision: rev1,
    },
    {
      id: 2,
      slug: "preview-sample-single-phase-rccb-earth-leakage",
      title: rev2.title,
      summary: rev2.summary,
      trade_id: 2,
      author_worker_id: 3,
      source_session_id: null,
      language_code: "en",
      status: "approved",
      origin_type: "verified_capture",
      is_demo: false,
      current_revision_number: 1,
      approved_revision_number: 1,
      approved_by_worker_id: 3,
      approved_at: now,
      created_at: now,
      updated_at: now,
      trade_slug: "electrical-work",
      trade_name: "Electrical Work",
      author_name: "Mahesh Nair (Preview Demo Electrician Reviewer)",
      workshop_name: "AI Studio Preview Electrical Archive",
      source_transcript_text: null,
      latest_revision: rev2,
      approved_revision: rev2,
    },
    {
      id: 3,
      slug: "preview-demo-carburetor-idle-tuning-draft",
      title: rev3.title,
      summary: rev3.summary,
      trade_id: 1,
      author_worker_id: 4,
      source_session_id: null,
      language_code: "hi",
      status: "draft",
      origin_type: "demo_sample",
      is_demo: true,
      current_revision_number: 1,
      approved_revision_number: null,
      approved_by_worker_id: null,
      approved_at: null,
      created_at: now,
      updated_at: now,
      trade_slug: "motorcycle-mechanics",
      trade_name: "Motorcycle Mechanics",
      author_name: "Ramesh Kulkarni (Preview Demo Master)",
      workshop_name: workshops[0].name,
      source_transcript_text: null,
      latest_revision: rev3,
      approved_revision: null,
    },
  ];

  const revisionsByGuide = new Map<number, GuideRevision[]>([
    [1, [rev1]],
    [2, [rev2]],
    [3, [rev3]],
  ]);

  const approvalLogsByGuide = new Map<number, GuideApprovalLog[]>([
    [
      1,
      [
        {
          id: 1,
          guide_id: 1,
          revision_number: 1,
          from_status: "pending_review",
          to_status: "approved",
          actor_worker_id: 4,
          reviewer_role_snapshot: "master_mechanic",
          checklist: rev1.review_checklist,
          notes: "Seeded AI Studio preview sample approved guide (ephemeral in-memory).",
          created_at: now,
        },
      ],
    ],
    [
      2,
      [
        {
          id: 2,
          guide_id: 2,
          revision_number: 1,
          from_status: "pending_review",
          to_status: "approved",
          actor_worker_id: 3,
          reviewer_role_snapshot: "experienced_electrician",
          checklist: rev2.review_checklist,
          notes: "Qualified electrical review completed for AI Studio preview sample.",
          created_at: now,
        },
      ],
    ],
    [3, []],
  ]);

  return {
    round2DemoAccess: process.env.KR_AISTUDIO_PREVIEW_DISABLE_DEMO !== "true",
    revokedJtis: new Set<string>(),
    trades,
    languages,
    workshops,
    workers,
    sessions: [demoSession],
    guides,
    revisionsByGuide,
    approvalLogsByGuide,
    apprenticeQueries: [],
    pdfs: [],
    nextIds: {
      trade: 6,
      workshop: 2,
      worker: 5,
      session: 2,
      qa: 2,
      transcript: 2,
      guide: 4,
      revision: 4,
      approvalLog: 3,
      apprenticeQuery: 1,
      pdf: 1,
    },
  };
}
