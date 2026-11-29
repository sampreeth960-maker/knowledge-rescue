import { FormEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../api/client";
import { AppShell } from "../components/AppShell";
import { ElectricalSafetyAlert } from "../components/StatusBadges";
import { TealLabel } from "../components/TealPrimitives";
import { SpeechRecognitionPanel } from "../components/VoiceControls";
import { useAppContext } from "../context/AppContext";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { getTradeTerminology, LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";

const TRADE_DISPLAY_ORDER = [
  "motorcycle-mechanics",
  "electrical-work",
  "carpentry",
  "plumbing",
  "welding",
];

export function NewRecordingPage() {
  const navigate = useNavigate();
  const {
    authUser,
    trades,
    activeWorker,
    selectedLanguageCode,
    setSelectedLanguageCode,
    setSelectedTradeSlug,
    setActiveSessionId,
    setNotification,
  } = useAppContext();

  const operationalTrades = useMemo(() => {
    const active = trades.filter((t) => t.is_active);
    return [...active].sort((a, b) => {
      const ia = TRADE_DISPLAY_ORDER.indexOf(a.slug);
      const ib = TRADE_DISPLAY_ORDER.indexOf(b.slug);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [trades]);

  const [masterName, setMasterName] = useState("");
  const [selectedTradeId, setSelectedTradeId] = useState<string>("");
  const [topic, setTopic] = useState("");
  const [equipment, setEquipment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedTrade = operationalTrades.find((t) => String(t.id) === selectedTradeId) ?? null;
  const tradeSlug = selectedTrade?.slug ?? "";
  const terminology = getTradeTerminology(tradeSlug || "motorcycle-mechanics");

  const recognition = useSpeechRecognition({
    languageCode: selectedLanguageCode,
    tradeSlug: tradeSlug || "motorcycle-mechanics",
    checkpointKey: "new-recording-initial-problem",
  });

  const handleTradeChange = (nextTradeId: string) => {
    setSelectedTradeId(nextTradeId);
    const chosen = operationalTrades.find((t) => String(t.id) === nextTradeId);
    if (chosen) {
      setSelectedTradeSlug(chosen.slug);
    }
  };

  const handleStartInterview = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (masterName.trim().length < 2) {
      setError("Please enter the Master Name (at least 2 characters) before starting.");
      return;
    }

    if (!selectedTrade) {
      setError("Please select a trade before starting the interview.");
      return;
    }

    if (topic.trim().length < 3) {
      setError("Please enter a concise guide/issue title (at least 3 characters).");
      return;
    }

    const finalizedTranscript = await recognition.finalizeTranscript();
    const problemText = (finalizedTranscript || recognition.getLatestTranscript()).trim();
    if (problemText.length < 5) {
      setError("Please provide an initial problem description before starting the interview.");
      return;
    }
    if (!recognition.isConfirmed) {
      setError("Please confirm the initial problem transcript statement before continuing.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiClient.createInterview({
        worker_id: authUser?.worker_id ?? activeWorker?.id,
        master_name: masterName.trim(),
        trade_id: selectedTrade.id,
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
      recognition.clearTranscript();
      setSelectedTradeSlug(selectedTrade.slug);
      setActiveSessionId(created.id);
      setNotification(
        `Started ${selectedTrade.name} interview #${created.id} for ${masterName.trim()}.`
      );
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
      eyebrow="Stage 01 · Worker Capture"
      subtitle="Enter the Master name and select any trade to launch its trade-specific adaptive interview."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Master", to: "/master" },
        { label: "New Recording" },
      ]}
    >
      <ElectricalSafetyAlert
        texts={[topic, equipment, recognition.finalTranscript]}
        isElectrician={terminology.isElectrician}
        tradeSlug={tradeSlug}
      />

      <form onSubmit={handleStartInterview} noValidate className="kr-paper space-y-6 p-6 sm:p-7">
        <div className="border-b border-[#e2e0d6] pb-4">
          <TealLabel>Session Setup</TealLabel>
          <h2 className="kr-h2 mt-2 !text-2xl sm:!text-3xl">
            Master Identity, Trade &amp; Problem Statement
          </h2>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900"
          >
            {error}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="rec-master-name" className="block text-xs font-medium text-[#10292d]">
              Master Name *
            </label>
            <input
              id="rec-master-name"
              type="text"
              required
              value={masterName}
              onChange={(e) => setMasterName(e.target.value)}
              placeholder="Enter Master worker's name"
              className="kr-input mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="rec-trade" className="block text-xs font-medium text-[#10292d]">
              Select Trade *
            </label>
            <select
              id="rec-trade"
              required
              value={selectedTradeId}
              onChange={(e) => handleTradeChange(e.target.value)}
              className="kr-input mt-1.5"
            >
              <option value="">Select a trade...</option>
              {operationalTrades.map((trade) => (
                <option key={trade.id} value={String(trade.id)}>
                  {trade.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rec-lang" className="block text-xs font-medium text-[#10292d]">
              Interview Language *
            </label>
            <select
              id="rec-lang"
              value={selectedLanguageCode}
              onChange={(e) => setSelectedLanguageCode(e.target.value)}
              className="kr-input mt-1.5"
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
            <label htmlFor="rec-topic" className="block text-xs font-medium text-[#10292d]">
              Repair / Troubleshooting Topic *
            </label>
            <input
              id="rec-topic"
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                selectedTrade
                  ? terminology.topicPlaceholder
                  : "Enter the task, repair, or troubleshooting topic"
              }
              className="kr-input mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="rec-equipment" className="block text-xs font-medium text-[#10292d]">
              {selectedTrade ? terminology.equipmentLabel : "Equipment, Material, or Component"}
            </label>
            <input
              id="rec-equipment"
              type="text"
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              placeholder={
                selectedTrade
                  ? terminology.equipmentPlaceholder
                  : "Specify machine, circuit, wood, pipe, or metal detail"
              }
              className="kr-input mt-1.5"
            />
          </div>
        </div>

        <SpeechRecognitionPanel
          title={`${selectedTrade ? terminology.problemLabel : "Initial Problem Statement"} — Voice Capture & Typed Fallback`}
          recognition={recognition}
          tradeSlug={tradeSlug || "motorcycle-mechanics"}
          placeholder="Describe what the worker observes first before opening tools..."
          confirmLabel="I confirm this initial problem transcript accurately reflects the worker's description."
        />

        <div className="flex flex-wrap gap-3 border-t border-[#e2e0d6] pt-4">
          <button type="submit" disabled={submitting} className="kr-btn kr-btn-dark">
            {submitting ? "Starting Interview..." : "Start Interview"}
          </button>
        </div>
      </form>
    </AppShell>
  );
}
