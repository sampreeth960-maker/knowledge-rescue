import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { apiClient, KnowledgeGuide } from "../api/client";
import { AppProvider } from "../context/AppContext";

const elecGuide: KnowledgeGuide = {
  id: 21,
  slug: "elec-socket-sparks",
  title: "Kitchen 16A Socket Sparks Inspection",
  summary: "Verified dead-circuit socket inspection.",
  trade_id: 2,
  author_worker_id: 1,
  source_session_id: 5,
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
  author_name: "Subhash Iyer",
  workshop_name: "Hyderabad Electrical Guild",
  source_transcript_text: "Q1: What happened? A1: Socket sparked when kettle plugged in.",
  latest_revision: {
    id: 21,
    guide_id: 21,
    revision_number: 1,
    parent_revision_number: null,
    title: "Kitchen 16A Socket Sparks Inspection",
    summary: "Verified dead-circuit socket inspection.",
    equipment_details: "16A Wall Socket",
    circuit_or_location: "kitchen",
    problem_description: "Sparks when kettle plug inserted.",
    conditions: "2kW heating load",
    symptoms: ["Sparks at socket"],
    possible_causes: ["Loose phase terminal screw"],
    diagnostic_observations: ["Scorched faceplate observed from distance"],
    diagnostic_history: ["16A MCB tripped twice"],
    confirmed_findings: [],
    tools_required: ["Insulated screwdriver", "Voltage tester"],
    safety_warnings: ["Isolate main MCB before touching faceplate."],
    steps: [{ step_number: 1, instruction: "Prove dead with tester.", check_point: "Q2" }],
    missing_fields: ["verification"],
    field_sources: { equipment_details: "Initial statement", diagnostic_history: "Q1" },
    correction_history: [],
    verification_notes: "",
    change_summary: "Initial draft capture",
    edited_by_worker_id: 1,
    reviewer_worker_id: null,
    reviewer_name_snapshot: "",
    reviewer_role_snapshot: "",
    review_checklist: {},
    approval_status_at_revision: "pending_review",
    is_published_snapshot: false,
    created_at: "2026-11-28T00:00:00Z",
  },
  approved_revision: null,
};

function renderAt(path: string) {
  return render(
    <AppProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>
  );
}

