import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { AppProvider } from "../context/AppContext";
import { apiClient, setAuthToken } from "../api/client";

function renderApp(initialPath = "/login") {
  return render(
    <AppProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>
  );
}

describe("Phase 8 Authentication & Role Enforcement UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    setAuthToken(null);

    vi.spyOn(apiClient, "getAuthSession").mockResolvedValue({ authenticated: false, user: null });
    vi.spyOn(apiClient, "getDemoAccounts").mockResolvedValue({
      accounts: [],
      limitation_notice: "Evaluation-only demo accounts hidden in clean test.",
    });
    vi.spyOn(apiClient, "getTrades").mockResolvedValue([
      {
        id: 1,
        slug: "motorcycle-mechanics",
        name: "Motorcycle Mechanics",
        description: "Two-wheeler maintenance.",
        pilot_status: "active_pilot",
        is_active: true,
        default_prompts: [],
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
      },
    ]);
    vi.spyOn(apiClient, "getLanguages").mockResolvedValue([
      {
        code: "en",
        name: "English",
        native_name: "English",
        script: "Latin",
        is_active: true,
        created_at: "2026-11-28T00:00:00Z",
      },
    ]);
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
        workers: 3,
        interview_sessions: 1,
        guides_total: 3,
        guides_approved: 2,
        guides_demo: 3,
        guides_verified: 0,
      },
      security_posture: { authentication: "prototype_signed_hmac_token_rbac" },
      checked_at: "2026-11-28T00:00:00Z",
    });
  });

  it("submits real credentials to login endpoint, hides demo accounts, and locks Master View when signed in as Apprentice", async () => {
    const user = userEvent.setup();
    const apprenticeUser = {
      worker_id: 2,
      username: "kiran_apprentice",
      full_name: "Kiran Apprentice",
      worker_role: "apprentice_mechanic",
      auth_role: "apprentice" as const,
      trade_id: 1,
      trade_slug: "motorcycle-mechanics",
      is_demo: false,
    };

    const loginSpy = vi.spyOn(apiClient, "login").mockResolvedValue({
      access_token: "signed.token",
      token_type: "bearer",
      user: apprenticeUser,
    });
    vi.spyOn(apiClient, "getAuthSession").mockResolvedValueOnce({
      authenticated: false,
      user: null,
    }).mockResolvedValue({
      authenticated: true,
      user: apprenticeUser,
    });

    renderApp("/login");

    await screen.findByRole("heading", { level: 1, name: /Welcome to Knowledge Rescue/i });
    expect(screen.queryByText(/KR-MOTO-2026/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Demo Master/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/PBKDF2/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/HMAC/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Language selector/i)).not.toBeInTheDocument();

    // Verify Round 2 Sign In simplification: dark right-side panel removed while centered Sign In card retained
    expect(screen.queryByText(/Workspace Security Model/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Open Knowledge Library/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/View 5 Trades/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Master & Reviewer issuance/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Verified Access/i)).toBeInTheDocument();
    expect(screen.getByText(/PIN-Protected Session/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Master and Reviewer sessions enforce role permissions automatically\./i)
    ).toBeInTheDocument();

    const sidebarNav = screen.getByRole("navigation", { name: /Primary sidebar navigation/i });
    const navLabels = Array.from(sidebarNav.querySelectorAll("a")).map((a) => a.textContent?.trim());
    expect(navLabels).not.toContain("Language");
    expect(navLabels).not.toContain("Interview");

    const usernameInput = screen.getByLabelText(/^Username$/i);
    const pinInput = screen.getByLabelText(/^Account PIN$/i);
    await user.type(usernameInput, "kiran_apprentice");
    await user.type(pinInput, "9988");
    await user.click(screen.getByRole("button", { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith("kiran_apprentice", "9988");
    });

    const masterViewBtn = await screen.findByRole("button", { name: /^Master View$/i });
    expect(masterViewBtn).toBeDisabled();
    expect(screen.getAllByText(/Kiran Apprentice/i).length).toBeGreaterThan(0);
  });

  it("shows authentication error cleanly on invalid PIN login attempt", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "login").mockRejectedValue(new Error("Invalid username or PIN."));

    renderApp("/login");

    const usernameInput = await screen.findByLabelText(/^Username$/i);
    const pinInput = screen.getByLabelText(/^Account PIN$/i);
    await user.type(usernameInput, "kiran_apprentice");
    await user.type(pinInput, "BADPIN");
    await user.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(await screen.findByText(/Invalid username or PIN/i)).toBeInTheDocument();
  });

  it("hides public Apprentice Registration until Round 3, redirects registration URLs to Sign In, and supports authorized Reviewer login", async () => {
    const user = userEvent.setup();
    const firstRender = renderApp("/login");

    await screen.findByRole("heading", { level: 1, name: /Welcome to Knowledge Rescue/i });
    expect(screen.queryByText(/Open Enrollment/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /^Apprentice Registration$/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Register Apprentice Account/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Full Name \*/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Apprentice Trade/i)).not.toBeInTheDocument();
    firstRender.unmount();

    // Direct visits to registration URLs redirect cleanly to Sign In (/role)
    for (const directRegPath of ["/register", "/signup", "/apprentice/register"]) {
      const { unmount } = renderApp(directRegPath);
      expect(
        await screen.findByRole("heading", { level: 2, name: /^Sign In$/i })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /^Apprentice Registration$/i })
      ).not.toBeInTheDocument();
      unmount();
    }

    renderApp("/login");
    await screen.findByRole("heading", { level: 2, name: /^Sign In$/i });

    // Authorized Electrician Reviewer login continues to work with Master View enabled
    const reviewerUser = {
      worker_id: 7,
      username: "suresh_reviewer",
      full_name: "Suresh Electrician Reviewer",
      worker_role: "experienced_electrician",
      auth_role: "electrician_reviewer" as const,
      trade_id: 2,
      trade_slug: "electrical-work",
      is_demo: false,
    };
    const revLoginSpy = vi.spyOn(apiClient, "login").mockResolvedValue({
      access_token: "reviewer.token",
      token_type: "bearer",
      user: reviewerUser,
    });
    vi.spyOn(apiClient, "getAuthSession")
      .mockResolvedValueOnce({ authenticated: false, user: null })
      .mockResolvedValue({ authenticated: true, user: reviewerUser });

    await user.type(screen.getByLabelText(/^Username$/i), "suresh_reviewer");
    await user.type(screen.getByLabelText(/^Account PIN$/i), "5566");
    await user.click(screen.getByRole("button", { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(revLoginSpy).toHaveBeenCalledWith("suresh_reviewer", "5566");
    });
    expect(await screen.findByRole("button", { name: /^Master View$/i })).not.toBeDisabled();
    expect(screen.getByText(/Suresh Electrician Reviewer/i)).toBeInTheDocument();
  });

  it("renders clean empty states across Master, Apprentice, and Library pages when no records exist", async () => {
    vi.spyOn(apiClient, "getGuides").mockResolvedValue([]);
    vi.spyOn(apiClient, "getInterviews").mockResolvedValue([]);
    vi.spyOn(apiClient, "getApprenticeGuides").mockResolvedValue([]);
    vi.spyOn(apiClient, "getApprenticeQueries").mockResolvedValue([]);

    const masterView = renderApp("/master");
    expect(await screen.findByText(/No interviews recorded yet\./i)).toBeInTheDocument();
    expect(await screen.findByText(/No knowledge guides available yet\./i)).toBeInTheDocument();
    masterView.unmount();

    const apprView = renderApp("/apprentice");
    expect(await screen.findByText(/No knowledge guides available yet\./i)).toBeInTheDocument();
    expect(await screen.findByText(/No questions asked yet\./i)).toBeInTheDocument();
    apprView.unmount();

    renderApp("/library");
    expect(await screen.findByText(/No knowledge guides available\./i)).toBeInTheDocument();
  });

  it("displays strictly two evaluation-only Hackathon Demo Access accounts, autofills credentials without auto-submitting, and opens matching role view on Sign In", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "getGuides").mockResolvedValue([]);
    vi.spyOn(apiClient, "getInterviews").mockResolvedValue([]);
    vi.spyOn(apiClient, "getApprenticeGuides").mockResolvedValue([]);
    vi.spyOn(apiClient, "getApprenticeQueries").mockResolvedValue([]);
    vi.spyOn(apiClient, "getDemoAccounts").mockResolvedValue({
      accounts: [
        {
          username: "demo_master",
          full_name: "Rajesh Sharma (Master Mechanic)",
          worker_id: 101,
          worker_role: "master_mechanic",
          auth_role: "master_mechanic",
          trade_slug: "motorcycle-mechanics",
          demo_pin_note: "Evaluation-only account.",
          evaluation_pin: "KR-MST-112233",
          is_evaluation_only: true,
        },
        {
          username: "demo_apprentice",
          full_name: "Arun Verma (Apprentice)",
          worker_id: 102,
          worker_role: "apprentice_mechanic",
          auth_role: "apprentice",
          trade_slug: "motorcycle-mechanics",
          demo_pin_note: "Evaluation-only account.",
          evaluation_pin: "KR-APR-445566",
          is_evaluation_only: true,
        },
        {
          username: "reviewer_elec",
          full_name: "Filtered Electrician",
          worker_id: 103,
          worker_role: "experienced_electrician",
          auth_role: "electrician_reviewer",
          trade_slug: "electrical-work",
          demo_pin_note: "Must be excluded.",
          evaluation_pin: "SHOULD-NOT-SHOW",
          is_evaluation_only: true,
        },
      ],
      limitation_notice:
        "Evaluation-only hackathon demo access for Master Mechanic (demo_master) and Apprentice (demo_apprentice).",
    });

    const masterUser = {
      worker_id: 101,
      username: "demo_master",
      full_name: "Rajesh Sharma (Master Mechanic)",
      worker_role: "master_mechanic",
      auth_role: "master_mechanic" as const,
      trade_id: 1,
      trade_slug: "motorcycle-mechanics",
      is_demo: true,
    };
    const loginSpy = vi.spyOn(apiClient, "login").mockResolvedValue({
      access_token: "demo.master.token",
      token_type: "bearer",
      user: masterUser,
    });
    vi.spyOn(apiClient, "getAuthSession")
      .mockResolvedValueOnce({ authenticated: false, user: null })
      .mockResolvedValueOnce({ authenticated: true, user: masterUser });

    const { unmount } = renderApp("/login");

    expect(
      await screen.findByRole("heading", { name: /Hackathon Demo Access/i })
    ).toBeInTheDocument();
    expect(screen.getByText("demo_master")).toBeInTheDocument();
    expect(screen.getByText("demo_apprentice")).toBeInTheDocument();
    expect(screen.queryByText("reviewer_elec")).not.toBeInTheDocument();
    expect(screen.queryByText("SHOULD-NOT-SHOW")).not.toBeInTheDocument();
    expect(screen.getAllByText(/Evaluation Only/i).length).toBeGreaterThan(0);

    // Clicking "Use Demo Account" fills Username & PIN WITHOUT logging in automatically
    await user.click(
      screen.getByRole("button", { name: /Use Demo Account for Master Mechanic \(demo_master\)/i })
    );
    expect(screen.getByLabelText(/^Username$/i)).toHaveValue("demo_master");
    expect(screen.getByLabelText(/^Account PIN$/i)).toHaveValue("KR-MST-112233");
    expect(loginSpy).not.toHaveBeenCalled();

    // User clicks normal Sign In button -> logs in and opens Master Workbench
    await user.click(screen.getByRole("button", { name: /^Sign In$/i }));
    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith("demo_master", "KR-MST-112233");
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: /Master Workbench/i })
    ).toBeInTheDocument();
    unmount();

    // Verify Apprentice demo autofill + Sign In opens Apprentice View with Master View disabled
    const apprUser = {
      worker_id: 102,
      username: "demo_apprentice",
      full_name: "Arun Verma (Apprentice)",
      worker_role: "apprentice_mechanic",
      auth_role: "apprentice" as const,
      trade_id: 1,
      trade_slug: "motorcycle-mechanics",
      is_demo: true,
    };
    const apprLoginSpy = vi.spyOn(apiClient, "login").mockResolvedValue({
      access_token: "demo.appr.token",
      token_type: "bearer",
      user: apprUser,
    });
    vi.spyOn(apiClient, "getAuthSession")
      .mockResolvedValueOnce({ authenticated: false, user: null })
      .mockResolvedValue({ authenticated: true, user: apprUser });

    renderApp("/login");
    await user.click(
      await screen.findByRole("button", {
        name: /Use Demo Account for Apprentice \(demo_apprentice\)/i,
      })
    );
    expect(screen.getByLabelText(/^Username$/i)).toHaveValue("demo_apprentice");
    expect(screen.getByLabelText(/^Account PIN$/i)).toHaveValue("KR-APR-445566");
    expect(apprLoginSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /^Sign In$/i }));
    await waitFor(() => {
      expect(apprLoginSpy).toHaveBeenCalledWith("demo_apprentice", "KR-APR-445566");
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: /Apprentice Learning Home/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Master View$/i })).toBeDisabled();
  });

  it("removes Role Selection page and uses upper navigation Master View and Apprentice View switchers when ROUND2_DEMO_ACCESS is enabled, and restores Sign In on /login when disabled", async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, "getGuides").mockResolvedValue([]);
    vi.spyOn(apiClient, "getInterviews").mockResolvedValue([]);
    vi.spyOn(apiClient, "getApprenticeGuides").mockResolvedValue([]);
    vi.spyOn(apiClient, "getApprenticeQueries").mockResolvedValue([]);

    const masterDemoUser = {
      worker_id: 1,
      username: "demo_master",
      full_name: "Workshop Master Session",
      worker_role: "master_mechanic",
      auth_role: "master_mechanic" as const,
      trade_id: 1,
      trade_slug: "motorcycle-mechanics",
      is_demo: true,
      demo_restricted: true,
    };
    const apprenticeDemoUser = {
      worker_id: 2,
      username: "demo_apprentice",
      full_name: "Arun Verma (Apprentice)",
      worker_role: "apprentice_mechanic",
      auth_role: "apprentice" as const,
      trade_id: 1,
      trade_slug: "motorcycle-mechanics",
      is_demo: true,
      demo_restricted: true,
    };

    vi.spyOn(apiClient, "getAuthSession").mockResolvedValue({
      authenticated: true,
      user: masterDemoUser,
      round2_demo_access: true,
    });

    const enterDemoSpy = vi.spyOn(apiClient, "enterRound2DemoRole").mockImplementation(
      async (role) => ({
        access_token: role === "apprentice" ? "r2.appr.token" : "r2.master.token",
        token_type: "bearer",
        user: role === "apprentice" ? apprenticeDemoUser : masterDemoUser,
      })
    );

    // Direct visits to /role, /login, /signin, /register redirect cleanly to /master (no Role Selection page)
    for (const entryPath of ["/role", "/login", "/signin", "/register"]) {
      const { unmount } = renderApp(entryPath);
      expect(
        await screen.findByRole("heading", { level: 1, name: /Master Workbench/i })
      ).toBeInTheDocument();
      expect(screen.queryByText(/Select Workspace View/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Choose Experience/i)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Open Master View/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Open Apprentice View/i })).not.toBeInTheDocument();
      unmount();
    }

    const firstMount = renderApp("/master");
    expect(
      await screen.findByRole("heading", { level: 1, name: /Master Workbench/i })
    ).toBeInTheDocument();

    // Sidebar no longer displays Role Selection and no links point to /role
    const sidebarNav = screen.getByRole("navigation", { name: /Primary sidebar navigation/i });
    const navLabels = Array.from(sidebarNav.querySelectorAll("a")).map((a) =>
      a.textContent?.trim()
    );
    expect(navLabels).not.toContain("Role Selection");
    expect(document.querySelector('a[href="/role"]')).toBeNull();

    // Switch to Apprentice View via upper navigation -> opens Apprentice Learning Home
    vi.spyOn(apiClient, "getAuthSession").mockResolvedValue({
      authenticated: true,
      user: apprenticeDemoUser,
      round2_demo_access: true,
    });
    await user.click(screen.getByRole("button", { name: /^Apprentice View$/i }));
    await waitFor(() => {
      expect(enterDemoSpy).toHaveBeenCalledWith("apprentice");
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: /Apprentice Learning Home/i })
    ).toBeInTheDocument();

    // Switch back to Master View via upper navigation -> opens Master Workbench
    const masterNavBtn = screen.getByRole("button", { name: /^Master View$/i });
    expect(masterNavBtn).not.toBeDisabled();
    vi.spyOn(apiClient, "getAuthSession").mockResolvedValue({
      authenticated: true,
      user: masterDemoUser,
      round2_demo_access: true,
    });
    await user.click(masterNavBtn);
    await waitFor(() => {
      expect(enterDemoSpy).toHaveBeenCalledWith("master");
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: /Master Workbench/i })
    ).toBeInTheDocument();
    firstMount.unmount();

    // Restoring ROUND2_DEMO_ACCESS=false brings back normal Sign In UI on /login
    vi.spyOn(apiClient, "getAuthSession").mockResolvedValue({
      authenticated: false,
      user: null,
      round2_demo_access: false,
    });
    renderApp("/login");
    expect(await screen.findByRole("heading", { level: 2, name: /^Sign In$/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Username$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Account PIN$/i)).toBeInTheDocument();
  });
});
