import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { AppProvider } from "../context/AppContext";
import { apiClient, TradeProfile, WorkerProfile } from "../api/client";

const ALL_FIVE_TRADES: TradeProfile[] = [
  {
    id: 1,
    slug: "motorcycle-mechanics",
    name: "Motorcycle Mechanics",
    description: "Two-wheeler diagnostics.",
    pilot_status: "active_pilot",
    is_active: true,
    default_prompts: ["Prompt 1"],
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  },
  {
    id: 2,
    slug: "electrical-work",
    name: "Electrical Work",
    description: "Wiring and safety.",
    pilot_status: "extensible_ready",
    is_active: true,
    default_prompts: ["Prompt 1"],
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  },
  {
    id: 3,
    slug: "plumbing",
    name: "Plumbing",
    description: "Water supply and drainage.",
    pilot_status: "operational",
    is_active: true,
    default_prompts: ["Prompt 1"],
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  },
  {
    id: 4,
    slug: "carpentry",
    name: "Carpentry",
    description: "Joinery and woodworking.",
    pilot_status: "operational",
    is_active: true,
    default_prompts: ["Prompt 1"],
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  },
  {
    id: 5,
    slug: "welding",
    name: "Welding & Fabrication",
    description: "Structural metal fabrication.",
    pilot_status: "operational",
    is_active: true,
    default_prompts: ["Prompt 1"],
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  },
];

const CARPENTER_WORKER: WorkerProfile = {
  id: 11,
  full_name: "Narayana Carpenter",
  role: "master_worker",
  trade_id: 4,
  workshop_id: null,
  preferred_language_code: "en",
  years_experience: 14,
  specialization: "Teak joinery",
  bio: "",
  is_demo: false,
  is_active: true,
  created_at: "2026-11-28T00:00:00Z",
  updated_at: "2026-11-28T00:00:00Z",
};

