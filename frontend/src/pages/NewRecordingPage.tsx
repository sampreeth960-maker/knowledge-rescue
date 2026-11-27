import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../api/client";
import { AppShell } from "../components/AppShell";
import { ElectricalSafetyAlert } from "../components/StatusBadges";
import { SpeechRecognitionPanel } from "../components/VoiceControls";
import { useAppContext } from "../context/AppContext";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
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

  const [tradeSlug, setTradeSlug] = useState(activeTrade?.slug ?? "motorcycle-mechanics");
  const terminology = getTradeTerminology(tradeSlug);

  const [topic, setTopic] = useState("");
  const [equipment, setEquipment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recognition = useSpeechRecognition({
    languageCode: selectedLanguageCode,
  });

  const selectedTradeObj = trades.find((t) => t.slug === tradeSlug) ?? activeTrade;

  const handleStartInterview = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (topic.trim().length < 3) {
      setError("Please enter a concise guide/issue title (at least 3 characters).");
      return;
    }
    const problemText = recognition.finalTranscript.trim();
    if (problemText.length < 5) {
      setError("Please provide an initial problem description before starting the interview.");
      return;
    }
    if (!recognition.isConfirmed) {
      setError("Please confirm the initial problem transcript statement before continuing.");
      return;
    }

    const fallbackWorker = activeWorker ?? workers[0];
    if (!fallbackWorker) {
      setError("Please register or select a worker profile first.");
      return;
    }

    if (recognition.status === "listening") {
      recognition.stop();
    }

    setSubmitting(true);
    try {
      const created = await apiClient.createInterview({
        worker_id: fallbackWorker.id,
        trade_id: selectedTradeObj?.id,
        language_code: selectedLanguageCode,
        topic: topic.trim(),
        equipment_or_vehicle: equipment.trim(),
        initial_problem: problemText,
        capture_mode:
          recognition.isSupported && recognition.permissionState === "granted"
            ? "voice_local"
            : "text_fallback",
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
      subtitle="Capture initial problem details by microphone (Web Speech API) or typed fallback in your selected language."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Master", to: "/master" },
        { label: "New Recording" },
      ]}
    >
      <ElectricalSafetyAlert
        texts={[topic, equipment, recognition.finalTranscript]}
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
                  {l.name} ({l.nativeName}) — {l.locale}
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

        <SpeechRecognitionPanel
          title={`${terminology.problemLabel} — Voice Capture & Typed Fallback`}
          recognition={recognition}
          placeholder="Describe what the worker observes first before opening tools..."
          confirmLabel="I confirm this initial problem transcript accurately reflects the worker's description."
        />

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
