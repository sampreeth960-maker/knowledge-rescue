import { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { AppProvider, AppRoleMode, useAppContext } from "../context/AppContext";
import { apiClient, KnowledgeGuide, PdfDocumentRecord } from "../api/client";

const mockGuide: KnowledgeGuide = {
  id: 31,
  slug: "splendor-chain-slack",
  title: "Splendor Rear Chain Tension Adjustment",
  summary: "Verified tension inspection and alignment.",
  trade_id: 1,
  author_worker_id: 1,
  source_session_id: 11,
  language_code: "te",
  status: "approved",
  origin_type: "verified_capture",
  is_demo: false,
  current_revision_number: 2,
  approved_revision_number: 1,
  approved_by_worker_id: 1,
  approved_at: "2026-11-28T00:00:00Z",
  created_at: "2026-11-28T00:00:00Z",
  updated_at: "2026-11-28T00:00:00Z",
  trade_slug: "motorcycle-mechanics",
  trade_name: "Motorcycle Mechanics",
  author_name: "Srinivas Rao",
  workshop_name: "Vijayawada Heritage Garage",
  source_transcript_text: "Q1: Symptom? A1: Chain slaps swingarm.",
  latest_revision: {
    id: 32,
    guide_id: 31,
    revision_number: 2,
    title: "Splendor Rear Chain Tension Adjustment",
    summary: "Updated pending summary.",
    equipment_details: "Hero Splendor 125",
    problem_description: "Chain slaps swingarm",
    conditions: "Road bumps",
    symptoms: ["Metallic chain slap"],
    possible_causes: ["Stretched chain"],
    diagnostic_observations: ["45mm slack measured"],
    confirmed_findings: ["Adjuster locknut backed off"],
    tools_required: ["17mm spanner", "10mm spanner"],
    safety_warnings: ["Support bike firmly on center stand."],
    steps: [{ step_number: 1, instruction: "Loosen axle nut and align both notches.", check_point: "25mm slack" }],
    verification_notes: "Test roll confirms quiet chain.",
    change_summary: "Added torque check",
    edited_by_worker_id: 1,
    approval_status_at_revision: "pending_review",
    is_published_snapshot: false,
    created_at: "2026-11-28T01:00:00Z",
  },
  approved_revision: {
    id: 31,
    guide_id: 31,
    revision_number: 1,
    title: "Splendor Rear Chain Tension Adjustment",
    summary: "Verified tension inspection and alignment.",
    equipment_details: "Hero Splendor 125",
    problem_description: "Chain slaps swingarm",
    conditions: "Road bumps",
    symptoms: ["Metallic chain slap"],
    possible_causes: ["Stretched chain"],
    diagnostic_observations: ["45mm slack measured"],
    confirmed_findings: ["Adjuster locknut backed off"],
    tools_required: ["17mm spanner"],
    safety_warnings: ["Support bike firmly on center stand."],
    steps: [{ step_number: 1, instruction: "Loosen axle nut.", check_point: "25mm slack" }],
    verification_notes: "Test roll passed.",
    change_summary: "Initial approved guide",
    edited_by_worker_id: 1,
    approval_status_at_revision: "approved",
    is_published_snapshot: true,
    created_at: "2026-11-28T00:00:00Z",
  },
};

const generatedDoc: PdfDocumentRecord = {
  id: 88,
  guide_id: 31,
  revision_id: 31,
  revision_number: 1,
  language_code: "te",
  document_mode: "english",
  file_name: "guide_31_rev_1_english_abcd1234.pdf",
  file_size_bytes: 24576,
  sha256_checksum: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  page_count: 2,
  generator_engine: "reportlab_uharfbuzz_local",
  approval_status_at_generation: "approved",
  document_type: "motorcycle_guide",
  generation_status: "completed",
  generated_at: "2026-11-28T01:10:00Z",
};

function RoleInitializer({ role }: { role: AppRoleMode }) {
  const { setRoleMode } = useAppContext();
  useEffect(() => {
    setRoleMode(role);
  }, [role, setRoleMode]);
  return null;
}

function renderPdfPage(roleMode: AppRoleMode = "master") {
  return render(
    <AppProvider>
      <RoleInitializer role={roleMode} />
      <MemoryRouter initialEntries={["/pdf/31"]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>
  );
}

describe("Phase 6 server-side PDF generation and preview UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    vi.spyOn(apiClient, "getTrades").mockResolvedValue([]);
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
    vi.spyOn(apiClient, "getGuide").mockResolvedValue(mockGuide);
    vi.spyOn(apiClient, "getApprenticeGuide").mockResolvedValue({
      ...mockGuide,
      latest_revision: mockGuide.approved_revision,
    });
    vi.spyOn(apiClient, "getGuideRevisions").mockResolvedValue([
      mockGuide.latest_revision!,
      mockGuide.approved_revision!,
    ]);
    vi.spyOn(apiClient, "listGuidePdfs").mockResolvedValue([]);
  });

  it("shows empty PDF list, honest translation notice, generates A4 PDF, and updates iframe and download link", async () => {
    const user = userEvent.setup();
    const generateSpy = vi.spyOn(apiClient, "generateGuidePdf").mockResolvedValue(generatedDoc);

    renderPdfPage("master");

    expect(
      await screen.findByRole("heading", { level: 1, name: /Server-Side PDF Generation & Preview/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/No server-side PDF has been generated for this guide yet/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Document Language Option/i), "english");
    expect(screen.getByRole("status")).toHaveTextContent(
      /Reviewed English translation is not available for non-English worker statements/i
    );

    await user.selectOptions(screen.getByLabelText(/Guide Revision/i), "1");
    await user.click(screen.getByRole("button", { name: /Generate A4 PDF/i }));

    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledWith(31, {
        revision_number: 1,
        document_mode: "english",
        audience: "master",
      });
    });

    const iframe = await screen.findByTitle(/Generated A4 PDF Preview/i);
    expect(iframe).toHaveAttribute("src", "/api/pdfs/88/preview?audience=master");

    const downloadLink = screen.getByRole("link", { name: /Download A4 PDF/i });
    expect(downloadLink).toHaveAttribute("href", "/api/pdfs/88/download?audience=master");
    expect(screen.getByText(/0123456789abcdef/i)).toBeInTheDocument();
  });

  it("restricts apprentices to the approved revision and locks revision selector", async () => {
    vi.spyOn(apiClient, "listGuidePdfs").mockResolvedValue([generatedDoc]);
    renderPdfPage("apprentice");

    await waitFor(() => {
      const revSelect = screen.getByLabelText(/Guide Revision/i);
      expect(revSelect).toBeDisabled();
      expect(revSelect).toHaveValue("1");
    });

    const iframe = await screen.findByTitle(/Generated A4 PDF Preview/i);
    expect(iframe).toHaveAttribute("src", "/api/apprentice/pdfs/88/preview");
  });
});
