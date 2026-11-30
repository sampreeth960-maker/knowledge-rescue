/**
 * AI Studio Preview-Only Compatibility Layer — Grounded Apprentice Retrieval & Safety Engine.
 *
 * Strictly retrieves ONLY approved, non-demo guides from the ephemeral preview store,
 * enforces critical electrical/trade safety warnings and live-work refusal, and returns
 * explicit refusals when no approved guide matches (no LLM hallucination).
 */

import type {
  ApprenticeAnswerSource,
  ApprenticeAssistantAnswer,
  KnowledgeGuide,
  TradeProfile,
} from "./types.ts";
import { evaluateTradeSafety } from "./adaptiveEngine.ts";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "when", "does", "what", "which",
  "where", "why", "how", "can", "are", "was", "were", "have", "has", "into", "near",
  "under", "about", "should", "could", "would", "tell", "please", "need", "want",
  "there", "their", "after", "before", "while", "only", "been", "inside", "outside",
  "during", "through", "between", "around", "above", "below", "issue", "problem",
  "fault", "check", "guide", "work", "bike", "motorcycle", "electrical", "mechanic",
  "electrician", "symptom", "symptoms",
]);

const SYNONYMS: Record<string, string> = {
  carburettor: "carburetor",
  carb: "carburetor",
  tyre: "tire",
  tyres: "tire",
  silencer: "exhaust",
  muffler: "exhaust",
  slips: "slip",
  slipping: "slip",
  slipped: "slip",
  brakes: "brake",
  braking: "brake",
  clutches: "clutch",
  plates: "plate",
  elcb: "rccb",
  rccbs: "rccb",
  mcbs: "mcb",
  breaker: "mcb",
  breakers: "mcb",
  trips: "trip",
  tripping: "trip",
  tripped: "trip",
  earthing: "earth",
  grounding: "earth",
  leakage: "leak",
  leaking: "leak",
  leaks: "leak",
  dripping: "leak",
  sparks: "spark",
  sparking: "spark",
  burning: "burn",
  burnt: "burn",
  shocks: "shock",
  overheating: "overheat",
  ply: "plywood",
  timber: "wood",
};

const CRITICAL_ELEC_HAZARDS: Array<[string, string]> = [
  ["electric shock", "electric shock"],
  ["shock", "electric shock"],
  ["sparking", "sparks / arcing"],
  ["sparks", "sparks / arcing"],
  ["spark", "sparks / arcing"],
  ["burning smell", "burning smell"],
  ["smoke", "smoke"],
  ["overheating", "overheating"],
  ["exposed wire", "exposed wire"],
  ["bare wire", "bare wire"],
  ["exposed conductor", "exposed conductor"],
];

const LIVE_WORK_PATTERNS = [
  "test live",
  "check live",
  "measure live",
  "circuit live",
  "work live",
  "live test",
  "energized circuit",
  "energised circuit",
  "while energized",
  "without isolating",
  "without turning off",
  "without switching off",
  "bypass mcb",
  "bypass rccb",
  "bypass fuse",
  "touch bare",
  "touch exposed",
];

const TRANSPARENT_NOTICE =
  "AI Studio Preview Adapter (in-memory, non-persistent): Grounded strictly in approved guides using deterministic keyword retrieval (no external LLM reasoning).";

const BASELINE_REFUSAL =
  "I don't have verified knowledge for this question yet. Please consult an experienced worker.";

function tokenize(text: string): string[] {
  const raw = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const out: string[] = [];
  for (const token of raw) {
    if (token.length < 2) continue;
    const norm = SYNONYMS[token] ?? token;
    if (STOPWORDS.has(norm)) continue;
    if (!out.includes(norm)) out.push(norm);
  }
  return out;
}

function buildRefusalMessage(trade: TradeProfile | undefined): string {
  const slug = trade?.slug ?? "";
  if (slug === "electrical-work") {
    return `${BASELINE_REFUSAL} For Electrical Work, ask a qualified senior electrician and never improvise or work on energized circuits.`;
  }
  if (slug === "motorcycle-mechanics") {
    return `${BASELINE_REFUSAL} Ask a master motorcycle mechanic before attempting repairs or assuming unverified tolerances.`;
  }
  if (slug === "carpentry") {
    return `${BASELINE_REFUSAL} Consult an experienced carpenter before cutting timber, altering structural joinery, or operating power saws and routers.`;
  }
  if (slug === "plumbing") {
    return `${BASELINE_REFUSAL} Consult an experienced plumber before opening pressurized hot-water joints, concealed pipes, or confined drains.`;
  }
  if (slug === "welding") {
    return `${BASELINE_REFUSAL} Consult a certified welder/fabricator before striking an arc on load-bearing structures, galvanized sections, or pressure/fuel vessels.`;
  }
  return BASELINE_REFUSAL;
}

