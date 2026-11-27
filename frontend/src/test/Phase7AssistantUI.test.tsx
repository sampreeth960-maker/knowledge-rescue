import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { AppProvider } from "../context/AppContext";
import { apiClient, ApprenticeQueryRecord, KnowledgeGuide } from "../api/client";

const approvedMotoGuide: KnowledgeGuide = {
  id: 41,
  slug: "pulsar-clutch-slip",
  title: "Pulsar 150 Clutch Slip & Free Play Inspection",
  summary: "Verified clutch adjustment and plate inspection.",
  trade_id: 1,
  author_worker_id: 1,
  source_session_id: 15,
  language_code: "en",
  status: "approved",
  origin_type: "verified_capture",
  is_demo: false,
  current_revision_number: 1,
  approved_revision_number: 1,
  approved_by_worker_id: 1,
  approved_at: "2026-11-28T00:00:00Z",
  created_at: "2026-11-28T00:00:00Z",
  updated_at: "2026-11-28T00:00:00Z",
  trade_slug: "motorcycle-mechanics",
  trade_name: "Motorcycle Mechanics",
  author_name: "Srinivas Rao",
  workshop_name: "Deccan Two-Wheeler Guild",
  source_transcript_text: "Q1: Symptom? A1: Clutch slips on hills.",
  latest_revision: null,
  approved_revision: null,
};

const matchedQueryResponse: ApprenticeQueryRecord = {
  id: 101,
  apprentice_worker_id: 2,
  trade_id: 1,
  language_code: "en",
  query_text: "clutch slips uphill",
  matched_guide_id: 41,
  retrieved_guide_ids: [41],
  retrieved_revision_ids: [81],
  is_refusal: false,
  response_summary: "Grounded clutch guide response.",
  created_at: "2026-11-28T02:00:00Z",
  structured_answer: {
    grounded: true,
    is_refusal: false,
    transparent_notice:
      "Grounded strictly in verified, approved workshop knowledge guides using deterministic local retrieval (no external LLMs or general-purpose AI reasoning).",
    refusal_message: "",
    direct_answer:
      "Based on approved guide 'Pulsar 150 Clutch Slip & Free Play Inspection' (Revision 1, by Srinivas Rao at Deccan Two-Wheeler Guild): Engine revs high without pulling uphill.",
    electrical_safety_warning: "",
    critical_hazards: [],
    language_note: "",
    missing_details: ["Confirmed findings are not recorded in this approved guide."],
    sources: [
      {
        guide_id: 41,
        revision_id: 81,
        revision_number: 1,
        approval_status: "approved",
        title: "Pulsar 150 Clutch Slip & Free Play Inspection",
        trade_name: "Motorcycle Mechanics",
        author_name: "Srinivas Rao",
        workshop_name: "Deccan Two-Wheeler Guild",
        reviewer_name: "Srinivas Rao",
        approved_at: "2026-11-28T00:00:00Z",
        relevance_score: 7.5,
        matched_terms: ["clutch", "slip"],
        problem_description: "Engine revs high without pulling uphill.",
        equipment_details: "Bajaj Pulsar 150",
        circuit_or_location: "Right clutch cover",
        conditions: "Uphill load",
        symptoms: ["High RPM with poor pull"],
        diagnostic_observations: ["0 mm clutch lever free play observed"],
        diagnostic_history: [],
        possible_causes: ["Worn friction plates"],
        confirmed_findings: [],
        tools_required: ["10mm spanner"],
        steps: [
          {
            step_number: 1,
            instruction: "Set clutch cable free play to 10-15mm at lever.",
            check_point: "10-15mm",
          },
        ],
        safety_warnings: ["Allow exhaust pipe to cool before work."],
        verification_notes: "Uphill load test passed.",
        missing_details: ["Confirmed findings are not recorded in this approved guide."],
      },
    ],
  },
};

function renderAssistant(path = "/apprentice/assistant") {
  return render(
    <AppProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>
  );
}

