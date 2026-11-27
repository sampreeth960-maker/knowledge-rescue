import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { apiClient } from "../api/client";
import { AppProvider } from "../context/AppContext";
import {
  findVoiceForLocale,
  getLocaleForLanguage,
  mapSpeechRecognitionError,
  mergeTranscriptSegment,
  VOICE_PERSONALITIES,
} from "../utils/voiceEngine";

function renderRoute(path: string) {
  return render(
    <AppProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>
  );
}

describe("Phase 3 Voice Engine & Multilingual Integration", () => {
  const originalSpeechSynthesis = window.speechSynthesis;
  const originalUtterance = (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance;
  const originalSpeechRec = (window as unknown as Record<string, unknown>).SpeechRecognition;
  const originalWebkitSpeechRec = (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiClient, "getTrades").mockResolvedValue([
      {
        id: 1,
        slug: "motorcycle-mechanics",
        name: "Motorcycle Mechanics",
        description: "Two-wheeler diagnostics.",
        pilot_status: "active_pilot",
        is_active: true,
        default_prompts: ["What symptom does the bike show?"],
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
      },
      {
        id: 2,
        slug: "electrical-work",
        name: "Electrical Work",
        description: "Wiring and RCCB diagnostics.",
        pilot_status: "extensible_ready",
        is_active: true,
        default_prompts: ["Which electrical circuit trips?"],
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
      },
    ]);
    vi.spyOn(apiClient, "getLanguages").mockResolvedValue([]);
    vi.spyOn(apiClient, "getWorkshops").mockResolvedValue([]);
    vi.spyOn(apiClient, "getWorkers").mockResolvedValue([
      {
        id: 1,
        full_name: "Ramesh Kulkarni",
        role: "master_mechanic",
        trade_id: 1,
        workshop_id: 1,
        preferred_language_code: "te",
        years_experience: 20,
        specialization: "Clutch",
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
      optional_providers: [],
      counts: {
        trades: 2,
        languages: 6,
        workshops: 1,
        workers: 1,
        interview_sessions: 1,
        guides_total: 1,
        guides_approved: 1,
        guides_demo: 1,
        guides_verified: 0,
      },
      security_posture: {},
      checked_at: "2026-11-28T00:00:00Z",
    });
    vi.spyOn(apiClient, "getApprenticeGuides").mockResolvedValue([]);
  });

  afterEach(() => {
    Object.defineProperty(window, "speechSynthesis", {
      value: originalSpeechSynthesis,
      configurable: true,
    });
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = originalUtterance;
    (window as unknown as Record<string, unknown>).SpeechRecognition = originalSpeechRec;
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = originalWebkitSpeechRec;
  });

  it("maps all six Indian languages to exact BCP-47 locales and defines personality defaults", () => {
    expect(getLocaleForLanguage("te")).toBe("te-IN");
    expect(getLocaleForLanguage("en")).toBe("en-IN");
    expect(getLocaleForLanguage("hi")).toBe("hi-IN");
    expect(getLocaleForLanguage("ta")).toBe("ta-IN");
    expect(getLocaleForLanguage("kn")).toBe("kn-IN");
    expect(getLocaleForLanguage("ml")).toBe("ml-IN");

    expect(VOICE_PERSONALITIES.master.defaultSpeed).toBe(0.95);
    expect(VOICE_PERSONALITIES.apprentice.defaultSpeed).toBe(0.85);
  });

  it("prevents duplicate or overlapping transcript segments deterministically", () => {
    expect(mergeTranscriptSegment("", "check clutch cable")).toBe("check clutch cable");
    expect(mergeTranscriptSegment("check clutch cable", "check clutch cable")).toBe(
      "check clutch cable"
    );
    expect(mergeTranscriptSegment("check clutch cable", "clutch cable free play")).toBe(
      "check clutch cable free play"
    );
    expect(mergeTranscriptSegment("check clutch", "adjust barrel")).toBe(
      "check clutch adjust barrel"
    );
  });

  it("maps speech recognition errors to actionable messages", () => {
    expect(mapSpeechRecognitionError("not-allowed")).toMatch(/permission was denied/i);
    expect(mapSpeechRecognitionError("audio-capture")).toMatch(/No active microphone/i);
    expect(mapSpeechRecognitionError("no-speech")).toMatch(/No speech was detected/i);
    expect(mapSpeechRecognitionError("network")).toMatch(/network error/i);
  });

  it("never silently switches to English when a requested non-English voice is missing", async () => {
    const englishVoice = {
      name: "Microsoft Ravi - English (India)",
      lang: "en-IN",
      voiceURI: "en-in-ravi",
      default: true,
      localService: true,
    } as SpeechSynthesisVoice;

    expect(findVoiceForLocale([englishVoice], "te-IN")).toBeNull();
    expect(findVoiceForLocale([englishVoice], "en-IN")?.name).toContain("Ravi");

    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speak: speakMock,
        cancel: cancelMock,
        pause: vi.fn(),
        resume: vi.fn(),
        getVoices: () => [englishVoice],
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      configurable: true,
    });
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class {
      text: string;
      constructor(t: string) {
        this.text = t;
      }
    };

    const user = userEvent.setup();
    renderRoute("/settings/voice");

    await user.selectOptions(await screen.findByLabelText(/Target Locale/i), "te");
    await user.click(screen.getByRole("button", { name: /Preview Master Voice/i }));

    expect(speakMock).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/rather than silently switching to English/i)
    ).toBeInTheDocument();
  });

  it("coordinates microphone start with speech playback stop, handles live & final results without duplicates, and handles permission denial", async () => {
    const cancelMock = vi.fn();
    const speakMock = vi.fn();
    const pauseMock = vi.fn();
    const resumeMock = vi.fn();

    const enVoice = {
      name: "Google English India",
      lang: "en-IN",
      voiceURI: "google-en-in",
      default: true,
      localService: false,
    } as SpeechSynthesisVoice;

    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speak: speakMock,
        cancel: cancelMock,
        pause: pauseMock,
        resume: resumeMock,
        getVoices: () => [enVoice],
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      configurable: true,
    });
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class {
      text: string;
      lang = "";
      rate = 1;
      pitch = 1;
      voice: SpeechSynthesisVoice | null = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    };

    class MockSpeechRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start = () => {
        activeRecognition = this;
        this.onstart?.();
      };
      stop = () => {
        this.onend?.();
      };
      abort = () => {};
    }
    let activeRecognition: MockSpeechRecognition | undefined;

    (window as unknown as Record<string, unknown>).SpeechRecognition = MockSpeechRecognition;

    const getUserMediaMock = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    });
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: getUserMediaMock },
      configurable: true,
    });

    vi.spyOn(apiClient, "getInterview").mockResolvedValue({
      id: 7,
      worker_id: 1,
      trade_id: 1,
      language_code: "te",
      topic: "Clutch slip check",
      equipment_or_vehicle: "125cc Bike",
      initial_problem: "Slips uphill",
      status: "in_progress",
      capture_mode: "voice_local",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: ["What symptom does the bike show?"],
      qa_entries: [],
      transcript: null,
    });

    const user = userEvent.setup();
    renderRoute("/master/interview?sessionId=7");

    await screen.findByRole("heading", { name: "What symptom does the bike show?" });
    await user.click(screen.getByRole("button", { name: /Start Microphone/i }));

    await waitFor(() => {
      expect(getUserMediaMock).toHaveBeenCalledWith({ audio: true });
      expect(cancelMock).toHaveBeenCalled();
      expect(activeRecognition?.lang).toBe("te-IN");
    });

    // Emit interim + duplicate final results
    activeRecognition?.onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: false, length: 1, 0: { transcript: "clutch slipping" } },
      ],
    });
    expect(await screen.findByText(/Live recognition:/i)).toBeInTheDocument();

    activeRecognition?.onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: true, length: 1, 0: { transcript: "clutch slipping uphill" } },
      ],
    });
    // Re-emit overlapping/duplicate resultIndex 0 & overlapping phrase at index 1
    activeRecognition?.onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: true, length: 1, 0: { transcript: "clutch slipping uphill" } },
        { isFinal: true, length: 1, 0: { transcript: "uphill in third gear" } },
      ],
    });

    const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(editor.value).toBe("clutch slipping uphill in third gear");
    });

    await user.click(screen.getByRole("button", { name: /Stop Microphone/i }));

    // Simulate denied mic permission on next attempt
    getUserMediaMock.mockRejectedValueOnce(new Error("Permission denied"));
    await user.click(screen.getByRole("button", { name: /Start Microphone/i }));
    expect(await screen.findByText(/Microphone permission denied/i)).toBeInTheDocument();
  });

  it("supports speech synthesis speak, pause, resume, stop, and replay controls", async () => {
    const enVoice = {
      name: "Google English India",
      lang: "en-IN",
      voiceURI: "google-en-in",
      default: true,
      localService: false,
    } as SpeechSynthesisVoice;

    const speakMock = vi.fn();
    const pauseMock = vi.fn();
    const resumeMock = vi.fn();
    const cancelMock = vi.fn();

    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speak: speakMock,
        pause: pauseMock,
        resume: resumeMock,
        cancel: cancelMock,
        getVoices: () => [enVoice],
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      configurable: true,
    });
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class {
      text: string;
      lang = "";
      rate = 1;
      pitch = 1;
      voice: SpeechSynthesisVoice | null = null;
      constructor(t: string) {
        this.text = t;
      }
    };

    const user = userEvent.setup();
    renderRoute("/settings/voice");

    const previewBtn = await screen.findByRole("button", { name: /Preview Master Voice/i });
    await user.click(previewBtn);
    expect(speakMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getAllByRole("button", { name: /^Pause$/i })[0]);
    expect(pauseMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getAllByRole("button", { name: /^Resume$/i })[0]);
    expect(resumeMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getAllByRole("button", { name: /^Replay$/i })[0]);
    expect(speakMock).toHaveBeenCalledTimes(2);

    await user.click(screen.getAllByRole("button", { name: /^Stop$/i })[0]);
    expect(cancelMock).toHaveBeenCalled();
  });
});
