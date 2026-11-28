import { FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  apiClient,
  ApprenticeAnswerSource,
  ApprenticeQueryRecord,
  KnowledgeGuide,
} from "../api/client";
import { AppShell } from "../components/AppShell";
import { ElectricalSafetyAlert, OriginBadge } from "../components/StatusBadges";
import { TealLabel } from "../components/TealPrimitives";
import {
  SpeechRecognitionPanel,
  SpeechSynthesisControls,
} from "../components/VoiceControls";
import { useAppContext } from "../context/AppContext";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { getTradeTerminology, TRADE_METADATA_LABELS } from "../utils/tradeTerminology";

function buildSpokenAnswerText(
  record: ApprenticeQueryRecord,
  fallbackGuide: KnowledgeGuide | null
): string {
  const sa = record.structured_answer;
  if (sa) {
    if (sa.is_refusal) {
      return [sa.electrical_safety_warning, sa.refusal_message, sa.language_note]
        .filter(Boolean)
        .join(" ");
    }
    const primary = sa.sources[0];
    const safetyPart = sa.electrical_safety_warning
      ? `${sa.electrical_safety_warning} `
      : primary && primary.safety_warnings.length > 0
      ? `Safety precautions: ${primary.safety_warnings.join(". ")}. `
      : "";
    const stepsPart =
      primary && primary.steps.length > 0
        ? `Steps: ${primary.steps.map((s) => `Step ${s.step_number}: ${s.instruction}`).join(". ")}.`
        : "";
    const missingPart =
      sa.missing_details.length > 0
        ? ` Missing information: ${sa.missing_details.join(" ")}`
        : "";
    return `${safetyPart}${sa.direct_answer} ${stepsPart}${missingPart}`.trim();
  }

  const rev = fallbackGuide?.approved_revision ?? fallbackGuide?.latest_revision ?? null;
  if (fallbackGuide && rev) {
    return `${fallbackGuide.title}. ${rev.problem_description || fallbackGuide.summary}. Safety warnings: ${
      rev.safety_warnings.join(". ") || "Follow standard isolation and PPE precautions."
    }. Steps: ${rev.steps.map((s) => `Step ${s.step_number}: ${s.instruction}`).join(". ")}`;
  }
  return record.response_summary;
}

