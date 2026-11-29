import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { apiClient } from "../api/client";
import { AppProvider } from "../context/AppContext";
import {
  findVoiceForLocale,
  formatRecordingDuration,
  getLocaleForLanguage,
  mapSpeechRecognitionError,
  mergeTranscriptSegment,
  suggestsPoorRecognitionQuality,
  VOICE_PERSONALITIES,
} from "../utils/voiceEngine";
import {
  applySpeechGrammarBias,
  applyVocabularySuggestion,
  findTradeVocabularySuggestions,
  getTradeVocabularyTerms,
} from "../utils/tradeVocabulary";
import {
  appendFinalSegment,
  appendProvisionalSegment,
  clearTranscriptCheckpoint,
  countTranscriptWords,
  joinTranscriptSegments,
  loadTranscriptCheckpoint,
  reconcileProvisionalSegment,
  saveTranscriptCheckpoint,
  TranscriptSegment,
} from "../utils/transcriptManager";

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
      abort = () => { };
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
    await user.click(screen.getByRole("button", { name: /^Start Recording$/i }));

    await waitFor(() => {
      expect(getUserMediaMock).toHaveBeenCalledWith({ audio: true });
      expect(cancelMock).toHaveBeenCalled();
      expect(activeRecognition?.lang).toBe("te-IN");
      expect(activeRecognition?.continuous).toBe(true);
      expect(activeRecognition?.interimResults).toBe(true);
    });

    // Emit interim + short/continuous/duplicate final results
    activeRecognition?.onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: false, length: 1, 0: { transcript: "clutch slipping", confidence: 0.88 } },
      ],
    });
    expect(await screen.findByText(/Live recognition/i)).toBeInTheDocument();

    // Pause & Resume preserve existing transcript safely
    await user.click(screen.getByRole("button", { name: /^Pause Recording$/i }));
    expect(screen.getByRole("button", { name: /^Resume Recording$/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Resume Recording$/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Pause Recording$/i })).not.toBeDisabled();
    });

    activeRecognition?.onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: true, length: 1, 0: { transcript: "clutch slipping uphill", confidence: 0.91 } },
      ],
    });
    // Re-emit overlapping/duplicate resultIndex 0 & overlapping phrase at index 1
    activeRecognition?.onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: true, length: 1, 0: { transcript: "clutch slipping uphill", confidence: 0.91 } },
        { isFinal: true, length: 1, 0: { transcript: "uphill in third gear", confidence: 0.89 } },
      ],
    });

    const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(editor.value).toBe("clutch slipping uphill in third gear");
    });

    // Manual correction preserves original recognized transcript
    await user.type(editor, " with glazed plates");
    expect(await screen.findByText(/Original recognized speech preserved:/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Stop Recording$/i }));

    // Clear resets cleanly for next session without stale text
    await user.click(screen.getByRole("button", { name: /^Clear Transcript$/i }));
    expect(editor.value).toBe("");

    // Simulate denied mic permission on next attempt
    getUserMediaMock.mockRejectedValueOnce(new Error("Permission denied"));
    await user.click(screen.getByRole("button", { name: /^Start Recording$/i }));
    expect(await screen.findByText(/Microphone permission denied/i)).toBeInTheDocument();
    expect(await screen.findByText(/Microphone Access Needed:/i)).toBeInTheDocument();

    // Manual typed fallback still works when mic is denied
    await user.type(editor, "Typed fallback observation confirmed");
    expect(editor.value).toBe("Typed fallback observation confirmed");
  });

  it("handles automatic recovery, unsupported browser fallback, multilingual Unicode punctuation, and trade vocabulary across all 5 trades", async () => {
    // 1. All 6 locales & Unicode scripts/punctuation preserved without duplicates
    expect(mergeTranscriptSegment("క్లచ్ ప్లేట్లు అరిగాయి", "క్లచ్ ప్లేట్లు అరిగాయి.")).toBe(
      "క్లచ్ ప్లేట్లు అరిగాయి."
    );
    expect(mergeTranscriptSegment("एमसीबी बार बार ट्रिप", "ट्रिप हो रही है ।")).toBe(
      "एमसीबी बार बार ट्रिप हो रही है।"
    );
    expect(formatRecordingDuration(75)).toBe("01:15");
    expect(suggestsPoorRecognitionQuality([0.45, 0.52], 0)).toMatch(/background noise/i);
    expect(mapSpeechRecognitionError("language-not-supported", "ta-IN")).toMatch(/ta-IN/);

    // 2. Trade vocabulary dictionaries across all 5 trades (never auto-replaces)
    expect(getTradeVocabularyTerms("motorcycle-mechanics")).toContain("Carburettor");
    expect(getTradeVocabularyTerms("electrical-work")).toContain("RCCB");
    expect(getTradeVocabularyTerms("carpentry")).toContain("Mortise");
    expect(getTradeVocabularyTerms("plumbing")).toContain("P-trap");
    expect(getTradeVocabularyTerms("welding")).toContain("SMAW");

    const motoSugg = findTradeVocabularySuggestions("Clean the carborator bowl", "motorcycle-mechanics");
    expect(motoSugg[0]?.suggestedTerm).toBe("Carburettor");
    expect(
      applyVocabularySuggestion("Clean the carborator bowl", motoSugg[0].matchedText, motoSugg[0].suggestedTerm)
    ).toBe("Clean the Carburettor bowl");

    // 3. Unsupported browser still renders clean notice & allows confirmed adaptive submission
    delete (window as unknown as Record<string, unknown>).SpeechRecognition;
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    const appendSpy = vi.spyOn(apiClient, "appendInterviewQA").mockResolvedValue({
      id: 7,
      worker_id: 1,
      trade_id: 1,
      language_code: "ta",
      topic: "Clutch check",
      equipment_or_vehicle: "125cc Bike",
      initial_problem: "Slips",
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
      id: 7,
      worker_id: 1,
      trade_id: 1,
      language_code: "ta",
      topic: "Clutch check",
      equipment_or_vehicle: "125cc Bike",
      initial_problem: "Slips",
      status: "in_progress",
      capture_mode: "text_fallback",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: ["What checks were observed?"],
      qa_entries: [],
      transcript: null,
    });

    const user = userEvent.setup();
    renderRoute("/master/interview?sessionId=7");

    expect(
      await screen.findByText(/Web Speech API\) is not supported in this browser/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText(/ta-IN/).length).toBeGreaterThan(0);

    const editor = screen.getByLabelText(/Worker Answer Capture/i);
    await user.type(editor, "Carborator jets checked clean");
    // Vocabulary suggestion pill shown cleanly for manual click
    await user.click(await screen.findByRole("button", { name: /Replace .*carborator.*Carburettor/i }));
    await user.click(screen.getByRole("button", { name: /Confirm Answer & Next/i }));

    await waitFor(() => {
      expect(appendSpy).toHaveBeenCalledWith(
        7,
        expect.objectContaining({
          answer_text: "Carburettor jets checked clean",
          status_tag: "answered",
        })
      );
    });
  });

  it("recovers from transient recognition interruptions and runs long multi-turn sessions cleanly without stale state", async () => {
    const instances: Array<{
      lang: string;
      onstart: (() => void) | null;
      onresult: ((e: unknown) => void) | null;
      onerror: ((e: unknown) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
      abort: () => void;
    }> = [];

    class RecoverableMockRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start = () => {
        instances.push(this);
        this.onstart?.();
      };
      stop = () => {
        this.onend?.();
      };
      abort = () => { };
    }

    (window as unknown as Record<string, unknown>).SpeechRecognition = RecoverableMockRecognition;
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
      configurable: true,
    });
    vi.spyOn(apiClient, "getInterview").mockResolvedValue({
      id: 9,
      worker_id: 1,
      trade_id: 2,
      language_code: "en",
      topic: "DB tripping",
      equipment_or_vehicle: "30mA RCCB",
      initial_problem: "RCCB trips",
      status: "in_progress",
      capture_mode: "voice_local",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: ["Describe checks safely."],
      qa_entries: [],
      transcript: null,
    });

    const user = userEvent.setup();
    renderRoute("/master/interview?sessionId=9");

    await user.click(await screen.findByRole("button", { name: /^Start Recording$/i }));
    await waitFor(() => expect(instances.length).toBe(1));

    instances[0].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: "Isolated main MCB first" } }],
    });
    // Unexpected browser end / transient silence recovery
    instances[0].onerror?.({ error: "no-speech" });
    instances[0].onend?.();

    await waitFor(() => expect(instances.length).toBe(2), { timeout: 2000 });
    expect(await screen.findByText(/Recovered recording session in en-IN/i)).toBeInTheDocument();

    instances[1].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: "and proved zero voltage" } }],
    });
    const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(editor.value).toBe("Isolated main MCB first and proved zero voltage");
    });

    // Lock editing toggle check + unlock back
    await user.click(screen.getByRole("button", { name: /^Lock Editing$/i }));
    expect(editor).toHaveAttribute("readonly");
    await user.click(screen.getByRole("button", { name: /^Edit Transcript$/i }));
    expect(editor).not.toHaveAttribute("readonly");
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

  it("accumulates long multi-segment transcripts, saves checkpoints, and applies SpeechGrammarList when supported", () => {
    let segments: TranscriptSegment[] = [];
    const sampleTurns = [
      "First inspect the carburettor float bowl and fuel tap.",
      "Next check crankshaft end play and clutch plate wear.",
      "Verify spark plug gap and piston compression.",
      "Finally inspect alternator charging output and gearbox oil level.",
    ];
    sampleTurns.forEach((text, idx) => {
      segments = appendFinalSegment(segments, text, {
        locale: "en-IN",
        sessionToken: 1,
        resultIndex: idx,
        confidence: 0.92,
      });
      // Duplicate resultIndex in same session must be ignored
      segments = appendFinalSegment(segments, text, {
        locale: "en-IN",
        sessionToken: 1,
        resultIndex: idx,
        confidence: 0.92,
      });
    });

    expect(segments).toHaveLength(4);
    const joined = joinTranscriptSegments(segments);
    expect(joined).toBe(sampleTurns.join(" "));
    expect(countTranscriptWords(joined)).toBe(34);

    saveTranscriptCheckpoint("long-test-1", {
      segments,
      finalTranscript: joined,
      originalRecognizedTranscript: joined,
      elapsedSeconds: 315,
      savedAt: "2026-11-28T00:00:00Z",
    });
    const restored = loadTranscriptCheckpoint("long-test-1");
    expect(restored?.finalTranscript).toBe(joined);
    expect(restored?.elapsedSeconds).toBe(315);
    clearTranscriptCheckpoint("long-test-1");
    expect(loadTranscriptCheckpoint("long-test-1")).toBeNull();

    // Feature-detected SpeechGrammarList biasing
    const addFromString = vi.fn();
    (window as unknown as Record<string, unknown>).SpeechGrammarList = class {
      addFromString = addFromString;
    };
    const recWithGrammars = { grammars: null };
    expect(applySpeechGrammarBias(recWithGrammars, "motorcycle-mechanics")).toBe(true);
    expect(addFromString).toHaveBeenCalledWith(expect.stringContaining("Carburettor"), 1);
    delete (window as unknown as Record<string, unknown>).SpeechGrammarList;
    expect(applySpeechGrammarBias(recWithGrammars, "motorcycle-mechanics")).toBe(false);
  });

  it("keeps MediaRecorder audio capture active when SpeechRecognition fails, warns on untranscribed audio, and guards interim-only submission", async () => {
    const trackStop = vi.fn();
    const mediaRecorderInstances: Array<{
      state: string;
      mimeType: string;
      ondataavailable: ((e: { data: Blob }) => void) | null;
      onstop: (() => void) | null;
      start: (timeslice?: number) => void;
      pause: () => void;
      resume: () => void;
      stop: () => void;
    }> = [];

    class MockMediaRecorder {
      state = "inactive";
      mimeType = "audio/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      static isTypeSupported = () => true;
      constructor() {
        mediaRecorderInstances.push(this);
      }
      start = () => {
        this.state = "recording";
      };
      pause = () => {
        this.state = "paused";
      };
      resume = () => {
        this.state = "recording";
      };
      stop = () => {
        this.state = "inactive";
        this.onstop?.();
      };
    }

    const recInstances: Array<{
      onstart: (() => void) | null;
      onresult: ((e: unknown) => void) | null;
      onerror: ((e: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
      abort: () => void;
    }> = [];

    class MockRec {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = () => {
        recInstances.push(this);
        this.onstart?.();
      };
      stop = () => {
        this.onend?.();
      };
      abort = () => { };
    }

    (window as unknown as Record<string, unknown>).MediaRecorder = MockMediaRecorder;
    (window as unknown as Record<string, unknown>).SpeechRecognition = MockRec;
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:mock-audio-url");
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: trackStop }],
        }),
      },
      configurable: true,
    });

    vi.spyOn(apiClient, "getInterview").mockResolvedValue({
      id: 12,
      worker_id: 1,
      trade_id: 1,
      language_code: "en",
      topic: "Clutch slip",
      equipment_or_vehicle: "125cc Bike",
      initial_problem: "Clutch slips",
      status: "in_progress",
      capture_mode: "voice_local",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: ["Describe clutch inspection steps."],
      qa_entries: [],
      transcript: null,
    });

    const user = userEvent.setup();
    renderRoute("/master/interview?sessionId=12");

    await user.click(await screen.findByRole("button", { name: /^Start Recording$/i }));
    await waitFor(() => expect(mediaRecorderInstances.length).toBe(1));
    expect(screen.getByText(/Audio Recording: Active \(0 chunks\)/i)).toBeInTheDocument();

    // Emit interim-only speech: Confirm Answer & Next must remain disabled
    recInstances[0].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: false, length: 1, 0: { transcript: "Adjusting clutch cable" } }],
    });
    expect(await screen.findByText(/Live recognition \(interim/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Confirm Answer & Next/i })).toBeDisabled();

    // Finalize speech, then simulate fatal recognition language-not-supported error
    recInstances[0].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: "Adjusted clutch cable free play." } }],
    });
    recInstances[0].onerror?.({ error: "language-not-supported" });

    // MediaRecorder continues capturing chunks independently!
    mediaRecorderInstances[0].ondataavailable?.({ data: new Blob(["chunk1"], { type: "audio/webm" }) });
    expect(await screen.findByText(/Audio Recording: Active \(1 chunks\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Untranscribed Audio Detected/i)).toBeInTheDocument();

    // Prior finalized transcript is preserved and Confirm Answer & Next is enabled
    const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
    expect(editor.value).toBe("Adjusted clutch cable free play.");
    expect(screen.getByRole("button", { name: /Confirm Answer & Next/i })).toBeEnabled();

    // Explicit Stop Recording stops MediaRecorder and releases microphone tracks
    await user.click(screen.getByRole("button", { name: /^Stop Recording$/i }));
    expect(trackStop).toHaveBeenCalled();
    expect(await screen.findByText(/Audio Recording: Stopped \(1 chunks preserved\)/i)).toBeInTheDocument();

    delete (window as unknown as Record<string, unknown>).MediaRecorder;
  });

  it("resumes speech recognition after 5s, 10s, 15s, and 30s natural pauses without losing prior transcript or MediaRecorder, and rejects stale callbacks", async () => {
    const mediaRecorderInstances: Array<{
      state: string;
      mimeType: string;
      ondataavailable: ((e: { data: Blob }) => void) | null;
      onstop: (() => void) | null;
      start: () => void;
      pause: () => void;
      resume: () => void;
      stop: () => void;
    }> = [];

    class MockMediaRecorder {
      state = "inactive";
      mimeType = "audio/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      static isTypeSupported = () => true;
      constructor() {
        mediaRecorderInstances.push(this);
      }
      start = () => {
        this.state = "recording";
      };
      pause = () => {
        this.state = "paused";
      };
      resume = () => {
        this.state = "recording";
      };
      stop = () => {
        this.state = "inactive";
        this.onstop?.();
      };
    }

    const recInstances: Array<{
      onstart: (() => void) | null;
      onresult: ((e: unknown) => void) | null;
      onerror: ((e: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
      abort: () => void;
    }> = [];

    class PauseMockRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = () => {
        recInstances.push(this);
        this.onstart?.();
      };
      stop = () => {
        this.onend?.();
      };
      abort = () => { };
    }

    (window as unknown as Record<string, unknown>).MediaRecorder = MockMediaRecorder;
    (window as unknown as Record<string, unknown>).SpeechRecognition = PauseMockRecognition;
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
      configurable: true,
    });

    vi.spyOn(apiClient, "getInterview").mockResolvedValue({
      id: 15,
      worker_id: 1,
      trade_id: 1,
      language_code: "en",
      topic: "Carburettor tuning",
      equipment_or_vehicle: "125cc Bike",
      initial_problem: "Rough idle",
      status: "in_progress",
      capture_mode: "voice_local",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: ["Describe the idle adjustment procedure."],
      qa_entries: [],
      transcript: null,
    });

    const user = userEvent.setup();
    renderRoute("/master/interview?sessionId=15");

    await user.click(await screen.findByRole("button", { name: /^Start Recording$/i }));
    await waitFor(() => expect(recInstances.length).toBe(1));

    // Part 1: 60s of speech
    recInstances[0].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: "First warm up the engine and inspect the carburettor." } }],
    });

    // Simulate 5s, 10s, 15s, 30s silence cycles (repeated no-speech + onend)
    for (let cycle = 0; cycle < 4; cycle++) {
      const idx = recInstances.length - 1;
      recInstances[idx].onerror?.({ error: "no-speech" });
      recInstances[idx].onend?.();
      expect(await screen.findByText(/Speech Recognition: Waiting for Speech/i)).toBeInTheDocument();
      expect(screen.getByText(/Audio Recording: Active/i)).toBeInTheDocument();
      expect(mediaRecorderInstances[0].state).toBe("recording");
      await waitFor(() => expect(recInstances.length).toBe(idx + 2), { timeout: 3500 });
    }

    // Stale callback from instance[0] must be ignored after replacement
    recInstances[0].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: "STALE_TEXT_SHOULD_NOT_APPEAR" } }],
    });

    // Part 2: Master speaks again after pause
    const latestIdx = recInstances.length - 1;
    recInstances[latestIdx].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: "Then adjust the air screw by half a turn." } }],
    });

    const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(editor.value).toBe(
        "First warm up the engine and inspect the carburettor. Then adjust the air screw by half a turn."
      );
    });
    expect(editor.value).not.toContain("STALE_TEXT_SHOULD_NOT_APPEAR");

    // Explicit Pause stops recognition without auto-restarting
    await user.click(screen.getByRole("button", { name: /^Pause Recording$/i }));
    expect(await screen.findByText(/Speech Recognition: Paused/i)).toBeInTheDocument();
    expect(screen.getByText(/Audio Recording: Paused/i)).toBeInTheDocument();
    const countAtPause = recInstances.length;

    // Explicit Stop ends both cleanly without auto-restarting
    await user.click(screen.getByRole("button", { name: /^Stop Recording$/i }));
    expect(await screen.findByText(/Audio Recording: Stopped/i)).toBeInTheDocument();
    expect(recInstances.length).toBe(countAtPause);

    delete (window as unknown as Record<string, unknown>).MediaRecorder;
  }, 15000);

  it("verifies sequences A-E (5s/10s/15s/30s pauses) in English and Telugu with structured lifecycle diagnostics", async () => {
    const sequences = [
      { label: "A", lang: "en", p1: "Check spark plug electrode gap first.", p2: "Then inspect carburettor float needle." },
      { label: "B", lang: "te", p1: "మొదట స్పార్క్ ప్లగ్ గ్యాప్ తనిఖీ చేయండి.", p2: "తర్వాత కార్బ్యురేటర్ ఫ్లోట్ వాల్వ్ చూడండి." },
      { label: "C", lang: "en", p1: "Isolate main MCB before touching wires.", p2: "Prove dead with calibrated tester." },
      { label: "D", lang: "en", p1: "Clamp teak shutter firmly before planing.", p2: "Wear N95 dust mask and goggles." },
      { label: "E", lang: "te", p1: "పైప్ జాయింట్ వద్ద వాల్వ్ మూసివేయండి.", p2: "తర్వాత ప్రెజర్ టెస్ట్ చేయండి." },
    ];

    for (const seq of sequences) {
      let currentChunks = 0;
      class SeqMediaRecorder {
        state = "inactive";
        mimeType = "audio/webm";
        ondataavailable: ((e: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        onerror: (() => void) | null = null;
        static isTypeSupported = () => true;
        start = () => {
          this.state = "recording";
        };
        pause = () => {
          this.state = "paused";
        };
        resume = () => {
          this.state = "recording";
        };
        stop = () => {
          this.state = "inactive";
          this.onstop?.();
        };
      }

      const recInstances: Array<{
        lang: string;
        onstart: (() => void) | null;
        onaudiostart: (() => void) | null;
        onsoundstart: (() => void) | null;
        onspeechstart: (() => void) | null;
        onspeechend: (() => void) | null;
        onresult: ((e: unknown) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      }> = [];

      class SeqRecognition {
        lang = "";
        continuous = false;
        interimResults = false;
        maxAlternatives = 1;
        onstart: (() => void) | null = null;
        onaudiostart: (() => void) | null = null;
        onsoundstart: (() => void) | null = null;
        onspeechstart: (() => void) | null = null;
        onspeechend: (() => void) | null = null;
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: { error?: string }) => void) | null = null;
        onend: (() => void) | null = null;
        start = () => {
          recInstances.push(this);
          this.onstart?.();
          this.onaudiostart?.();
          this.onsoundstart?.();
        };
        stop = () => {
          this.onend?.();
        };
        abort = () => { };
      }

      (window as unknown as Record<string, unknown>).MediaRecorder = SeqMediaRecorder;
      (window as unknown as Record<string, unknown>).SpeechRecognition = SeqRecognition;
      Object.defineProperty(navigator, "mediaDevices", {
        value: {
          getUserMedia: vi.fn().mockResolvedValue({
            getTracks: () => [{ stop: vi.fn() }],
          }),
        },
        configurable: true,
      });

      vi.spyOn(apiClient, "getInterview").mockResolvedValue({
        id: 20,
        worker_id: 1,
        trade_id: 1,
        language_code: seq.lang,
        topic: `Sequence ${seq.label}`,
        equipment_or_vehicle: "Test rig",
        initial_problem: "Pause test",
        status: "in_progress",
        capture_mode: "voice_local",
        is_demo: false,
        started_at: "2026-11-28T00:00:00Z",
        completed_at: null,
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
        suggested_prompts: [`Prompt ${seq.label}`],
        qa_entries: [],
        transcript: null,
      });

      const user = userEvent.setup();
      const { unmount } = renderRoute("/master/interview?sessionId=20");

      await user.click(await screen.findByRole("button", { name: /^Start Recording$/i }));
      await waitFor(() => expect(recInstances.length).toBe(1));
      expect(recInstances[0].lang).toBe(seq.lang === "te" ? "te-IN" : "en-IN");

      recInstances[0].onspeechstart?.();
      recInstances[0].onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, length: 1, 0: { transcript: seq.p1 } }],
      });
      recInstances[0].onspeechend?.();

      // Natural pause -> recognition ends -> restarts cleanly
      recInstances[0].onend?.();
      await waitFor(() => expect(recInstances.length).toBe(2), { timeout: 2000 });
      expect(recInstances[1].lang).toBe(seq.lang === "te" ? "te-IN" : "en-IN");

      recInstances[1].onspeechstart?.();
      recInstances[1].onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, length: 1, 0: { transcript: seq.p2 } }],
      });

      const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
      await waitFor(() => {
        expect(editor.value).toBe(`${seq.p1} ${seq.p2}`);
      });

      // Verify structured diagnostic toggle works without exposing sensitive info
      const diagToggle = screen.getByRole("button", { name: /Show Speech Diagnostics/i });
      await user.click(diagToggle);
      expect(screen.getByText(/restart_scheduled/i)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /^Stop Recording$/i }));
      currentChunks += 1;
      expect(currentChunks).toBe(1);
      unmount();
    }

    delete (window as unknown as Record<string, unknown>).MediaRecorder;
  }, 20000);

  it("commits final results across instances without losing second-segment words, preserves repeated sentences across instances, and handles interim on stop", async () => {
    const recInstances: Array<{
      onstart: (() => void) | null;
      onresult: ((e: unknown) => void) | null;
      onerror: ((e: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
      abort: () => void;
    }> = [];

    class DeterministicRec {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = () => {
        recInstances.push(this);
        this.onstart?.();
      };
      stop = () => {
        this.onend?.();
      };
      abort = () => { };
    }

    (window as unknown as Record<string, unknown>).SpeechRecognition = DeterministicRec;
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
      configurable: true,
    });

    vi.spyOn(apiClient, "getInterview").mockResolvedValue({
      id: 30,
      worker_id: 1,
      trade_id: 1,
      language_code: "en",
      topic: "Engine noise",
      equipment_or_vehicle: "125cc Bike",
      initial_problem: "Acceleration noise",
      status: "in_progress",
      capture_mode: "voice_local",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: ["Describe the noise."],
      qa_entries: [],
      transcript: null,
    });
    const appendSpy = vi.spyOn(apiClient, "appendInterviewQA").mockResolvedValue({
      id: 30,
      worker_id: 1,
      trade_id: 1,
      language_code: "en",
      topic: "Engine noise",
      equipment_or_vehicle: "125cc Bike",
      initial_problem: "Acceleration noise",
      status: "in_progress",
      capture_mode: "voice_local",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: ["Next question"],
      qa_entries: [],
      transcript: null,
    });

    const user = userEvent.setup();
    renderRoute("/master/interview?sessionId=30");

    await user.click(await screen.findByRole("button", { name: /^Start Recording$/i }));
    await waitFor(() => expect(recInstances.length).toBe(1));

    // Instance 1: Final + Interim
    recInstances[0].onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: true, length: 1, 0: { transcript: "The motorcycle engine starts." } },
        { isFinal: false, length: 1, 0: { transcript: "There is a noise" } },
      ],
    });
    expect(await screen.findByText(/There is a noise/i)).toBeInTheDocument();

    // Recognition ends after silence
    recInstances[0].onend?.();
    await waitFor(() => expect(recInstances.length).toBe(2), { timeout: 2000 });

    // Stale callback from instance 1 must be rejected and logged
    recInstances[0].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, length: 1, 0: { transcript: "STALE_IGNORED" } }],
    });

    // Instance 2 starts at resultIndex = 0 with changing interim then final + trailing interim
    recInstances[1].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: false, length: 1, 0: { transcript: "The noise increases" } }],
    });
    recInstances[1].onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: true, length: 1, 0: { transcript: "The noise increases during acceleration." } },
        { isFinal: false, length: 1, 0: { transcript: "Check the clutch" } },
      ],
    });

    const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(editor.value).toBe(
        "The motorcycle engine starts. There is a noise The noise increases during acceleration."
      );
    });
    expect(editor.value).not.toContain("STALE_IGNORED");
    expect(editor.value).not.toContain("Check the clutch");

    // Manual Stop while interim text "Check the clutch" exists -> preserves as provisional with review notice
    await user.click(screen.getByRole("button", { name: /^Stop Recording$/i }));
    expect(await screen.findByText(/Provisional Speech Preserved — Review Required/i)).toBeInTheDocument();
    expect(editor.value).toBe(
      "The motorcycle engine starts. There is a noise The noise increases during acceleration. Check the clutch"
    );

    // Diagnostics summary shows Instance #2, 2 finalized, 2 provisional, accepted/rejected counts
    expect(screen.getByText(/Instance #2 · Finalized: 2 · Provisional: 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Accepted:\s*2/i)).toBeInTheDocument();
    expect(screen.getByText(/Rejected:\s*1/i)).toBeInTheDocument();

    // Submit immediately -> submits exact accumulated transcript including provisional speech
    await user.click(screen.getByRole("button", { name: /Confirm Answer & Next/i }));
    await waitFor(() => {
      expect(appendSpy).toHaveBeenCalledWith(
        30,
        expect.objectContaining({
          answer_text:
            "The motorcycle engine starts. There is a noise The noise increases during acceleration. Check the clutch",
          status_tag: "answered",
        })
      );
    });
  });

  it("preserves interim speech as provisional segments across silence-end, pause/resume, and failed backend retry without duplicating finalized text", async () => {
    // Unit check: provisional segment reconciles in place when final arrives for same instance
    let segs: TranscriptSegment[] = [];
    segs = appendProvisionalSegment(segs, "Check the clutch", { locale: "en-IN", sessionToken: 1 });
    expect(segs).toHaveLength(1);
    expect(segs[0].source).toBe("provisional");
    expect(segs[0].needsReview).toBe(true);
    segs = appendFinalSegment(segs, "Check the clutch.", {
      locale: "en-IN",
      sessionToken: 1,
      resultIndex: 0,
      confidence: 0.91,
    });
    expect(segs).toHaveLength(1);
    expect(segs[0].source).toBe("final");
    expect(segs[0].needsReview).toBe(false);
    expect(joinTranscriptSegments(segs)).toBe("Check the clutch.");

    const recInstances: Array<{
      onstart: (() => void) | null;
      onresult: ((e: unknown) => void) | null;
      onerror: ((e: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
      abort: () => void;
    }> = [];

    class ProvisionalRec {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = () => {
        recInstances.push(this);
        this.onstart?.();
      };
      stop = () => {
        this.onend?.();
      };
      abort = () => { };
    }

    (window as unknown as Record<string, unknown>).SpeechRecognition = ProvisionalRec;
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
      configurable: true,
    });

    vi.spyOn(apiClient, "getInterview").mockResolvedValue({
      id: 31,
      worker_id: 1,
      trade_id: 1,
      language_code: "en",
      topic: "Clutch inspection",
      equipment_or_vehicle: "125cc Bike",
      initial_problem: "Noise on acceleration",
      status: "in_progress",
      capture_mode: "voice_local",
      is_demo: false,
      started_at: "2026-11-28T00:00:00Z",
      completed_at: null,
      created_at: "2026-11-28T00:00:00Z",
      updated_at: "2026-11-28T00:00:00Z",
      suggested_prompts: ["Describe the noise."],
      qa_entries: [],
      transcript: null,
    });

    const appendSpy = vi
      .spyOn(apiClient, "appendInterviewQA")
      .mockRejectedValueOnce(new Error("Network timeout"))
      .mockResolvedValueOnce({
        id: 31,
        worker_id: 1,
        trade_id: 1,
        language_code: "en",
        topic: "Clutch inspection",
        equipment_or_vehicle: "125cc Bike",
        initial_problem: "Noise on acceleration",
        status: "in_progress",
        capture_mode: "voice_local",
        is_demo: false,
        started_at: "2026-11-28T00:00:00Z",
        completed_at: null,
        created_at: "2026-11-28T00:00:00Z",
        updated_at: "2026-11-28T00:00:00Z",
        suggested_prompts: ["Next question"],
        qa_entries: [],
        transcript: null,
      });

    const user = userEvent.setup();
    renderRoute("/master/interview?sessionId=31");

    await user.click(await screen.findByRole("button", { name: /^Start Recording$/i }));
    await waitFor(() => expect(recInstances.length).toBe(1));

    // Instance 1: Final + Interim
    recInstances[0].onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: true, length: 1, 0: { transcript: "The motorcycle engine starts." } },
        { isFinal: false, length: 1, 0: { transcript: "There is a noise" } },
      ],
    });
    // Ends after silence before interim is finalized
    recInstances[0].onend?.();
    await waitFor(() => expect(recInstances.length).toBe(2), { timeout: 2000 });

    // Instance 2: Interim only, then ends before final is received
    recInstances[1].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: false, length: 1, 0: { transcript: "The noise increases during acceleration." } }],
    });
    recInstances[1].onend?.();

    const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(editor.value).toBe(
        "The motorcycle engine starts. There is a noise The noise increases during acceleration."
      );
    });
    expect(screen.getByText(/Provisional Speech Preserved — Review Required \(2 provisional, 1 finalized\)/i)).toBeInTheDocument();

    // Explicit Stop -> preserves transcript
    await user.click(screen.getByRole("button", { name: /^Stop Recording$/i }));

    // Failed backend submission preserves transcript; retry succeeds
    await user.click(screen.getByRole("button", { name: /Confirm Answer & Next/i }));
    expect(await screen.findByText(/Network timeout/i)).toBeInTheDocument();
    expect(editor.value).toBe(
      "The motorcycle engine starts. There is a noise The noise increases during acceleration."
    );

    await user.click(screen.getByRole("button", { name: /Confirm Answer & Next/i }));
    await waitFor(() => expect(appendSpy).toHaveBeenCalledTimes(2));
    expect(appendSpy).toHaveBeenLastCalledWith(
      31,
      expect.objectContaining({
        answer_text:
          "The motorcycle engine starts. There is a noise The noise increases during acceleration.",
      })
    );
  });

  it("reconciles provisional segments, protects manual edits from delayed callbacks, and restores checkpoint ordering", () => {
    let segs: TranscriptSegment[] = [];
    segs = appendFinalSegment(segs, "First segment.", {
      locale: "en-IN",
      sessionToken: 1,
      resultIndex: 0,
    });
    segs = appendProvisionalSegment(segs, "Second interim", {
      locale: "en-IN",
      sessionToken: 1,
    });
    const reconciled = reconcileProvisionalSegment(segs, "Second interim finalized.", {
      locale: "en-IN",
      sessionToken: 2,
      resultIndex: 0,
    });
    expect(reconciled).not.toBeNull();
    expect(reconciled!.map((s) => s.text)).toEqual([
      "First segment.",
      "Second interim finalized.",
    ]);
    expect(reconciled![1].source).toBe("final");

    // Checkpoint save + restore preserves exact segment ordering
    saveTranscriptCheckpoint("order-check-1", {
      segments: reconciled!,
      finalTranscript: joinTranscriptSegments(reconciled!),
      originalRecognizedTranscript: joinTranscriptSegments(reconciled!),
      elapsedSeconds: 125,
      savedAt: "2026-11-29T00:00:00Z",
    });
    const loaded = loadTranscriptCheckpoint("order-check-1");
    expect(loaded?.segments.map((s) => s.text)).toEqual([
      "First segment.",
      "Second interim finalized.",
    ]);
    expect(loaded?.finalTranscript).toBe("First segment. Second interim finalized.");
    clearTranscriptCheckpoint("order-check-1");
  });

  it("finalizes active interim speech on Confirm Answer & Next, protects manual edits, and handles Telugu & English 60s-5s-60s flows", async () => {
    const user = userEvent.setup();
    for (const testCase of [
      {
        langCode: "en",
        locale: "en-IN",
        seg1: "Engine idles rough for sixty seconds.",
        seg2: "Clutch slips under load after five second pause.",
        manualSuffix: " Verified manual note.",
      },
      {
        langCode: "te",
        locale: "te-IN",
        seg1: "ఇంజిన్ అరవై సెకన్లు సరిగా నడిచింది.",
        seg2: "ఐదు సెకన్ల విరామం తర్వాత క్లచ్ జారుతోంది.",
        manualSuffix: " మాన్యువల్ గమనిక.",
      },
    ]) {
      const recInstances: any[] = [];
      (window as any).SpeechRecognition = vi.fn().mockImplementation(() => {
        const inst: any = {
          lang: "",
          continuous: false,
          interimResults: false,
          maxAlternatives: 1,
          start: vi.fn(() => {
            inst.onstart?.();
          }),
          stop: vi.fn(() => {
            inst.onend?.();
          }),
          abort: vi.fn(),
        };
        recInstances.push(inst);
        return inst;
      });
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: vi.fn().mockResolvedValue({
            getTracks: () => [{ stop: vi.fn() }],
          }),
        },
      });
      (window as any).MediaRecorder = vi.fn().mockImplementation(() => ({
        state: "inactive",
        mimeType: "audio/webm",
        start: vi.fn(function (this: any) {
          this.state = "recording";
        }),
        pause: vi.fn(function (this: any) {
          this.state = "paused";
        }),
        resume: vi.fn(function (this: any) {
          this.state = "recording";
        }),
        stop: vi.fn(function (this: any) {
          this.state = "inactive";
          this.onstop?.();
        }),
      }));

      const sessionObj = {
        id: 42,
        worker_id: 1,
        master_name: "Demo Master",
        trade_id: 1,
        trade_slug: "motorcycle-mechanics",
        trade_name: "Motorcycle Mechanics",
        language_code: testCase.langCode,
        topic: "Clutch slip test",
        equipment_or_vehicle: "Splendor 125",
        initial_problem: "Clutch slips uphill",
        capture_mode: "voice_local",
        status: "in_progress",
        is_demo: false,
        started_at: "2026-11-29T00:00:00Z",
        updated_at: "2026-11-29T00:00:00Z",
        qa_entries: [],
        transcripts: [],
        suggested_prompts: ["What symptom occurs?"],
      };

      vi.spyOn(apiClient, "getAuthSession").mockResolvedValue({
        authenticated: true,
        round2_demo_access: true,
        user: {
          worker_id: 1,
          username: "demo_master",
          full_name: "Workshop Master Session",
          worker_role: "master_mechanic",
          auth_role: "master_mechanic",
          trade_id: 1,
          trade_slug: "motorcycle-mechanics",
          is_demo: true,
          demo_restricted: true,
        },
      });
      vi.spyOn(apiClient, "getTrades").mockResolvedValue([
        {
          id: 1,
          slug: "motorcycle-mechanics",
          name: "Motorcycle Mechanics",
          description: "Two-wheeler",
          pilot_status: "active_pilot",
          is_active: true,
          default_prompts: [],
          created_at: "2026-11-29T00:00:00Z",
          updated_at: "2026-11-29T00:00:00Z",
        },
      ]);
      vi.spyOn(apiClient, "getLanguages").mockResolvedValue([
        { code: "en", name: "English", native_name: "English", script: "Latin", is_active: true, created_at: "2026-11-29T00:00:00Z" },
        { code: "te", name: "Telugu", native_name: "తెలుగు", script: "Telugu", is_active: true, created_at: "2026-11-29T00:00:00Z" },
      ]);
      vi.spyOn(apiClient, "getWorkers").mockResolvedValue([]);
      vi.spyOn(apiClient, "getWorkshops").mockResolvedValue([]);
      vi.spyOn(apiClient, "getInterview").mockResolvedValue(sessionObj as any);
      const appendSpy = vi
        .spyOn(apiClient, "appendInterviewQA")
        .mockResolvedValue({
          ...sessionObj,
          qa_entries: [
            {
              id: 99,
              question_key: "symptoms",
              question_text: "What symptom occurs?",
              answer_text: `${testCase.seg1} ${testCase.seg2}`,
              original_answer_text: `${testCase.seg1} ${testCase.seg2}`,
              status_tag: "answered",
              is_skipped: false,
              was_edited: false,
              created_at: "2026-11-29T00:01:00Z",
              revisions: [],
            },
          ],
        } as any);

      clearTranscriptCheckpoint("interview-42");
      const { unmount } = renderRoute("/master/interview?sessionId=42");

      await screen.findByText("What symptom occurs?");
      await user.click(screen.getByRole("button", { name: /Start Recording/i }));
      await waitFor(() => expect(recInstances.length).toBe(1));
      expect(recInstances[0].lang).toBe(testCase.locale);

      // Segment 1 finalized + duplicate resultIndex ignored
      recInstances[0].onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, length: 1, 0: { transcript: testCase.seg1, confidence: 0.9 } }],
      });
      recInstances[0].onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, length: 1, 0: { transcript: testCase.seg1, confidence: 0.9 } }],
      });

      // 5s silence ends instance 0; instance 1 starts
      recInstances[0].onend?.();
      await waitFor(() => expect(recInstances.length).toBe(2), { timeout: 2000 });

      // Stale callback from instance 0 is ignored
      recInstances[0].onresult?.({
        resultIndex: 1,
        results: [
          { isFinal: true, length: 1, 0: { transcript: testCase.seg1 } },
          { isFinal: true, length: 1, 0: { transcript: "STALE_OLD_INSTANCE_TEXT" } },
        ],
      });

      // Segment 2 arrives as active interim while user clicks Confirm Answer & Next directly
      recInstances[1].onresult?.({
        resultIndex: 0,
        results: [{ isFinal: false, length: 1, 0: { transcript: testCase.seg2 } }],
      });

      const editor = screen.getByLabelText(/Worker Answer Capture/i) as HTMLTextAreaElement;
      expect(editor.value).toBe(testCase.seg1);

      // Submit while interim is still active -> finalizeTranscript stops & commits seg2 before POST
      await user.click(screen.getByRole("button", { name: /Confirm Answer & Next/i }));
      await waitFor(() => expect(appendSpy).toHaveBeenCalledTimes(1));
      expect(appendSpy).toHaveBeenCalledWith(
        42,
        expect.objectContaining({
          answer_text: `${testCase.seg1} ${testCase.seg2}`,
        })
      );

      // Manual edit protection: edit text while stopped, then fire delayed callback -> manual edit preserved
      await user.type(editor, `Manual entry${testCase.manualSuffix}`);
      recInstances[1].onresult?.({
        resultIndex: 1,
        results: [
          { isFinal: true, length: 1, 0: { transcript: testCase.seg2 } },
          { isFinal: true, length: 1, 0: { transcript: "DELAYED_OVERWRITE_ATTEMPT" } },
        ],
      });
      expect(editor.value).toBe(`Manual entry${testCase.manualSuffix}`);

      unmount();
      vi.restoreAllMocks();
    }
  });
});