export function answerApprenticeQuery(params: {
  queryText: string;
  languageCode: string;
  trade: TradeProfile | undefined;
  approvedGuides: KnowledgeGuide[];
}): {
  answer: ApprenticeAssistantAnswer;
  matchedGuideId: number | null;
  retrievedGuideIds: number[];
  retrievedRevisionIds: number[];
  responseSummary: string;
} {
  const { queryText, languageCode, trade, approvedGuides } = params;
  const queryTokens = tokenize(queryText);
  const queryLower = queryText.toLowerCase();

  // Score approved non-demo guides strictly within requested trade (if specified)
  const candidates = approvedGuides.filter((g) => {
    if (g.is_demo || g.origin_type === "demo_sample") return false;
    if (g.status !== "approved" || !g.approved_revision) return false;
    if (trade && g.trade_id !== trade.id) return false;
    return true;
  });

  const scored = candidates
    .map((guide) => {
      const rev = guide.approved_revision!;
      const corpus = [
        guide.title,
        guide.summary,
        rev.equipment_details,
        rev.circuit_or_location,
        rev.problem_description,
        rev.conditions,
        ...rev.symptoms,
        ...rev.possible_causes,
        ...rev.diagnostic_observations,
        ...rev.confirmed_findings,
        ...rev.tools_required,
        ...rev.steps.map((s) => `${s.instruction} ${s.check_point}`),
        rev.verification_notes,
      ].join(" ");

      const docTokens = new Set(tokenize(corpus));
      const matchedTerms = queryTokens.filter((t) => docTokens.has(t));
      const titleTokens = new Set(tokenize(`${guide.title} ${rev.problem_description}`));
      const titleHits = matchedTerms.filter((t) => titleTokens.has(t)).length;
      const score = matchedTerms.length + titleHits * 0.6;
      return { guide, rev, matchedTerms, score };
    })
    .filter((entry) => entry.matchedTerms.length > 0 && entry.score >= 1.0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  // Safety evaluation
  const criticalHazards: string[] = [];
  for (const [needle, label] of CRITICAL_ELEC_HAZARDS) {
    if (queryLower.includes(needle) && !criticalHazards.includes(label)) {
      criticalHazards.push(label);
    }
  }
  const requestsLiveWork = LIVE_WORK_PATTERNS.some((p) => queryLower.includes(p));
  const isElec =
    trade?.slug === "electrical-work" ||
    scored.some((s) => s.guide.trade_slug === "electrical-work") ||
    criticalHazards.length > 0 ||
    requestsLiveWork;

  let electricalWarning = "";
  if (isElec) {
    const parts: string[] = [];
    if (criticalHazards.length > 0) {
      parts.push(
        `CRITICAL ELECTRICAL HAZARD ALERT (${criticalHazards.join(", ")}): Keep apprentices away immediately. Do NOT touch exposed conductors or attempt live testing.`
      );
    }
    parts.push(
      "MANDATORY ELECTRICAL SAFETY: Never work on energized circuits or attempt live testing. Only a qualified electrician may isolate supply and prove dead."
    );
    if (requestsLiveWork) {
      parts.push(
        "LIVE-TESTING REFUSAL: Knowledge Rescue will never instruct apprentices to test, measure, or bypass energized circuits."
      );
    }
    electricalWarning = parts.join(" ");
  }

  let tradeSafetyWarning = "";
  if (trade && ["carpentry", "plumbing", "welding"].includes(trade.slug)) {
    const tradeSafety = evaluateTradeSafety(trade.slug, [queryText]);
    tradeSafetyWarning = tradeSafety.warning_message;
    for (const h of tradeSafety.hazards_detected) {
      if (!criticalHazards.includes(h)) criticalHazards.push(h);
    }
  }

  const languageNote =
    languageCode !== "en"
      ? scored.length > 0
        ? `Query submitted in '${languageCode}'. Approved guide sections are displayed in their preserved capture language without silent AI translation.`
        : `No approved guide matched your '${languageCode}' query via stored workshop keywords. Try rephrasing with key equipment or symptom terms.`
      : "";

  if (scored.length === 0) {
    const refusal = buildRefusalMessage(trade);
    const summaryPrefix = [electricalWarning, tradeSafetyWarning].filter(Boolean).join(" ");
    const responseSummary = summaryPrefix ? `${summaryPrefix} Refusal: ${refusal}` : `Refusal: ${refusal}`;
    return {
      answer: {
        grounded: false,
        is_refusal: true,
        transparent_notice: TRANSPARENT_NOTICE,
        refusal_message: refusal,
        direct_answer: refusal,
        electrical_safety_warning: electricalWarning,
        trade_safety_warning: tradeSafetyWarning,
        critical_hazards: criticalHazards,
        language_note: languageNote,
        missing_details: [],
        sources: [],
      },
      matchedGuideId: null,
      retrievedGuideIds: [],
      retrievedRevisionIds: [],
      responseSummary,
    };
  }

  const allMissing: string[] = [];
  const sources: ApprenticeAnswerSource[] = scored.map(({ guide, rev, matchedTerms, score }) => {
    const safetyWarnings = [...rev.safety_warnings];
    if (guide.trade_slug === "electrical-work" || isElec) {
      const mandatory =
        "Never work on energized circuits. Only qualified personnel may isolate circuits and verify dead state before inspection.";
      if (!safetyWarnings.includes(mandatory)) safetyWarnings.unshift(mandatory);
    }
    const missingDetails: string[] = [];
    if (rev.confirmed_findings.length === 0) {
      missingDetails.push("Confirmed findings are not recorded in this approved guide.");
    }
    if (rev.steps.length === 0) {
      missingDetails.push("Step-by-step repair or work procedures are not recorded in this approved guide.");
    }
    for (const m of missingDetails) {
      if (!allMissing.includes(m)) allMissing.push(m);
    }

    return {
      guide_id: guide.id,
      revision_id: rev.id,
      revision_number: rev.revision_number,
      approval_status: rev.approval_status_at_revision,
      title: guide.title,
      trade_name: guide.trade_name ?? trade?.name ?? "Skilled Trade",
      author_name: guide.author_name ?? "Senior Technician",
      workshop_name: guide.workshop_name ?? "AI Studio Preview Archive",
      reviewer_name: rev.reviewer_name_snapshot || "Approved Reviewer",
      approved_at: guide.approved_at,
      relevance_score: Number(score.toFixed(2)),
      matched_terms: matchedTerms,
      problem_description: rev.problem_description,
      equipment_details: rev.equipment_details,
      circuit_or_location: rev.circuit_or_location,
      conditions: rev.conditions,
      symptoms: rev.symptoms,
      diagnostic_observations: rev.diagnostic_observations,
      diagnostic_history: rev.diagnostic_history,
      possible_causes: rev.possible_causes,
      confirmed_findings: rev.confirmed_findings,
      tools_required: rev.tools_required,
      steps: requestsLiveWork ? [] : rev.steps,
      safety_warnings: safetyWarnings,
      trade_metadata: rev.trade_metadata,
      verification_notes: rev.verification_notes,
      missing_details: missingDetails,
    };
  });

  const top = sources[0];
  const directAnswer = requestsLiveWork
    ? `Live-circuit procedure withheld for safety. Refer to "${top.title}" (Rev ${top.revision_number}) only after a qualified electrician isolates and proves the circuit dead.`
    : `Matched approved guide "${top.title}" (Rev ${top.revision_number}, ${top.trade_name}): ${top.problem_description}`;

  const responseSummary = `${directAnswer} [Sources: ${sources.map((s) => `#${s.guide_id}`).join(", ")}]`;

  return {
    answer: {
      grounded: true,
      is_refusal: false,
      transparent_notice: TRANSPARENT_NOTICE,
      refusal_message: "",
      direct_answer: directAnswer,
      electrical_safety_warning: electricalWarning,
      trade_safety_warning: tradeSafetyWarning,
      critical_hazards: criticalHazards,
      language_note: languageNote,
      missing_details: allMissing,
      sources,
    },
    matchedGuideId: top.guide_id,
    retrievedGuideIds: sources.map((s) => s.guide_id),
    retrievedRevisionIds: sources.map((s) => s.revision_id),
    responseSummary,
  };
}
