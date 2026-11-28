import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { AppProvider } from "../context/AppContext";
import { apiClient, KnowledgeGuide } from "../api/client";

const mockTrades = [
  {
    id: 1,
    slug: "motorcycle-mechanics",
    name: "Motorcycle Mechanics",
    description: "Two-wheeler diagnostics and repair.",
    pilot_status: "active_pilot",
    is_active: true,
    default_prompts: ["What exact symptom appears?", "Which tools are needed?"],
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  },
  {
    id: 2,
    slug: "electrical-work",
    name: "Electrical Work",
    description: "Wiring and RCCB fault finding.",
    pilot_status: "extensible_ready",
    is_active: true,
    default_prompts: ["What circuit trips?", "What lockout steps apply?"],
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  },
  {
    id: 3,
    slug: "plumbing",
    name: "Plumbing",
    description: "Pipe fitting.",
    pilot_status: "planned",
    is_active: false,
    default_prompts: [],
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  },
];

const mockGuides: KnowledgeGuide[] = [
  {
    id: 1,
    slug: "approved-clutch-guide",
    title: "[DEMO] Commuter Motorcycle Clutch Slip Inspection",
    summary: "Approved clutch guide.",
    trade_id: 1,
    author_worker_id: 1,
    source_session_id: 1,
    language_code: "en",
    status: "approved",
    origin_type: "demo_sample",
    is_demo: true,
    current_revision_number: 1,
    approved_revision_number: 1,
    approved_by_worker_id: 1,
    approved_at: "2026-11-28T00:00:00Z",
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
    trade_slug: "motorcycle-mechanics",
    trade_name: "Motorcycle Mechanics",
    author_name: "Ramesh Kulkarni",
    workshop_name: "Pilot Garage",
    source_transcript_text: "Q1: Symptom? A1: Clutch slips uphill.",
    latest_revision: {
      id: 1,
      guide_id: 1,
      revision_number: 1,
      title: "[DEMO] Commuter Motorcycle Clutch Slip Inspection",
      summary: "Approved clutch guide.",
      equipment_details: "125cc Commuter",
      problem_description: "Clutch slips uphill",
      conditions: "Warm engine",
      symptoms: ["High RPM"],
      possible_causes: ["Zero cable free play"],
      diagnostic_observations: ["0 mm free play"],
      confirmed_findings: ["Tight cable adjuster"],
      tools_required: ["10mm spanner"],
      safety_warnings: ["Use center stand"],
      steps: [{ step_number: 1, instruction: "Check lever free play.", check_point: "10-15mm" }],
      verification_notes: "Road test verified",
      change_summary: "Initial",
      edited_by_worker_id: 1,
      approval_status_at_revision: "approved",
      is_published_snapshot: true,
      created_at: "2026-11-28T00:00:00Z",
    },
    approved_revision: null,
  },
  {
    id: 2,
    slug: "draft-carb-guide",
    title: "[DEMO] Carburetor Idle Surge Tuning (Draft)",
    summary: "Draft guide hidden from apprentices.",
    trade_id: 1,
    author_worker_id: 1,
    source_session_id: null,
    language_code: "hi",
    status: "draft",
    origin_type: "demo_sample",
    is_demo: true,
    current_revision_number: 1,
    approved_revision_number: null,
    approved_by_worker_id: null,
    approved_at: null,
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
    trade_slug: "motorcycle-mechanics",
    trade_name: "Motorcycle Mechanics",
    author_name: "Ramesh Kulkarni",
    workshop_name: "Pilot Garage",
    source_transcript_text: null,
    latest_revision: null,
    approved_revision: null,
  },
  {
    id: 3,
    slug: "pending-elec-guide",
    title: "Single-Phase RCCB Isolation Check",
    summary: "Pending electrical guide.",
    trade_id: 2,
    author_worker_id: 2,
    source_session_id: null,
    language_code: "en",
    status: "pending_review",
    origin_type: "verified_capture",
    is_demo: false,
    current_revision_number: 1,
    approved_revision_number: null,
    approved_by_worker_id: null,
    approved_at: null,
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
    trade_slug: "electrical-work",
    trade_name: "Electrical Work",
    author_name: "Mahesh Nair",
    workshop_name: null,
    source_transcript_text: null,
    latest_revision: null,
    approved_revision: null,
  },
];

function renderAt(initialRoute: string) {
  return render(
    <AppProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>
  );
}