describe("Phase 5 Guide Generation, Provenance, Checklists, and Approval UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiClient, "getTrades").mockResolvedValue([
      {
        id: 2,
        slug: "electrical-work",
        name: "Electrical Work",
        description: "Electrical",
        pilot_status: "extensible_ready",
        is_active: true,
        default_prompts: [],
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
      },
    ]);
    vi.spyOn(apiClient, "getAuthSession").mockResolvedValue({
      authenticated: true,
      user: {
        worker_id: 1,
        username: "subhash_elec",
        full_name: "Subhash Iyer",
        worker_role: "experienced_electrician",
        auth_role: "electrician_reviewer",
        trade_id: 2,
        trade_slug: "electrical-work",
        is_demo: false,
      },
    });
    vi.spyOn(apiClient, "getLanguages").mockResolvedValue([]);
    vi.spyOn(apiClient, "getWorkshops").mockResolvedValue([]);
    vi.spyOn(apiClient, "getWorkers").mockResolvedValue([
      {
        id: 1,
        full_name: "Subhash Iyer",
        role: "experienced_electrician",
        trade_id: 2,
        workshop_id: null,
        preferred_language_code: "en",
        years_experience: 18,
        specialization: "DB & wiring",
        bio: "",
        is_demo: false,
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
      optional_providers: [],
      counts: {
        trades: 1,
        languages: 1,
        workshops: 0,
        workers: 1,
        interview_sessions: 1,
        guides_total: 1,
        guides_approved: 0,
        guides_demo: 0,
        guides_verified: 1,
      },
      security_posture: {},
      checked_at: "2026-11-28T00:00:00Z",
    });
    vi.spyOn(apiClient, "getGuide").mockResolvedValue(elecGuide);
    vi.spyOn(apiClient, "getGuideApprovalLogs").mockResolvedValue([]);
  });

  it("renders Electrician 20-field structure, missing-field warning, and provenance sources on GuideDetailPage", async () => {
    renderAt("/master/guide/21");
    expect(
      await screen.findByText(/Missing Information \(1 fields need review\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText("kitchen")).toBeInTheDocument();
    expect(screen.getByText(/16A MCB tripped twice/i)).toBeInTheDocument();
    expect(screen.getByText(/Source: Initial statement/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Not provided\./i).length).toBeGreaterThan(0);
  });

  it("requires 6 mandatory electrician checklist items, allows optional item unchecked, prevents duplicate clicks, and preserves status on failed API", async () => {
    const user = userEvent.setup();
    let resolveApprove: ((value: typeof elecGuide) => void) | undefined;
    const transitionSpy = vi.spyOn(apiClient, "transitionGuideStatus").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveApprove = resolve;
        })
    );

    renderAt("/master/guide/21/approve");
    const approveBtn = await screen.findByRole("button", {
      name: /Approve Knowledge Guide/i,
    });
    expect(approveBtn).toBeDisabled();
    expect(screen.getByText(/Approval disabled:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/^Optional$/i)).toHaveLength(1);

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(7);
    // Check only the 6 mandatory items, leaving the 7th optional verification_documented unchecked
    for (let i = 0; i < 6; i++) {
      await user.click(checkboxes[i]);
    }

    expect(approveBtn).toBeEnabled();
    expect(screen.queryByText(/Approval disabled:/i)).not.toBeInTheDocument();

    // Click Approve twice rapidly -> only one request fired and loading state shown
    await user.click(approveBtn);
    expect(screen.getByRole("button", { name: /Approving Guide\.\.\./i })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Approving Guide\.\.\./i }));
    expect(transitionSpy).toHaveBeenCalledTimes(1);

    resolveApprove?.({
      ...elecGuide,
      status: "approved",
      approved_revision_number: 1,
    });

    await waitFor(() => {
      expect(transitionSpy).toHaveBeenCalledWith(
        21,
        expect.objectContaining({
          target_status: "approved",
          qualified_electrical_review: true,
          checklist_confirmed: true,
        })
      );
    });
  });

  it("displays API error on failed approval without silently returning guide to Draft, and supports explicit Return to Draft", async () => {
    const user = userEvent.setup();
    const transitionSpy = vi
      .spyOn(apiClient, "transitionGuideStatus")
      .mockRejectedValueOnce(new Error("Approval service unavailable (500)"))
      .mockResolvedValueOnce({
        ...elecGuide,
        status: "draft",
      });

    renderAt("/master/guide/21/approve");
    const checkboxes = await screen.findAllByRole("checkbox");
    for (let i = 0; i < 6; i++) {
      await user.click(checkboxes[i]);
    }

    await user.click(screen.getByRole("button", { name: /Approve Knowledge Guide/i }));
    expect(await screen.findByText(/Approval service unavailable \(500\)/i)).toBeInTheDocument();
    // Never automatically transitions to draft on failure
    expect(transitionSpy).toHaveBeenCalledTimes(1);
    expect(transitionSpy).not.toHaveBeenCalledWith(
      21,
      expect.objectContaining({ target_status: "draft" })
    );

    // Explicit Return to Draft click works
    await user.click(screen.getByRole("button", { name: /Return to Draft/i }));
    await waitFor(() => {
      expect(transitionSpy).toHaveBeenCalledWith(
        21,
        expect.objectContaining({ target_status: "draft" })
      );
    });
  });

  it("renders draft, pending_review, approved guides cleanly and shows controlled error for nonexistent guide ID", async () => {
    for (const status of ["draft", "pending_review", "approved"] as const) {
      vi.spyOn(apiClient, "getGuide").mockResolvedValueOnce({
        ...elecGuide,
        id: 1,
        status,
        approved_revision_number: status === "approved" ? 1 : null,
        latest_revision: {
          ...elecGuide.latest_revision!,
          guide_id: 1,
          approval_status_at_revision: status,
          is_published_snapshot: status === "approved",
        },
      });
      const { unmount } = renderAt("/master/guide/1");
      expect(
        await screen.findByRole("heading", { level: 1, name: /Kitchen 16A Socket Sparks Inspection/i })
      ).toBeInTheDocument();
      expect(screen.getAllByText(new RegExp(status.replace("_", " "), "i")).length).toBeGreaterThan(0);
      unmount();
    }

    vi.spyOn(apiClient, "getGuide").mockRejectedValueOnce(
      new Error("Knowledge guide 999999 was not found.")
    );
    renderAt("/master/guide/999999");
    expect(await screen.findByRole("heading", { level: 1, name: /Guide Unavailable/i })).toBeInTheDocument();
    expect(screen.getByText(/Knowledge guide 999999 was not found\./i)).toBeInTheDocument();
  });
});