function SourceAttributionCard({ src }: { src: ApprenticeAnswerSource }) {
  return (
    <article className="kr-paper-soft space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#e2e0d6] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#2f7d57]/12 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-[#2f7d57]">
              Approved · Revision #{src.revision_number}
            </span>
            <span className="text-xs text-[#66726f]">{src.trade_name}</span>
            {src.matched_terms.length > 0 && (
              <span className="text-[11px] text-[#8c7b33]">
                Matched: {src.matched_terms.join(", ")}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-lg font-medium tracking-tight text-[#10292d]">{src.title}</h3>
          <p className="mt-0.5 text-xs text-[#66726f]">
            Author: {src.author_name} · Workshop: {src.workshop_name} · Reviewer:{" "}
            {src.reviewer_name || "Qualified Reviewer"}
          </p>
          {src.trade_metadata && Object.keys(src.trade_metadata).length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 text-[11px]">
              {Object.entries(src.trade_metadata).map(([k, v]) => (
                <span
                  key={k}
                  className="rounded-full border border-[#e2e0d6] bg-white px-2.5 py-0.5 text-[#10292d]"
                >
                  <strong>{TRADE_METADATA_LABELS[k] ?? k.replace(/_/g, " ")}:</strong> {String(v)}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            to={`/master/guide/${src.guide_id}`}
            className="kr-btn kr-btn-ghost !min-h-[32px] !px-3.5 text-xs"
          >
            Open Full Guide →
          </Link>
          <Link
            to={`/pdf/${src.guide_id}`}
            className="kr-btn kr-btn-lilac !min-h-[32px] !px-3.5 text-xs"
          >
            A4 PDF
          </Link>
        </div>
      </div>

      <div className="grid gap-3 text-xs sm:grid-cols-2">
        <div className="rounded-xl border border-[#e2e0d6] bg-white p-3.5">
          <div className="font-medium text-[#66726f]">Equipment / System</div>
          <div className="mt-0.5 text-sm text-[#10292d]">
            {src.equipment_details || "Not specified in guide"}
          </div>
        </div>
        <div className="rounded-xl border border-[#e2e0d6] bg-white p-3.5">
          <div className="font-medium text-[#66726f]">Location / Conditions</div>
          <div className="mt-0.5 text-sm text-[#10292d]">
            {[src.circuit_or_location, src.conditions].filter(Boolean).join(" · ") ||
              "Not specified in guide"}
          </div>
        </div>
      </div>

      {src.safety_warnings.length > 0 && (
        <div className="rounded-xl border border-[#8c7b33]/45 bg-[#fcfaf2] p-3.5 text-sm text-[#10292d]">
          <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#8c7b33]">
            Safety Precautions
          </div>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {src.safety_warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[#e2e0d6] bg-white p-3.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#10292d]">
            Diagnostic Observations
          </div>
          {src.diagnostic_observations.length > 0 ? (
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-[#10292d]">
              {src.diagnostic_observations.map((obs, idx) => (
                <li key={idx}>{obs}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-xs text-[#66726f]">
              No separate physical observations recorded.
            </p>
          )}
          {src.diagnostic_history.length > 0 && (
            <div className="mt-2 border-t border-[#e2e0d6] pt-2 text-xs text-[#66726f]">
              <strong>Diagnostic History:</strong> {src.diagnostic_history.join("; ")}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-[#cdc8f6] bg-white p-3.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#1e1a44]">
              Possible Causes (Unconfirmed Hypotheses)
            </div>
            {src.possible_causes.length > 0 ? (
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-[#10292d]">
                {src.possible_causes.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-[#66726f]">None listed separately.</p>
            )}
          </div>

          <div className="rounded-xl border border-[#2f7d57]/30 bg-white p-3.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#2f7d57]">
              Confirmed Findings (Verified Diagnosis)
            </div>
            {src.confirmed_findings.length > 0 ? (
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-[#10292d]">
                {src.confirmed_findings.map((f, idx) => (
                  <li key={idx}>{f}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-[#66726f]">
                Confirmed findings are not recorded in this approved guide.
              </p>
            )}
          </div>
        </div>
      </div>

      {src.tools_required.length > 0 && (
        <div className="rounded-xl border border-[#e2e0d6] bg-white p-3.5 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#10292d]">
            Tools &amp; Test Instruments:{" "}
          </span>
          <span className="text-[#10292d]">{src.tools_required.join(", ")}</span>
        </div>
      )}

      <div className="rounded-xl border border-[#e2e0d6] bg-white p-3.5">
        <div className="text-xs font-semibold uppercase tracking-wide text-[#10292d]">
          Documented Procedure Steps
        </div>
        {src.steps.length > 0 ? (
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-sm text-[#10292d]">
            {src.steps.map((s) => (
              <li key={s.step_number}>
                <span>{s.instruction}</span>
                {s.check_point && (
                  <span className="ml-1.5 text-xs text-[#66726f]">({s.check_point})</span>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-1.5 text-xs text-[#66726f]">
            No step-by-step repair instructions are available for this query.
          </p>
        )}
        {src.verification_notes && (
          <p className="mt-2 border-t border-[#e2e0d6] pt-2 text-xs text-[#2f7d57]">
            <strong>Verification:</strong> {src.verification_notes}
          </p>
        )}
      </div>
    </article>
  );
}

export function ApprenticeAssistantPage() {
  const [searchParams] = useSearchParams();
  const {
    trades,
    activeTrade,
    activeWorker,
    selectedLanguageCode,
    selectedTradeSlug,
    setSelectedTradeSlug,
    voiceSettings,
  } = useAppContext();
  const terminology = getTradeTerminology(selectedTradeSlug);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queryRecord, setQueryRecord] = useState<ApprenticeQueryRecord | null>(null);
  const [matchedGuide, setMatchedGuide] = useState<KnowledgeGuide | null>(null);
  const [history, setHistory] = useState<ApprenticeQueryRecord[]>([]);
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
      .getApprenticeGuides(activeTrade ? { trade_id: activeTrade.id } : undefined)
      .then((list) => setApprovedGuides(list))
      .catch(() => {
        // handled cleanly via main submit error if backend unavailable
      });

    void apiClient
      .getApprenticeQueries({ trade_id: activeTrade?.id, limit: 10 })
      .then((list) => setHistory(list))
      .catch(() => {
        // optional history feed
      });
  }, [activeTrade?.id]);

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
      setHistory((prev) => [record, ...prev.filter((item) => item.id !== record.id)].slice(0, 12));

      if (!record.structured_answer && record.matched_guide_id !== null) {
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
  const structured = queryRecord?.structured_answer ?? null;
  const isRefusal = Boolean(
    queryRecord &&
      (structured
        ? structured.is_refusal
        : queryRecord.is_refusal || queryRecord.matched_guide_id === null)
  );
  const spokenResponseText = queryRecord
    ? buildSpokenAnswerText(queryRecord, matchedGuide)
    : "";

  const extraAlertTexts = [
    recognition.finalTranscript,
    ...(activeRev?.safety_warnings ?? []),
    ...(structured?.sources.flatMap((s) => s.safety_warnings) ?? []),
  ];

  return (
    <AppShell
      title="Apprentice Question Assistant"
      eyebrow="Stage 04 · Grounded Retrieval"
      subtitle="Answers are retrieved deterministically from approved workshop guides only—never from general-purpose AI reasoning, drafts, pending edits, or demo samples."
      breadcrumbs={[
        { label: "Apprentice", to: "/apprentice" },
        { label: "Assistant" },
      ]}
    >
      <div
        role="note"
        className="kr-paper flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs text-[#10292d]"
      >
        <div>
          <strong className="text-[#0f3238]">Stored Workshop Knowledge Only:</strong> Uses local
          deterministic keyword and symptom retrieval over verified approved guides (no external
          LLMs). Conversation history is saved for learning review and never converted into
          unverified guides.
        </div>
        <div className="flex flex-wrap gap-1.5">
          {trades
            .filter((t) => t.is_active)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTradeSlug(t.slug)}
                className={`kr-btn !min-h-[30px] !px-3 text-xs ${
                  activeTrade?.id === t.id ? "kr-btn-dark" : "kr-btn-ghost"
                }`}
              >
                {t.name}
              </button>
            ))}
        </div>
      </div>

      <ElectricalSafetyAlert
        texts={extraAlertTexts}
        isElectrician={terminology.isElectrician}
        tradeSlug={activeTrade?.slug}
      />

      <section className="kr-paper p-6">
        <div className="mb-4">
          <TealLabel>Voice &amp; Text Query</TealLabel>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900"
            >
              {error}
            </div>
          )}

          <SpeechRecognitionPanel
            title={`Ask a ${terminology.displayName} Question (Voice or Typed Fallback)`}
            recognition={recognition}
            tradeSlug={terminology.slug}
            placeholder="Speak or type: clutch slip burning smell uphill, or RCCB trips on wet socket..."
            showConfirmCheckbox={false}
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || !recognition.finalTranscript.trim()}
              className="kr-btn kr-btn-dark"
            >
              {submitting ? "Searching Approved Guides..." : "Ask Grounded Question"}
            </button>
            <span className="font-mono text-[11px] text-[#66726f]">
              Active Language: <strong className="text-[#10292d]">{selectedLanguageCode.toUpperCase()}</strong> ·{" "}
              Approved guides available: <strong className="text-[#10292d]">{approvedGuides.length}</strong>
            </span>
          </div>
        </form>

        <div className="mt-5 border-t border-[#e2e0d6] pt-4">
          <div className="text-xs font-medium text-[#66726f]">Suggested Questions:</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {terminology.suggestedQuickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  recognition.updateTranscript(q);
                  void runQuery(q);
                }}
                className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-3.5 py-1.5 text-left text-xs font-medium text-[#10292d] transition hover:border-[#0f3238]"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      {queryRecord && (
        <section aria-label="Assistant Answer" className="kr-paper space-y-4 p-6">
          <div className="kr-paper-soft flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wide text-[#66726f]">
                Apprentice Question ({queryRecord.language_code.toUpperCase()})
              </div>
              <div className="text-sm font-medium text-[#10292d]">
                &ldquo;{queryRecord.query_text}&rdquo;
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                isRefusal
                  ? "bg-[#8c7b33]/15 text-[#8c7b33]"
                  : "bg-[#2f7d57]/12 text-[#2f7d57]"
              }`}
            >
              {isRefusal ? "No Approved Match" : "Verified Approved Match"}
            </span>
          </div>

          <SpeechSynthesisControls
            personality="apprentice"
            synthesis={synthesis}
            textToSpeak={spokenResponseText}
            speakLabel="Speak Response"
          />

          {structured?.electrical_safety_warning && (
            <div
              role="alert"
              className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-950"
            >
              <div className="font-mono text-xs font-bold uppercase tracking-wider text-red-900">
                Immediate Electrical Hazard &amp; Safety Instruction
              </div>
              <p className="mt-1 font-medium">{structured.electrical_safety_warning}</p>
            </div>
          )}

          {structured?.trade_safety_warning && (
            <div
              role="alert"
              className="rounded-2xl border border-[#8c7b33]/50 bg-[#fcfaf2] p-4 text-sm text-[#10292d]"
            >
              <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#8c7b33]">
                {terminology.safetyHeading}
              </div>
              <p className="mt-1 font-medium">{structured.trade_safety_warning}</p>
            </div>
          )}

          {structured?.language_note && (
            <div className="kr-paper-soft p-3.5 text-xs text-[#10292d]">
              <strong>Language Note:</strong> {structured.language_note}
            </div>
          )}

          {isRefusal ? (
            <div
              role="status"
              className="rounded-2xl border border-[#8c7b33]/40 bg-[#fcfaf2] p-5"
            >
              <div className="text-base font-semibold text-[#8c7b33]">
                Explicit Refusal — No Approved {terminology.displayName} Guide Found
              </div>
              <p className="mt-1.5 text-sm text-[#10292d]">
                {structured?.refusal_message || queryRecord.response_summary}
              </p>
            </div>
          ) : structured ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#2f7d57]/30 bg-[#2f7d57]/5 p-4">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2f7d57]">
                  Grounded Answer
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#10292d]">
                  {structured.direct_answer}
                </p>
                <p className="mt-2 text-[11px] text-[#66726f]">{structured.transparent_notice}</p>
              </div>

              {structured.missing_details.length > 0 && (
                <div className="kr-paper-soft p-3.5 text-xs text-[#10292d]">
                  <strong className="text-[#8c7b33]">Missing / Unrecorded Details:</strong>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#66726f]">
                    {structured.missing_details.map((detail, idx) => (
                      <li key={idx}>{detail}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-4">
                <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
                  Source Guide Attribution ({structured.sources.length})
                </h2>
                {structured.sources.map((src) => (
                  <SourceAttributionCard key={`${src.guide_id}-${src.revision_id}`} src={src} />
                ))}
              </div>
            </div>
          ) : matchedGuide && activeRev ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2f7d57]">
                    Grounded in Approved Guide
                  </span>
                  <h2 className="mt-1 text-xl font-medium tracking-tight text-[#10292d]">
                    {matchedGuide.title}
                  </h2>
                </div>
                <OriginBadge originType={matchedGuide.origin_type} isDemo={matchedGuide.is_demo} />
              </div>

              <p className="text-sm text-[#10292d]">
                {activeRev.problem_description || matchedGuide.summary}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e0d6] pt-3 text-xs text-[#66726f]">
                <span>
                  Attribution: {matchedGuide.author_name ?? "Senior Technician"} · Approved Rev{" "}
                  {matchedGuide.approved_revision_number}
                </span>
                <Link
                  to={`/master/guide/${matchedGuide.id}`}
                  className="font-medium text-[#0f3238] hover:underline"
                >
                  Open Full Guide →
                </Link>
              </div>
            </>
          ) : null}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="kr-paper p-6 lg:col-span-7">
          <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
            Related Approved Guides ({approvedGuides.length})
          </h2>
          {approvedGuides.length === 0 ? (
            <p className="mt-2 text-sm text-[#66726f]">
              No approved guides published for this trade yet. Draft, pending, archived, and demo
              guides are excluded.
            </p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {approvedGuides.map((g) => (
                <div
                  key={g.id}
                  className="kr-paper-soft flex flex-col justify-between p-4 text-sm"
                >
                  <div>
                    <div className="font-medium text-[#10292d]">{g.title}</div>
                    <div className="mt-0.5 text-xs text-[#66726f]">
                      {g.trade_name} · Approved Rev {g.approved_revision_number}
                    </div>
                  </div>
                  <div className="mt-2.5 flex gap-3 text-xs font-medium">
                    <Link
                      to={`/master/guide/${g.id}`}
                      className="text-[#0f3238] hover:underline"
                    >
                      Open Guide
                    </Link>
                    <Link to={`/pdf/${g.id}`} className="text-[#8c7b33] hover:underline">
                      A4 PDF
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="kr-paper p-6 lg:col-span-5">
          <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
            Question History ({history.length})
          </h2>
          <p className="mt-1 text-xs text-[#66726f]">
            Persisted apprentice inquiries. Never treated as verified guide content.
          </p>
          {history.length === 0 ? (
            <p className="mt-3 text-xs text-[#66726f]">No apprentice questions recorded yet.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {history.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setQueryRecord(item);
                      setMatchedGuide(null);
                    }}
                    className="w-full rounded-xl border border-[#e2e0d6] bg-[#faf9f6] p-3 text-left transition hover:border-[#0f3238]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#10292d]">
                        &ldquo;{item.query_text}&rdquo;
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          item.is_refusal || item.matched_guide_id === null
                            ? "bg-[#8c7b33]/15 text-[#8c7b33]"
                            : "bg-[#2f7d57]/12 text-[#2f7d57]"
                        }`}
                      >
                        {item.is_refusal || item.matched_guide_id === null ? "Refused" : "Matched"}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[#66726f]">
                      {item.language_code.toUpperCase()} ·{" "}
                      {item.matched_guide_id !== null
                        ? `Approved Guide #${item.matched_guide_id}`
                        : "Consult experienced worker (no approved match)"}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
