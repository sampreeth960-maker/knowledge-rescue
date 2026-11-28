import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { apiClient, InterviewSession } from "../api/client";
import { AppProvider } from "../context/AppContext";

const baseSession: InterviewSession = {
  id: 42,
  worker_id: 1,
  trade_id: 2,
  language_code: "en",
  topic: "Socket sparks in kitchen",
  equipment_or_vehicle: "16A Wall Socket",
  initial_problem: "Socket sparks when a plug is inserted.",
  status: "in_progress",
  capture_mode: "text_fallback",
  is_demo: false,
  started_at: "2026-11-28T00:00:00Z",
  paused_at: null,
  completed_at: null,
  created_at: "2026-11-28T00:00:00Z",
  updated_at: "2026-11-28T00:00:00Z",
  suggested_prompts: [],
  qa_entries: [
    {
      id: 1,
      session_id: 42,
      sequence_no: 1,
      question_key: "operating_conditions_load",
      question_text: "Under what load does this occur?",
      answer_text: "Whenever a 2kW kettle is plugged in.",
      original_answer_text: "Whenever a kettle is plugged in.",
      status_tag: "answered",
      is_skipped: false,
      audio_relative_path: null,
      duration_seconds: null,
      created_at: "2026-11-28T00:00:00Z",
    },
  ],
  transcript: null,
  adaptive_state: {
    trade_slug: "electrical-work",
    engine: "deterministic_rule_based_v1",
    known_facts: {
      electrical_system: "16A Wall Socket",
      circuit_location: "kitchen",
      symptoms: ["sparks"],
    },
    missing_facts: ["safety_precautions", "tools_and_equipment"],
    unclear_facts: [{ field: "previous_observations", reason: "Need clearer visual note" }],
    conflicting_facts: [
      {
        field: "circuit_location",
        previous_value: "one room",
        new_value: "entire house",
        summary: "Conflicting outage scope (one room vs entire house).",
      },
    ],
    questions_asked: ["operating_conditions_load"],
    questions_awaiting: [],
    unknown_fields: ["suspected_causes"],
    skipped_fields: [],
    confidence_scores: { electrical_system: 0.95, symptoms: 0.9 },
    original_statements: [],
    correction_history: [],
    unclassified_statements: [],
    next_question: {
      question_key: "resolve_conflict_circuit_location",
      label: "Clarify Conflict (Circuit Location)",
      question_text: "Earlier you noted one room and later entire house. Which is accurate?",
      reason: "conflict_resolution",
    },
    interview_sufficient: false,
    completion_percent: 60,
    safety_alert: {
      level: "critical",
      hazards_detected: ["sparks"],
      warning_message:
        "CRITICAL ELECTRICAL HAZARD DETECTED: Keep people away and call qualified electrical assistance.",
      energized_work_prohibited: true,
    },
  },
};

function renderInterview() {
  return render(
    <AppProvider>
      <MemoryRouter initialEntries={["/master/interview?sessionId=42"]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>
  );
}

describe("Phase 4 Adaptive Interview UI", () => {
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
        trades: 1,
        languages: 1,
        workshops: 0,
        workers: 0,
        interview_sessions: 1,
        guides_total: 0,
        guides_approved: 0,
        guides_demo: 0,
        guides_verified: 0,
      },
      security_posture: {},
      checked_at: "2026-11-28T00:00:00Z",
    });
    vi.spyOn(apiClient, "getInterview").mockResolvedValue(baseSession);
  });

  it("renders adaptive question, critical safety alert, known/missing/unclear/conflicting panels, and pause/resume", async () => {
    const user = userEvent.setup();
    const pausedSession: InterviewSession = { ...baseSession, status: "paused" };
    const pauseSpy = vi.spyOn(apiClient, "pauseInterview").mockResolvedValue(pausedSession);
    const resumeSpy = vi.spyOn(apiClient, "resumeInterview").mockResolvedValue(baseSession);

    renderInterview();

    expect(
      await screen.findByText(/Earlier you noted one room and later entire house/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/60% required facts covered/i)).toBeInTheDocument();
    expect(screen.getByText(/Immediate Electrical Safety Warning/i)).toBeInTheDocument();
    expect(screen.getByText(/Conflicting Information \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Unclear \/ Ambiguous Information \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Captured Facts \(3\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Missing Information \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Marked “I don't know”:/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Pause Interview/i }));
    await waitFor(() => expect(pauseSpy).toHaveBeenCalledWith(42));
    expect(await screen.findByText(/Interview Paused:/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Resume Interview/i }));
    await waitFor(() => expect(resumeSpy).toHaveBeenCalledWith(42));
  });

  it("renders question-bank metadata badges, 12-point completeness panel, and submits Not Applicable", async () => {
    const user = userEvent.setup();
    const enrichedSession: InterviewSession = {
      ...baseSession,
      adaptive_state: {
        ...baseSession.adaptive_state!,
        next_question: {
          question_key: "mm_33",
          question_id: "mm_33",
          label: "Battery and charging systems",
          category: "Battery and charging systems",
          importance_level: "Critical",
          safety_classification: "Hazardous",
          question_intent: "Determine whether the stator/RR unit charges the battery cleanly.",
          question_text:
            "With the engine running around 3,000–4,000 RPM and headlight on, what charging voltage reaches the battery terminals?",
          reason: "adaptive_follow_up",
        },
        completeness_assessment: {
          dimensions: [
            {
              key: "problem_task_description",
              label: "Problem or task description",
              status: "provided",
              summary: "Documented",
              expert_verification_required: false,
            },
            {
              key: "safety_precautions",
              label: "Safety precautions",
              status: "requires_expert_verification",
              summary: "Needs specialist review",
              expert_verification_required: true,
            },
            {
              key: "common_mistakes",
              label: "Common mistakes to avoid",
              status: "not_provided",
              summary: "Not captured yet",
              expert_verification_required: false,
            },
          ],
          provided_count: 1,
          not_provided_count: 1,
          uncertain_count: 0,
          conflicting_count: 0,
          expert_verification_count: 1,
          critical_gaps: ["Safety precautions"],
          technical_correctness_verified: false,
          completeness_note:
            "Completeness tracks captured documentation coverage only, not technical correctness or code compliance.",
          bank_total_questions: 66,
          bank_asked_count: 1,
        },
        safety_disclaimer:
          "Safety Notice: Supports workshop documentation only and does not replace formal training.",
      },
    };

    vi.spyOn(apiClient, "getInterview").mockResolvedValue(enrichedSession);
    const appendSpy = vi.spyOn(apiClient, "appendInterviewQA").mockResolvedValue(enrichedSession);

    renderInterview();

    expect(await screen.findByText(/Category: Battery and charging systems/i)).toBeInTheDocument();
    expect(screen.getByText(/Importance: Critical/i)).toBeInTheDocument();
    expect(screen.getByText(/Safety: Hazardous/i)).toBeInTheDocument();
    expect(screen.getByText(/12-Point Documentation Coverage/i)).toBeInTheDocument();
    expect(screen.getByText(/Completeness tracks captured documentation coverage only/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Not Applicable/i }));
    await waitFor(() =>
      expect(appendSpy).toHaveBeenCalledWith(42, {
        question_key: "mm_33",
        question_text:
          "With the engine running around 3,000–4,000 RPM and headlight on, what charging voltage reaches the battery terminals?",
        answer_text: "Not applicable for this case",
        status_tag: "not_applicable",
        is_skipped: false,
      })
    );
  });
});