describe("Knowledge Rescue Phase 2 UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiClient, "getTrades").mockResolvedValue(mockTrades);
    vi.spyOn(apiClient, "getLanguages").mockResolvedValue([
      { code: "te", name: "Telugu", native_name: "తెలుగు", script: "Telugu", is_active: true, created_at: "2026-11-28T00:00:00Z" },
      { code: "en", name: "English", native_name: "English", script: "Latin", is_active: true, created_at: "2026-11-28T00:00:00Z" },
      { code: "hi", name: "Hindi", native_name: "हिन्दी", script: "Devanagari", is_active: true, created_at: "2026-11-28T00:00:00Z" },
    ]);
    vi.spyOn(apiClient, "getWorkshops").mockResolvedValue([]);
    vi.spyOn(apiClient, "getWorkers").mockResolvedValue([
      {
        id: 1,
        full_name: "Ramesh Kulkarni (Demo Master)",
        role: "master_mechanic",
        trade_id: 1,
        workshop_id: 1,
        preferred_language_code: "te",
        years_experience: 22,
        specialization: "Clutch",
        bio: "",
        is_demo: true,
        is_active: true,
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
      },
      {
        id: 2,
        full_name: "Suresh Jadhav (Demo Apprentice)",
        role: "apprentice_mechanic",
        trade_id: 1,
        workshop_id: 1,
        preferred_language_code: "hi",
        years_experience: 1,
        specialization: "Service",
        bio: "",
        is_demo: true,
        is_active: true,
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
      },
    ]);
    vi.spyOn(apiClient, "getDiagnostics").mockResolvedValue({
      app_name: "Knowledge Rescue",
      version: "0.1.0-phase1",
      environment: "test",
      database_connected: true,
      sqlite_foreign_keys_enabled: true,
      storage_writable: true,
      deterministic_local_mode: true,
      optional_providers: [
        {
          provider_id: "llm_structuring",
          name: "Optional Cloud LLM Structuring",
          configured: false,
          active: false,
          status_message: "Key not set",
          execution_mode: "deterministic_local",
          local_fallback: "Deterministic local engine",
        },
      ],
      counts: {
        trades: 3,
        languages: 3,
        workshops: 1,
        workers: 2,
        interview_sessions: 1,
        guides_total: 3,
        guides_approved: 1,
        guides_demo: 2,
        guides_verified: 1,
      },
      security_posture: { authentication: "prototype_not_implemented" },
      checked_at: "2026-11-28T00:00:00Z",
    });
    vi.spyOn(apiClient, "getGuides").mockResolvedValue(mockGuides);
    vi.spyOn(apiClient, "getGuide").mockResolvedValue(mockGuides[0]);
    vi.spyOn(apiClient, "getGuideRevisions").mockResolvedValue([]);
    vi.spyOn(apiClient, "getGuideApprovalLogs").mockResolvedValue([]);
    vi.spyOn(apiClient, "listGuidePdfs").mockResolvedValue([]);
    vi.spyOn(apiClient, "getApprenticeGuides").mockResolvedValue(
      mockGuides.filter((g) => g.status === "approved")
    );
    vi.spyOn(apiClient, "getInterviews").mockResolvedValue([]);
    vi.spyOn(apiClient, "getApprenticeQueries").mockResolvedValue([]);
  });

  it("renders Landing Page hero and four-step workflow", async () => {
    renderAt("/");
    expect(
      await screen.findByRole("heading", {
        name: /Preserving Experience\. Empowering the Next Generation\./i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/How the Four-Step Workflow Works/i)).toBeInTheDocument();
  });

  it("registers all 17 application routes cleanly", async () => {
    const routes: Array<[string, RegExp]> = [
      ["/", /Preserving Experience/i],
      ["/role", /Master Workbench/i],
      ["/login", /Welcome to Knowledge Rescue/i],
      ["/trade", /Trade Profile Selection/i],
      ["/language", /Language Selection & Capability Transparency/i],
      ["/master", /Master Workbench/i],
      ["/master/record", /New Knowledge Recording/i],
      ["/master/interview", /Structured Interview/i],
      ["/master/transcript", /Transcript Review/i],
      ["/master/guide/1", /Commuter Motorcycle Clutch Slip Inspection/i],
      ["/master/guide/1/edit", /Edit:/i],
      ["/master/guide/1/approve", /Approval Review:/i],
      ["/pdf/1", /Server-Side PDF Generation & Preview/i],
      ["/library", /Knowledge Library/i],
      ["/apprentice", /Apprentice Learning Home/i],
      ["/apprentice/assistant", /Apprentice Question Assistant/i],
      ["/settings/voice", /Voice & Playback Settings/i],
      ["/settings/application", /Application Settings & Diagnostics/i],
    ];

    for (const [path, headingPattern] of routes) {
      const { unmount } = renderAt(path);
      expect(
        await screen.findByRole("heading", { level: 1, name: headingPattern })
      ).toBeInTheDocument();
      unmount();
    }
  });

  it("displays honest Primary and Partial language support indicators", async () => {
    renderAt("/language");
    expect(await screen.findByRole("heading", { name: "Telugu" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Malayalam" })).toBeInTheDocument();
    expect(screen.getAllByText(/Primary Support/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Partial Support/i).length).toBeGreaterThan(0);
  });

  it("supports trade selection and disables coming-soon trades", async () => {
    const user = userEvent.setup();
    renderAt("/trade");

    expect(await screen.findByRole("heading", { name: "Motorcycle Mechanics" })).toBeInTheDocument();
    const disabledBtn = screen.getByRole("button", { name: /Coming Soon/i });
    expect(disabledBtn).toBeDisabled();

    const elecButton = screen.getByRole("button", { name: /Select Electrical Work/i });
    await user.click(elecButton);

    expect(
      await screen.findByText(/Electrical System \/ Circuit or Equipment/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Qualified electrical review required/i)).toBeInTheDocument();
  });

  it("enforces approved-only visibility in Knowledge Library when Apprentice View is active", async () => {
    const user = userEvent.setup();
    renderAt("/library");

    expect(await screen.findByText(/Carburetor Idle Surge Tuning \(Draft\)/i)).toBeInTheDocument();

    const apprenticeBtn = screen.getByRole("button", { name: /Apprentice View/i });
    await user.click(apprenticeBtn);

    await waitFor(() => {
      expect(
        screen.queryByText(/Carburetor Idle Surge Tuning \(Draft\)/i)
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByText(/Commuter Motorcycle Clutch Slip Inspection/i)
    ).toBeInTheDocument();
  });

  it("validates New Recording form before creating an interview session", async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(apiClient, "createInterview");
    renderAt("/master/record");

    const masterNameInput = await screen.findByLabelText(/Master Name/i);
    expect(masterNameInput).toHaveValue("");
    const tradeSelect = screen.getByLabelText(/Select Trade/i);
    expect(tradeSelect).toHaveValue("");

    await user.click(screen.getByRole("button", { name: /Start Interview/i }));
    expect(
      await screen.findByText(/Please enter the Master Name/i)
    ).toBeInTheDocument();

    await user.type(masterNameInput, "Suresh Master");
    await user.click(screen.getByRole("button", { name: /Start Interview/i }));
    expect(
      await screen.findByText(/Please select a trade before starting/i)
    ).toBeInTheDocument();

    await user.selectOptions(tradeSelect, "1");
    await user.type(screen.getByLabelText(/Repair \/ Troubleshooting Topic/i), "Brake noise");
    await user.type(
      screen.getByPlaceholderText(/Describe what the worker observes first/i),
      "Rear drum squeaks when braking."
    );
    await user.click(screen.getByRole("button", { name: /Start Interview/i }));

    expect(
      await screen.findByText(/Please confirm the initial problem transcript statement/i)
    ).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("requires qualified electrical review checkbox on Electrician guide approval", async () => {
    vi.spyOn(apiClient, "getGuide").mockResolvedValue(mockGuides[2]);
    vi.spyOn(apiClient, "getGuideApprovalLogs").mockResolvedValue([]);

    renderAt("/master/guide/3/approve");
    expect(await screen.findByText(/Qualified electrician review is completed/i)).toBeInTheDocument();
    const approveBtn = screen.getByRole("button", { name: /Approve Knowledge Guide/i });
    expect(approveBtn).toBeDisabled();
  });

  it("shows explicit trade-aware refusal when Apprentice Assistant finds no approved guide", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "submitApprenticeQuery").mockResolvedValue({
      id: 10,
      apprentice_worker_id: 1,
      trade_id: 1,
      language_code: "en",
      query_text: "unknown gearbox torque",
      matched_guide_id: null,
      response_summary:
        "No approved Motorcycle Mechanics knowledge guide matches this question yet. Refusal: do not guess repair tolerances.",
      created_at: "2026-11-28T00:00:00Z",
    });

    renderAt("/apprentice/assistant");
    await user.type(
      await screen.findByPlaceholderText(/clutch slip/i),
      "unknown gearbox torque"
    );
    await user.click(screen.getByRole("button", { name: /Ask Grounded Question/i }));

    expect(await screen.findByText(/Explicit Refusal/i)).toBeInTheDocument();
    expect(screen.getByText(/do not guess repair tolerances/i)).toBeInTheDocument();
  });

  it("toggles mobile navigation drawer cleanly", async () => {
    const user = userEvent.setup();
    renderAt("/");
    const openBtn = await screen.findByRole("button", { name: /Open navigation menu/i });
    await user.click(openBtn);
    expect(screen.getByRole("dialog", { name: /Mobile navigation/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Close navigation menu/i }));
    expect(screen.queryByRole("dialog", { name: /Mobile navigation/i })).not.toBeInTheDocument();
  });
});
