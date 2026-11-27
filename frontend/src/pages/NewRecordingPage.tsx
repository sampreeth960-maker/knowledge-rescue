import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../api/client";
import { AppShell } from "../components/AppShell";
import { ElectricalSafetyAlert } from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";
import { detectBrowserSpeechCapabilities } from "../utils/speechSupport";
import { getTradeTerminology, LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";

export function NewRecordingPage() {
  const navigate = useNavigate();
  const {
    trades,
    activeTrade,
    activeWorker,
    workers,
    selectedLanguageCode,
    setSelectedLanguageCode,
    setSelectedTradeSlug,
    setActiveSessionId,
    setNotification,
  } = useAppContext();

  const speechCaps = detectBrowserSpeechCapabilities();
  const [tradeSlug, setTradeSlug] = useState(activeTrade?.slug ?? "motorcycle-mechanics");
  const terminology = getTradeTerminology(tradeSlug);

  const [topic, setTopic] = useState("");
  const [equipment, setEquipment] = useState("");
  const [initialProblem, setInitialProblem] = useState("");
  const [captureMode, setCaptureMode] = useState<"voice_local" | "text_fallback">(
    speechCaps.hasSpeechRecognition ? "voice_local" : "text_fallback"
  );
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [transcriptConfirmed, setTranscriptConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedTradeObj = trades.find((t) => t.slug === tradeSlug) ?? activeTrade;

  const handleVoiceCheck = () => {
    if (!speechCaps.hasSpeechRecognition) {
      setCaptureMode("text_fallback");
      setVoiceMessage(
        "Browser speech-to-text (Web Speech API) is not available in this browser environment. Typed input fallback is active — no fake recording was created."
      );
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechCtor) {
      setCaptureMode("text_fallback");
      setVoiceMessage("Speech recognition is unavailable. Use typed input fallback below.");
      return;
    }

    try {
      const recognition = new SpeechCtor() as {
        lang: string;
        interimResults: boolean;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        start: () => void;
      };
      recognition.lang =
        selectedLanguageCode === "te"
          ? "te-IN"
          : selectedLanguageCode === "hi"
            ? "hi-IN"
            : "en-IN";
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript;
        if (spoken) {
          setInitialProblem((prev) => (prev ? `${prev} ${spoken}` : spoken));
          setVoiceMessage("Captured spoken phrase into problem description. Review and confirm below.");
        }
      };
      recognition.onerror = () => {
        setCaptureMode("text_fallback");
        setVoiceMessage(
          "Microphone permission or browser speech recognition did not succeed. Typed fallback remains ready."
        );
      };
      recognition.start();
      setVoiceMessage("Listening via browser speech recognition...");
    } catch {
      setCaptureMode("text_fallback");
      setVoiceMessage("Could not start browser speech capture. Use typed fallback below.");
    }
  };

  const handleStartInterview = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (topic.trim().length < 3) {
      setError("Please enter a concise guide/issue title (at least 3 characters).");
      return;
    }
    if (initialProblem.trim().length < 5) {
      setError("Please provide an initial problem description before starting the interview.");
      return;
    }
    if (!transcriptConfirmed) {
      setError("Please confirm the initial problem transcript statement before continuing.");
      return;
    }

    const fallbackWorker = activeWorker ?? workers[0];
    if (!fallbackWorker) {
      setError("Please register or select a worker profile first.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiClient.createInterview({
        worker_id: fallbackWorker.id,
        trade_id: selectedTradeObj?.id,
        language_code: selectedLanguageCode,
        topic: topic.trim(),
        equipment_or_vehicle: equipment.trim(),
        initial_problem: initialProblem.trim(),
        capture_mode: captureMode,
        is_demo: false,
      });
      setSelectedTradeSlug(tradeSlug);
      setActiveSessionId(created.id);
      setNotification(`Started interview session #${created.id}.`);
      navigate(`/master/interview?sessionId=${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create interview session.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="New Knowledge Recording"
      subtitle="Configure trade context, language, equipment details, and initial problem capture before starting the structured interview."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Master", to: "/master" },
        { label: "New Recording" },
      ]}
    >
      <ElectricalSafetyAlert
        texts={[topic, equipment, initialProblem]}
        isElectrician={terminology.isElectrician}
      />

      <form
        onSubmit={handleStartInterview}
        className="space-y-6 rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm"
      >
        {error && (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="rec-trade" className="block text-xs font-semibold text-[#172536]">
              Selected Trade *
            </label>
            <select
              id="rec-trade"
              value={tradeSlug}
              onChange={(e) => setTradeSlug(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
            >
              {trades
                .filter((t) => t.slug === "motorcycle-mechanics" || t.slug === "electrical-work")
                .map((t) => (
                  <option key={t.id} value={t.slug}>
                    {t.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="rec-lang" className="block text-xs font-semibold text-[#172536]">
              Interview Language *
            </label>
            <select
              id="rec-lang"
              value={selectedLanguageCode}
              onChange={(e) => setSelectedLanguageCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
            >
              {LANGUAGE_CAPABILITIES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="rec-topic" className="block text-xs font-semibold text-[#172536]">
              Repair / Troubleshooting Topic *
            </label>
            <input
              id="rec-topic"
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                terminology.isElectrician
                  ? "e.g., 30mA RCCB tripping on wet-area circuit"
                  : "e.g., Cold-start misfire on 125cc commuter bike"
              }
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="rec-equipment" className="block text-xs font-semibold text-[#172536]">
              {terminology.equipmentLabel}
            </label>
            <input
              id="rec-equipment"
              type="text"
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              placeholder={terminology.equipmentPlaceholder}
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#E7E5DF] bg-[#F7F6F2] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-sm font-bold text-[#172536]">
                Voice Recording Entry Point
              </h2>
              <p className="mt-0.5 text-xs text-[#777B80]">
                {speechCaps.hasSpeechRecognition
                  ? "Browser speech recognition detected. Speak or use typed fallback below."
                  : "Full backend speech-recognition pipeline is deferred to Phase 3; typed input fallback is active."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleVoiceCheck}
              className="rounded-lg border border-[#416B8A] bg-white px-4 py-2 text-xs font-semibold text-[#416B8A] hover:bg-[#416B8A]/10"
            >
              {speechCaps.hasSpeechRecognition ? "Start Voice Input" : "Check Voice Capability"}
            </button>
          </div>
          {voiceMessage && (
            <p role="status" className="mt-3 rounded-lg border border-[#E7E5DF] bg-white p-2.5 text-xs text-[#172536]">
              {voiceMessage}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="rec-problem" className="block text-xs font-semibold text-[#172536]">
            {terminology.problemLabel} (Typed Input Fallback / Transcript Confirmation) *
          </label>
          <textarea
            id="rec-problem"
            rows={4}
            required
            value={initialProblem}
            onChange={(e) => setInitialProblem(e.target.value)}
            placeholder="Describe what the worker observes first before opening tools..."
            className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
          />
        </div>

        <label className="flex items-start gap-2.5 text-sm text-[#172536]">
          <input
            type="checkbox"
            checked={transcriptConfirmed}
            onChange={(e) => setTranscriptConfirmed(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-[#E7E5DF]"
          />
          <span>
            I confirm this initial problem statement accurately reflects the worker&apos;s own
            description.
          </span>
        </label>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#172536] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90 disabled:opacity-50"
          >
            {submitting ? "Creating Session..." : "Continue to Interview"}
          </button>
        </div>
      </form>
    </AppShell>
  );
}