describe("5-Trade Expansion & Worker-Derived Interview UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiClient, "getAuthSession").mockResolvedValue({
      authenticated: true,
      user: {
        worker_id: 11,
        username: "narayana_carp",
        full_name: "Narayana Carpenter",
        worker_role: "master_worker",
        auth_role: "master_mechanic",
        trade_id: 4,
        trade_slug: "carpentry",
        is_demo: false,
      },
    });
    vi.spyOn(apiClient, "getTrades").mockResolvedValue(ALL_FIVE_TRADES);
    vi.spyOn(apiClient, "getLanguages").mockResolvedValue([
      { code: "en", name: "English", native_name: "English", script: "Latin", is_active: true, created_at: "2026-11-28T00:00:00Z" },
    ]);
    vi.spyOn(apiClient, "getWorkshops").mockResolvedValue([]);
    vi.spyOn(apiClient, "getWorkers").mockResolvedValue([CARPENTER_WORKER]);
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
        trades: 5,
        languages: 7,
        workshops: 0,
        workers: 1,
        interview_sessions: 0,
        guides_total: 0,
        guides_approved: 0,
        guides_demo: 0,
        guides_verified: 0,
      },
      security_posture: { authentication: "prototype_signed_hmac_token_rbac" },
      checked_at: "2026-11-28T00:00:00Z",
    });
  });

  it("displays all five operational trades without Coming Soon placeholders on /trade", async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={["/trade"]}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );

    expect(await screen.findByRole("heading", { name: "Carpentry" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Plumbing" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welding & Fabrication" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Motorcycle Mechanics" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Electrical Work" })).toBeInTheDocument();
    expect(screen.queryByText(/Coming Soon/i)).not.toBeInTheDocument();
  });

  it("requires independent Master Name and allows selecting any of the 5 trades on New Recording without Rajesh Sharma default", async () => {
    const user = userEvent.setup();
    const createInterviewSpy = vi.spyOn(apiClient, "createInterview").mockResolvedValue({
      id: 99,
      worker_id: 11,
      master_name: "Arjun Rao",
      trade_id: 4,
      trade_slug: "carpentry",
      trade_name: "Carpentry",
      language_code: "en",
      topic: "Teak shutter hinge binding",
      equipment_or_vehicle: "35mm Teak Shutter",
      initial_problem: "Door binds tightly near latch frame.",
      status: "in_progress",
      capture_mode: "text_fallback",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: [],
      qa_entries: [],
      transcript: null,
    });
    vi.spyOn(apiClient, "getInterview").mockResolvedValue({
      id: 99,
      worker_id: 11,
      master_name: "Arjun Rao",
      trade_id: 4,
      trade_slug: "carpentry",
      trade_name: "Carpentry",
      language_code: "en",
      topic: "Teak shutter hinge binding",
      equipment_or_vehicle: "35mm Teak Shutter",
      initial_problem: "Door binds tightly near latch frame.",
      status: "in_progress",
      capture_mode: "text_fallback",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: [],
      qa_entries: [],
      transcript: null,
    });

    render(
      <AppProvider>
        <MemoryRouter initialEntries={["/master/record"]}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );

    const masterInput = await screen.findByLabelText(/Master Name/i);
    expect(masterInput).toHaveValue("");
    expect(screen.queryByText(/Rajesh Sharma/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Worker & Derived Trade Profile/i)).not.toBeInTheDocument();

    const tradeSelect = screen.getByLabelText(/Select Trade/i);
    expect(tradeSelect).toHaveValue("");
    for (const label of [
      "Motorcycle Mechanics",
      "Electrical Work",
      "Carpentry",
      "Plumbing",
      "Welding & Fabrication",
    ]) {
      expect(screen.getByRole("option", { name: label })).toBeInTheDocument();
    }

    // Master View sidebar removes standalone "Interview" item and highlights only "New Recording"
    const sidebarNav = screen.getByRole("navigation", { name: /Primary sidebar navigation/i });
    const sidebarLinks = Array.from(sidebarNav.querySelectorAll("a"));
    expect(sidebarLinks.map((a) => a.textContent?.trim())).not.toContain("Interview");
    expect(sidebarLinks.map((a) => a.textContent?.trim())).toContain("New Recording");
    const activeLinksBefore = sidebarLinks.filter(
      (a) => a.getAttribute("aria-current") === "page" || a.className.includes("bg-[#0f3238]")
    );
    expect(activeLinksBefore.map((a) => a.textContent?.trim())).toEqual(["New Recording"]);

    // Switching to Electrical Work activates electrical safety notice dynamically
    await user.selectOptions(tradeSelect, "2");
    expect(screen.getByText(/Electrical Safety Notice/i)).toBeInTheDocument();

    // Switching to Carpentry loads Carpentry equipment terminology cleanly
    await user.selectOptions(tradeSelect, "4");
    expect(screen.getByText(/Material, Wood Type & Dimensions/i)).toBeInTheDocument();

    await user.type(masterInput, "Arjun Rao");
    await user.type(screen.getByLabelText(/Repair \/ Troubleshooting Topic/i), "Teak shutter hinge binding");
    await user.type(
      screen.getByPlaceholderText(/Describe what the worker observes first/i),
      "Door shutter binds tightly near top latch stile."
    );
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Start Interview/i }));

    await waitFor(() => {
      expect(createInterviewSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          master_name: "Arjun Rao",
          trade_id: 4,
        })
      );
    });

    // After navigating automatically to /master/interview, Interview view renders with locked trade and Master Name
    expect(await screen.findByText(/Teak shutter hinge binding/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Arjun Rao/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Session Trade \(Locked\):/i)).toBeInTheDocument();
    const activeLinksAfter = Array.from(
      screen.getByRole("navigation", { name: /Primary sidebar navigation/i }).querySelectorAll("a")
    ).filter(
      (a) => a.getAttribute("aria-current") === "page" || a.className.includes("bg-[#0f3238]")
    );
    expect(activeLinksAfter.map((a) => a.textContent?.trim())).toEqual(["New Recording"]);
  });
});