describe("Phase 7 Apprentice Knowledge Assistant UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    vi.spyOn(apiClient, "getTrades").mockResolvedValue([
      {
        id: 1,
        slug: "motorcycle-mechanics",
        name: "Motorcycle Mechanics",
        description: "Two-wheeler diagnostics.",
        pilot_status: "active_pilot",
        is_active: true,
        default_prompts: [],
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
      },
      {
        id: 2,
        slug: "electrical-work",
        name: "Electrical Work",
        description: "Safe electrical diagnostics.",
        pilot_status: "extensible_ready",
        is_active: true,
        default_prompts: [],
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
      },
    ]);
    vi.spyOn(apiClient, "getLanguages").mockResolvedValue([]);
    vi.spyOn(apiClient, "getWorkshops").mockResolvedValue([]);
    vi.spyOn(apiClient, "getWorkers").mockResolvedValue([]);
    vi.spyOn(apiClient, "getDiagnostics").mockResolvedValue({
      app_name: "Knowledge Rescue",
      version: "0.1.0-phase1",
      environment: "test",
      database_connected: true,
      sqlite_foreign_keys_enabled: true,
      storage_writable: true,
      deterministic_local_mode: true,
      optional_providers: [],
      counts: {
        trades: 4,
        languages: 6,
        workshops: 1,
        workers: 2,
        interview_sessions: 1,
        guides_total: 1,
        guides_approved: 1,
        guides_demo: 0,
        guides_verified: 1,
      },
      security_posture: { authentication: "prototype_not_implemented" },
      checked_at: "2026-11-28T00:00:00Z",
    });
    vi.spyOn(apiClient, "getApprenticeGuides").mockResolvedValue([approvedMotoGuide]);
    vi.spyOn(apiClient, "getApprenticeQueries").mockResolvedValue([]);
  });

  it("renders transparent grounding notice, submits query, shows structured source attribution, missing details, and speech controls", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "submitApprenticeQuery").mockResolvedValue(matchedQueryResponse);

    renderAssistant();

    expect(
      await screen.findByText(/Stored Workshop Knowledge Only:/i)
    ).toBeInTheDocument();

    const input = await screen.findByPlaceholderText(/clutch slip/i);
    await user.type(input, "clutch slips uphill");
    await user.click(screen.getByRole("button", { name: /Ask Grounded Question/i }));

    expect(await screen.findByText(/Verified Approved Match/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Pulsar 150 Clutch Slip & Free Play Inspection/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Confirmed findings are not recorded in this approved guide/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Possible Causes \(Unconfirmed Hypotheses\)/i)).toBeInTheDocument();
    expect(screen.getByText(/0 mm clutch lever free play observed/i)).toBeInTheDocument();

    const openLink = screen.getByRole("link", { name: /Open Full Guide/i });
    expect(openLink).toHaveAttribute("href", "/master/guide/41");
    expect(screen.getByRole("button", { name: /Speak Response/i })).toBeInTheDocument();
  });

  it("displays critical electrical hazard alert and explicit refusal when switched to Electrical Work", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "submitApprenticeQuery").mockResolvedValue({
      id: 102,
      apprentice_worker_id: 2,
      trade_id: 2,
      language_code: "en",
      query_text: "burning smell and sparks from 16A socket",
      matched_guide_id: null,
      retrieved_guide_ids: [],
      retrieved_revision_ids: [],
      is_refusal: true,
      response_summary:
        "CRITICAL ELECTRICAL HAZARD ALERT (sparks / arcing): Do not work live. Refusal: I don't have verified knowledge for this question yet. Please consult an experienced worker.",
      created_at: "2026-11-28T02:05:00Z",
      structured_answer: {
        grounded: false,
        is_refusal: true,
        transparent_notice: "Grounded strictly in verified, approved workshop knowledge guides.",
        refusal_message:
          "I don't have verified knowledge for this question yet. Please consult an experienced worker. For Electrical Work, ask a qualified senior electrician and never improvise or work on energized circuits.",
        direct_answer:
          "I don't have verified knowledge for this question yet. Please consult an experienced worker.",
        electrical_safety_warning:
          "CRITICAL ELECTRICAL HAZARD ALERT (sparks / arcing, burning smell): Keep apprentices and all people away from the affected equipment immediately.",
        critical_hazards: ["sparks / arcing", "burning smell"],
        language_note: "",
        missing_details: [],
        sources: [],
      },
    });

    renderAssistant();

    await user.click(await screen.findByRole("button", { name: /^Electrical Work$/i }));
    expect(await screen.findByText(/Electrical Safety Notice/i)).toBeInTheDocument();

    const input = await screen.findByPlaceholderText(/clutch slip/i);
    await user.type(input, "burning smell and sparks from 16A socket");
    await user.click(screen.getByRole("button", { name: /Ask Grounded Question/i }));

    expect(
      await screen.findByText(/Immediate Electrical Hazard & Safety Instruction/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Explicit Refusal — No Approved Electrician Guide Found/i)).toBeInTheDocument();
    expect(
      screen.getByText(/I don't have verified knowledge for this question yet/i)
    ).toBeInTheDocument();
  });
});
