import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiClient, InterviewQAEntry, InterviewSession } from "../api/client";
import { AppShell } from "../components/AppShell";
import { ElectricalSafetyAlert } from "../components/StatusBadges";
import { TealLabel } from "../components/TealPrimitives";
import {
  SpeechRecognitionPanel,
  SpeechSynthesisControls,
} from "../components/VoiceControls";
import { useAppContext } from "../context/AppContext";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { getTradeTerminology } from "../utils/tradeTerminology";

export function InterviewPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    activeSessionId,
    setActiveSessionId,
    trades,
    workers,
    activeTrade,
    voiceSettings,
    selectedLanguageCode,
    setNotification,
  } = useAppContext();

  const paramId = Number(searchParams.get("sessionId") || 0);
  const resolvedSessionId = paramId || activeSessionId;

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingTurnRef = useRef(false);

  const [editingQaId, setEditingQaId] = useState<number | null>(null);
  const [editingAnswer, setEditingAnswer] = useState("");

  const activeLangCode = session?.language_code ?? selectedLanguageCode;
  const earlySessionTrade = trades.find((t) => t.id === session?.trade_id);
  const activeTradeSlug =
    session?.adaptive_state?.trade_slug ??
    session?.trade_slug ??
    earlySessionTrade?.slug ??
    activeTrade?.slug;

  const synthesis = useSpeechSynthesis({
    languageCode: activeLangCode,
    rate: voiceSettings.masterSpeed,
    pitch: voiceSettings.masterPitch,
    preferredVoiceURI: voiceSettings.preferredVoiceURI,
  });

  const recognition = useSpeechRecognition({
    languageCode: activeLangCode,
    tradeSlug: activeTradeSlug,
    checkpointKey: session ? `interview-${session.id}` : undefined,
    onBeforeStart: synthesis.stop,
  });

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    const load = async () => {
      try {
        let targetId = resolvedSessionId;
        if (!targetId) {
          const all = await apiClient.getInterviews();
          targetId = all[0]?.id ?? null;
        }
        if (!targetId) {
          if (mounted) {
            setSession(null);
            setLoading(false);
          }
          return;
        }
        const data = await apiClient.getInterview(targetId);
        if (mounted) {
          setSession(data);
          setActiveSessionId(data.id);
          setError(null);
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Unable to load interview session.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [resolvedSessionId, setActiveSessionId]);

  if (loading) {
    return (
      <AppShell
        title="Adaptive Structured Interview"
        breadcrumbs={[{ label: "Master", to: "/master" }, { label: "Interview" }]}
      >
        <div className="kr-paper p-6 text-sm text-[#66726f]">
          Loading interview session...
        </div>
      </AppShell>
    );
  }

  if (!session) {
    return (
      <AppShell
        title="Adaptive Structured Interview"
        breadcrumbs={[{ label: "Master", to: "/master" }, { label: "Interview" }]}
      >
        <div className="kr-paper p-6">
          <h2 className="kr-h2 !text-2xl">No Active Interview Session</h2>
          <p className="mt-1.5 text-sm text-[#66726f]">
            Start a new knowledge recording first to capture answers and generate a transcript.
          </p>
          <Link to="/master/record" className="kr-btn kr-btn-dark mt-4">
            Start New Recording
          </Link>
        </div>
      </AppShell>
    );
  }

  const adaptive = session.adaptive_state;
  const fallbackPrompt =
    session.suggested_prompts[session.qa_entries.length] ??
    "All core questions are covered. Add any final verification notes or finish to review the transcript.";

  const nextQuestion = adaptive?.next_question ?? null;
  const currentQuestionKey = nextQuestion?.question_key ?? "additional_note";
  const currentQuestionText = nextQuestion?.question_text ?? fallbackPrompt;
  const progressPct = adaptive?.completion_percent ?? 0;

  const sessionTrade = trades.find((t) => t.id === session.trade_id);
  const tradeSlug =
    adaptive?.trade_slug ?? session.trade_slug ?? sessionTrade?.slug ?? activeTrade?.slug ?? "motorcycle-mechanics";
  const isElectrician = tradeSlug === "electrical-work";
  const terminology = getTradeTerminology(tradeSlug);
  const sessionWorker = workers.find((w) => w.id === session.worker_id);
  const sessionMasterDisplay =
    (session.master_name ?? "").trim() ||
    (sessionWorker && !sessionWorker.is_demo ? sessionWorker.full_name : "");

  const isPaused = session.status === "paused";
  const isCompleted = session.status === "completed";

  const submitTurn = async (
    text: string,
    statusTag: "answered" | "skipped" | "unknown" | "not_applicable"
  ) => {
    if (submittingTurnRef.current) return;
    const finalizedTranscript =
      statusTag === "answered" ? await recognition.finalizeTranscript() : "";
    const resolvedText =
      statusTag === "answered"
        ? (finalizedTranscript || recognition.getLatestTranscript()).trim() || text.trim()
        : text;
    if (statusTag === "answered" && !resolvedText) return;
    submittingTurnRef.current = true;
    setError(null);
    setSubmitting(true);
    try {
      const updated = await apiClient.appendInterviewQA(session.id, {
        question_key: currentQuestionKey,
        question_text: currentQuestionText,
        answer_text: resolvedText,
        status_tag: statusTag,
        is_skipped: statusTag === "skipped",
        duration_seconds: recognition.elapsedSeconds > 0 ? recognition.elapsedSeconds : undefined,
      });
      const persisted = updated.qa_entries?.some(
        (entry) => entry.question_key === currentQuestionKey
      );
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
        console.debug("[KR-Interview] submitTurn persisted", {
          sessionId: session.id,
          questionKey: currentQuestionKey,
          submittedLength: resolvedText.length,
          persisted: Boolean(persisted),
        });
      }
      setSession(updated);
      recognition.clearTranscript();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save answer.");
    } finally {
      submittingTurnRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (entry: InterviewQAEntry) => {
    if (!editingAnswer.trim()) return;
    setSubmitting(true);
    try {
      const updated = await apiClient.updateInterviewQA(session.id, entry.id, {
        answer_text: editingAnswer.trim(),
      });
      setSession(updated);
      setEditingQaId(null);
      setNotification("Updated answer while preserving original worker statement and adaptive state.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update answer.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePauseOrResume = async () => {
    synthesis.stop();
    if (recognition.status === "listening") {
      recognition.stop();
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = isPaused
        ? await apiClient.resumeInterview(session.id)
        : await apiClient.pauseInterview(session.id);
      setSession(updated);
      setNotification(
        isPaused
          ? `Resumed interview session #${session.id} without repeating answered questions.`
          : `Paused interview session #${session.id}. Progress and extracted facts are saved.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to change session state.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishToTranscript = async () => {
    synthesis.stop();
    if (recognition.status === "listening") {
      recognition.stop();
    }
    setSubmitting(true);
    try {
      if (session.status !== "completed") {
        await apiClient.completeInterview(session.id);
      }
      navigate(`/master/transcript?sessionId=${session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to finalize interview.");
    } finally {
      setSubmitting(false);
    }
  };

  const knownEntries = Object.entries(adaptive?.known_facts ?? {});
  const confidenceScores = adaptive?.confidence_scores ?? {};

  return (
    <AppShell
      title={session.topic}
      subtitle={`${terminology.equipmentLabel}: ${session.equipment_or_vehicle || "Not provided"}`}
      breadcrumbs={[
        { label: "Master", to: "/master" },
        { label: "New Recording", to: "/master/record" },
        { label: "Adaptive Interview" },
      ]}
    >
      <div className="kr-paper flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs text-[#10292d]">
        <div>
          <strong>
            Deterministic Adaptive Interview Engine ({session.trade_name ?? sessionTrade?.name ?? terminology.displayName}):
          </strong>{" "}
          Trade-isolated question bank tracks captured facts, follow-ups, gaps, and conflicts locally.
          <span className="ml-2 text-[#8c7b33]">
            {sessionMasterDisplay && (
              <>
                Master: <strong>{sessionMasterDisplay}</strong> ·{" "}
              </>
            )}
            Session Trade (Locked):{" "}
            <strong>{session.trade_name ?? sessionTrade?.name ?? terminology.displayName}</strong> ·{" "}
            <Link to="/master/record" className="underline hover:text-[#10292d]">
              Switch trade in new interview
            </Link>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-3 py-1 font-medium text-[#10292d]">
            Status: {session.status}
          </span>
          {!isCompleted && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handlePauseOrResume()}
              className="kr-btn kr-btn-lilac !min-h-[34px] !px-3.5 text-xs"
            >
              {isPaused ? "Resume Interview" : "Pause Interview"}
            </button>
          )}
        </div>
      </div>

      {adaptive?.safety_alert.level === "critical" ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-red-400 bg-red-50 p-4 text-sm text-red-950"
        >
          <div className="font-mono text-xs font-bold uppercase tracking-wider text-red-900">
            Immediate {isElectrician ? "Electrical" : terminology.displayName} Safety Warning (
            {adaptive.safety_alert.hazards_detected.join(", ")})
          </div>
          <p className="mt-1">{adaptive.safety_alert.warning_message}</p>
        </div>
      ) : (
        <ElectricalSafetyAlert
          texts={[
            session.topic,
            session.initial_problem,
            ...session.qa_entries.map((q) => q.answer_text),
          ]}
          isElectrician={isElectrician}
          tradeSlug={tradeSlug}
        />
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900"
        >
          {error}
        </div>
      )}

      {isPaused && (
        <div
          role="status"
          className="rounded-2xl border border-[#8c7b33]/40 bg-[#fcfaf2] p-4 text-sm text-[#10292d]"
        >
          <strong>Interview Paused:</strong> All extracted facts, unknown fields, and answers are
          saved in SQLite. Click <strong>Resume Interview</strong> above or submit your next answer
          to continue cleanly from where you left off.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="kr-paper space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66726f]">
              <TealLabel>
                {nextQuestion
                  ? `Adaptive Focus: ${nextQuestion.label} (${nextQuestion.reason.replace(/_/g, " ")})`
                  : "Core Knowledge Complete"}
              </TealLabel>
              <span className="kr-tabular font-mono text-[11px] font-medium text-[#10292d]">
                {progressPct}% required facts covered
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#f5f4ee]">
              <div
                className="h-full rounded-full bg-[#0f3238] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {adaptive?.interview_sufficient ? (
              <div className="rounded-xl border border-[#2f7d57]/30 bg-[#2f7d57]/10 p-4 text-sm text-[#10292d]">
                <strong>Sufficient Information Collected:</strong> All required {terminology.displayName}{" "}
                fields are covered with no unresolved conflicts or ambiguities. You can proceed to
                Transcript Review or add optional notes below.
              </div>
            ) : null}

            <h2 className="kr-h2 !text-2xl sm:!text-[28px]">{currentQuestionText}</h2>

            {nextQuestion &&
              (nextQuestion.category ||
                nextQuestion.importance_level ||
                nextQuestion.safety_classification) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {nextQuestion.category && (
                    <span className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-2.5 py-0.5 font-medium text-[#0f3238]">
                      Category: {nextQuestion.category}
                    </span>
                  )}
                  {nextQuestion.importance_level && (
                    <span className="rounded-full border border-[#8c7b33]/40 bg-[#fcfaf2] px-2.5 py-0.5 font-medium text-[#8c7b33]">
                      Importance: {nextQuestion.importance_level}
                    </span>
                  )}
                  {nextQuestion.safety_classification && (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-medium ${nextQuestion.safety_classification === "Hazardous" ||
                        nextQuestion.safety_classification === "Expert-only"
                        ? "border-red-300 bg-red-50 text-red-900"
                        : "border-[#e2e0d6] bg-[#faf9f6] text-[#66726f]"
                        }`}
                    >
                      Safety: {nextQuestion.safety_classification}
                    </span>
                  )}
                </div>
              )}

            {nextQuestion?.question_intent && (
              <p className="text-xs text-[#66726f]">
                <strong>Why this matters:</strong> {nextQuestion.question_intent}
              </p>
            )}

            <SpeechSynthesisControls
              personality="master"
              synthesis={synthesis}
              textToSpeak={currentQuestionText}
              speakLabel="Speak Question"
            />

            <SpeechRecognitionPanel
              title="Worker Answer Capture (Microphone or Typed Fallback)"
              recognition={recognition}
              tradeSlug={tradeSlug}
              placeholder="Speak into microphone or type the master worker's response..."
              showConfirmCheckbox={false}
            />

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={submitting || isCompleted || !recognition.finalTranscript.trim()}
                onClick={() =>
                  void submitTurn(recognition.getLatestTranscript().trim(), "answered")
                }
                className="kr-btn kr-btn-dark"
              >
                Confirm Answer &amp; Next
              </button>
              <button
                type="button"
                disabled={submitting || isCompleted}
                onClick={() => void submitTurn("Skipped during interview", "skipped")}
                className="kr-btn kr-btn-ghost !min-h-[38px] !px-4 text-xs"
              >
                Skip Question
              </button>
              <button
                type="button"
                disabled={submitting || isCompleted}
                onClick={() =>
                  void submitTurn("I don't know / did not observe this", "unknown")
                }
                className="kr-btn kr-btn-ghost !min-h-[38px] !px-4 text-xs"
              >
                &quot;I don&apos;t know&quot;
              </button>
              <button
                type="button"
                disabled={submitting || isCompleted}
                onClick={() =>
                  void submitTurn("Not applicable for this case", "not_applicable")
                }
                className="kr-btn kr-btn-ghost !min-h-[38px] !px-4 text-xs"
              >
                Not Applicable
              </button>
            </div>
            {adaptive?.safety_disclaimer && (
              <p className="border-t border-[#e2e0d6] pt-3 text-[11px] leading-relaxed text-[#66726f]">
                {adaptive.safety_disclaimer}
              </p>
            )}
          </section>

          <section className="kr-paper p-6">
            <h3 className="text-base font-medium tracking-tight text-[#10292d]">
              Interview History &amp; Answer Corrections ({session.qa_entries.length})
            </h3>
            {session.qa_entries.length === 0 ? (
              <p className="mt-2 text-sm text-[#66726f]">No answers recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {session.qa_entries.map((entry) => (
                  <div key={entry.id} className="kr-paper-soft p-4 text-sm">
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#8c7b33]">
                      <span>
                        Q{entry.sequence_no}: {entry.question_text}
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] text-[#66726f]">
                        {entry.status_tag}
                      </span>
                    </div>

                    {editingQaId === entry.id ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={editingAnswer}
                          onChange={(e) => setEditingAnswer(e.target.value)}
                          className="kr-input"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(entry)}
                            className="kr-btn kr-btn-dark !min-h-[32px] !px-3.5 text-xs"
                          >
                            Save Correction
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingQaId(null)}
                            className="kr-btn kr-btn-ghost !min-h-[32px] !px-3.5 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1.5 space-y-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-[#10292d]">{entry.answer_text}</p>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQaId(entry.id);
                              setEditingAnswer(entry.answer_text);
                            }}
                            className="shrink-0 text-xs font-medium text-[#0f3238] hover:underline"
                          >
                            Edit
                          </button>
                        </div>
                        {entry.original_answer_text &&
                          entry.original_answer_text !== entry.answer_text && (
                            <div className="text-xs text-[#66726f]">
                              Original statement: {entry.original_answer_text}
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:col-span-5">
          {adaptive && adaptive.conflicting_facts.length > 0 && (
            <section
              role="alert"
              className="rounded-2xl border border-[#8c7b33]/50 bg-[#fcfaf2] p-5"
            >
              <h3 className="text-sm font-semibold text-[#8c7b33]">
                Conflicting Information ({adaptive.conflicting_facts.length})
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-[#10292d]">
                {adaptive.conflicting_facts.map((c, idx) => (
                  <li key={idx}>• {c.summary}</li>
                ))}
              </ul>
            </section>
          )}

          {adaptive && adaptive.unclear_facts.length > 0 && (
            <section className="kr-paper p-5">
              <h3 className="text-sm font-semibold text-[#10292d]">
                Unclear / Ambiguous Information ({adaptive.unclear_facts.length})
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-[#66726f]">
                {adaptive.unclear_facts.map((u, idx) => (
                  <li key={idx}>
                    <strong className="text-[#10292d]">{u.field.replace(/_/g, " ")}:</strong>{" "}
                    {u.reason}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="kr-paper p-5">
            <h3 className="text-base font-medium tracking-tight text-[#10292d]">
              Captured Facts ({knownEntries.length})
            </h3>
            {knownEntries.length === 0 ? (
              <p className="mt-2 text-xs text-[#66726f]">No structured facts extracted yet.</p>
            ) : (
              <dl className="mt-3 space-y-2 text-xs">
                {knownEntries.map(([key, val]) => (
                  <div key={key} className="kr-paper-soft px-3 py-2">
                    <dt className="flex items-center justify-between font-medium text-[#0f3238]">
                      <span>{key.replace(/_/g, " ")}</span>
                      <span className="kr-tabular text-[11px] text-[#66726f]">
                        conf {Math.round((confidenceScores[key] ?? 0.8) * 100)}%
                      </span>
                    </dt>
                    <dd className="mt-0.5 text-[#10292d]">
                      {Array.isArray(val) ? val.join("; ") : String(val)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className="kr-paper p-5">
            <h3 className="text-base font-medium tracking-tight text-[#10292d]">
              Missing Information ({adaptive?.missing_facts.length ?? 0})
            </h3>
            {!adaptive || adaptive.missing_facts.length === 0 ? (
              <p className="mt-2 text-xs text-[#2f7d57]">
                All required &amp; optional fields addressed.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {adaptive.missing_facts.map((field) => (
                  <span
                    key={field}
                    className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-2.5 py-0.5 text-[11px] text-[#66726f]"
                  >
                    {field.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            )}

            {adaptive && adaptive.unknown_fields.length > 0 && (
              <div className="mt-3 text-xs text-[#66726f]">
                <strong className="text-[#10292d]">Marked &ldquo;I don&apos;t know&rdquo;:</strong>{" "}
                {adaptive.unknown_fields.map((f) => f.replace(/_/g, " ")).join(", ")}
              </div>
            )}

            {adaptive && (adaptive.not_applicable_fields?.length ?? 0) > 0 && (
              <div className="mt-2 text-xs text-[#66726f]">
                <strong className="text-[#10292d]">Marked Not Applicable:</strong>{" "}
                {(adaptive.not_applicable_fields ?? []).map((f) => f.replace(/_/g, " ")).join(", ")}
              </div>
            )}

            {adaptive?.completeness_assessment && (
              <div className="mt-4 border-t border-[#e2e0d6] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#0f3238]">
                    12-Point Documentation Coverage
                  </h4>
                  <span className="kr-tabular text-[11px] text-[#66726f]">
                    {adaptive.completeness_assessment.provided_count}/
                    {adaptive.completeness_assessment.dimensions.length} captured
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#66726f]">
                  {adaptive.completeness_assessment.completeness_note}
                </p>
                <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                  {adaptive.completeness_assessment.dimensions.map((dim) => {
                    const badgeColor =
                      dim.status === "provided"
                        ? "border-[#2f7d57]/30 bg-[#2f7d57]/10 text-[#10292d]"
                        : dim.status === "requires_expert_verification"
                          ? "border-red-300 bg-red-50 text-red-900"
                          : dim.status === "conflicting" || dim.status === "uncertain"
                            ? "border-[#8c7b33]/40 bg-[#fcfaf2] text-[#8c7b33]"
                            : "border-[#e2e0d6] bg-[#faf9f6] text-[#66726f]";
                    return (
                      <div
                        key={dim.key}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${badgeColor}`}
                        title={dim.summary}
                      >
                        <div className="font-medium">{dim.label}</div>
                        <div className="opacity-85">{dim.status.replace(/_/g, " ")}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleFinishToTranscript()}
              className="kr-btn kr-btn-dark mt-5 w-full"
            >
              Finish &amp; Review Transcript
            </button>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
