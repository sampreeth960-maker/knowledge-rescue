import { FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiClient, ApprenticeQueryRecord, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { ElectricalSafetyAlert, OriginBadge } from "../components/StatusBadges";
import {
  SpeechRecognitionPanel,
  SpeechSynthesisControls,
} from "../components/VoiceControls";
import { useAppContext } from "../context/AppContext";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { getTradeTerminology } from "../utils/tradeTerminology";

export function ApprenticeAssistantPage() {
  const [searchParams] = useSearchParams();
  const {
    activeTrade,
    activeWorker,
    selectedLanguageCode,
    selectedTradeSlug,
    voiceSettings,
  } = useAppContext();
  const terminology = getTradeTerminology(selectedTradeSlug);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queryRecord, setQueryRecord] = useState<ApprenticeQueryRecord | null>(null);
  const [matchedGuide, setMatchedGuide] = useState<KnowledgeGuide | null>(null);
  const [approvedGuides, setApprovedGuides] = useState<KnowledgeGuide[]>([]);

  const synthesis = useSpeechSynthesis({
    languageCode: selectedLanguageCode,
    rate: voiceSettings.apprenticeSpeed,
    pitch: voiceSettings.apprenticePitch,
    preferredVoiceURI: voiceSettings.preferredVoiceURI,
  });

  const recognition = useSpeechRecognition({
    languageCode: selectedLanguageCode,
    initialText: searchParams.get("q") ?? "",
    onBeforeStart: synthesis.stop,
  });

  useEffect(() => {
    void apiClient
      .getApprenticeGuides()
      .then((list) => setApprovedGuides(list))
      .catch(() => {
        // handled cleanly via main submit error if backend unavailable
      });
  }, []);

  const runQuery = async (textToAsk: string) => {
    const cleaned = textToAsk.trim();
    if (cleaned.length < 2) {
      setError("Please enter or dictate a question (at least 2 characters).");
      return;
    }

    if (recognition.status === "listening") {
      recognition.stop();
    }

    setSubmitting(true);
    setError(null);
    setMatchedGuide(null);
    try {
      const record = await apiClient.submitApprenticeQuery({
        apprentice_worker_id: activeWorker?.id ?? null,
        trade_id: activeTrade?.id ?? null,
        language_code: selectedLanguageCode,
        query_text: cleaned,
      });
      setQueryRecord(record);

      if (record.matched_guide_id !== null) {
        const guide = await apiClient.getApprenticeGuide(record.matched_guide_id);
        setMatchedGuide(guide);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process apprentice question.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runQuery(recognition.finalTranscript);
  };

  const activeRev = matchedGuide?.approved_revision ?? matchedGuide?.latest_revision ?? null;

  const spokenResponseText = queryRecord
    ? matchedGuide && activeRev
      ? `${matchedGuide.title}. ${activeRev.problem_description || matchedGuide.summary}. Safety warnings: ${
          activeRev.safety_warnings.join(". ") || "Follow standard isolation and PPE precautions."
        }. Steps: ${activeRev.steps.map((s) => `Step ${s.step_number}: ${s.instruction}`).join(". ")}`
      : queryRecord.response_summary
    : "";

  return (
    <AppShell
      title="Apprentice Question Assistant"
      subtitle="Voice and text questions are answered strictly from approved knowledge guides. Unmatched questions receive an explicit safety refusal."
      breadcrumbs={[
        { label: "Apprentice", to: "/apprentice" },
        { label: "Assistant" },
      ]}
    >
      <ElectricalSafetyAlert
        texts={[recognition.finalTranscript, ...(activeRev?.safety_warnings ?? [])]}
        isElectrician={terminology.isElectrician}
      />

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              {error}
            </div>
          )}

          <SpeechRecognitionPanel
            title={`Ask a ${terminology.displayName} Question (Voice or Typed Fallback)`}
            recognition={recognition}
            placeholder="Speak or type: clutch slip burning smell uphill, or RCCB trips on wet socket..."
            showConfirmCheckbox={false}
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || !recognition.finalTranscript.trim()}
              className="rounded-lg bg-[#172536] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90 disabled:opacity-50"
            >
              {submitting ? "Searching Approved Guides..." : "Ask Grounded Question"}
            </button>
          </div>
        </form>

        <div className="mt-4">
          <div className="text-xs font-semibold text-[#777B80]">Suggested Questions:</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {terminology.suggestedQuickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  recognition.updateTranscript(q);
                  void runQuery(q);
                }}
                className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3 py-1.5 text-xs font-medium text-[#172536] hover:border-[#416B8A]"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      {queryRecord && (
        <section className="space-y-4 rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <SpeechSynthesisControls
            personality="apprentice"
            synthesis={synthesis}
            textToSpeak={spokenResponseText}
            speakLabel="Speak Response"
          />

          {matchedGuide && activeRev ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#374B39]">
                    Grounded in Approved Guide
                  </span>
                  <h2 className="mt-1 font-heading text-xl font-bold text-[#172536]">
                    {matchedGuide.title}
                  </h2>
                </div>
                <OriginBadge originType={matchedGuide.origin_type} isDemo={matchedGuide.is_demo} />
              </div>

              <p className="text-sm text-[#172536]">{activeRev.problem_description || matchedGuide.summary}</p>

              <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <div className="font-heading text-xs font-bold uppercase text-amber-900">
                  Safety Warnings
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {activeRev.safety_warnings.length > 0 ? (
                    activeRev.safety_warnings.map((w, i) => <li key={i}>{w}</li>)
                  ) : (
                    <li>Follow standard workshop isolation and PPE precautions.</li>
                  )}
                </ul>
              </div>

              <div>
                <h3 className="font-heading text-sm font-bold text-[#172536]">
                  Approved Steps
                </h3>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-[#172536]">
                  {activeRev.steps.map((s) => (
                    <li key={s.step_number}>{s.instruction}</li>
                  ))}
                </ol>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5DF] pt-3 text-xs text-[#777B80]">
                <span>
                  Attribution: {matchedGuide.author_name ?? "Senior Technician"} · Approved Rev{" "}
                  {matchedGuide.approved_revision_number}
                </span>
                <Link
                  to={`/master/guide/${matchedGuide.id}`}
                  className="font-semibold text-[#416B8A] hover:underline"
                >
                  Open Full Guide →
                </Link>
              </div>
            </>
          ) : (
            <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-5">
              <div className="font-heading text-base font-bold text-amber-950">
                Explicit Refusal — No Approved {terminology.displayName} Guide Found
              </div>
              <p className="mt-1.5 text-sm text-amber-900">{queryRecord.response_summary}</p>
            </div>
          )}
        </section>
      )}

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <h2 className="font-heading text-base font-bold text-[#172536]">
          Related Approved Guides ({approvedGuides.length})
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {approvedGuides.map((g) => (
            <Link
              key={g.id}
              to={`/master/guide/${g.id}`}
              className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3.5 text-sm hover:border-[#416B8A]"
            >
              <div className="font-semibold text-[#172536]">{g.title}</div>
              <div className="mt-0.5 text-xs text-[#777B80]">{g.trade_name}</div>
            </Link>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
