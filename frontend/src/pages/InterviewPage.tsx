import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiClient, InterviewQAEntry, InterviewSession } from "../api/client";
import { AppShell } from "../components/AppShell";
import { ElectricalSafetyAlert } from "../components/StatusBadges";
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

  const [editingQaId, setEditingQaId] = useState<number | null>(null);
  const [editingAnswer, setEditingAnswer] = useState("");

  const activeLangCode = session?.language_code ?? selectedLanguageCode;

  const synthesis = useSpeechSynthesis({
    languageCode: activeLangCode,
    rate: voiceSettings.masterSpeed,
    pitch: voiceSettings.masterPitch,
    preferredVoiceURI: voiceSettings.preferredVoiceURI,
  });

  const recognition = useSpeechRecognition({
    languageCode: activeLangCode,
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
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 text-sm text-[#777B80]">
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
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            No Active Interview Session
          </h2>
          <p className="mt-1 text-sm text-[#777B80]">
            Start a new knowledge recording first to capture answers and generate a transcript.
          </p>
          <Link
            to="/master/record"
            className="mt-4 inline-block rounded-lg bg-[#172536] px-4 py-2 text-sm font-semibold text-white"
          >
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

  const isElectrician =
    adaptive?.trade_slug === "electrical-work" ||
    session.trade_id === 2 ||
    session.topic.toLowerCase().includes("rccb");
  const terminology = getTradeTerminology(isElectrician ? "electrical-work" : "motorcycle-mechanics");

  const isPaused = session.status === "paused";
  const isCompleted = session.status === "completed";

  const submitTurn = async (text: string, statusTag: "answered" | "skipped" | "unknown") => {
    setError(null);
    if (recognition.status === "listening") {
      recognition.stop();
    }
    setSubmitting(true);
    try {
      const updated = await apiClient.appendInterviewQA(session.id, {
        question_key: currentQuestionKey,
        question_text: currentQuestionText,
        answer_text: text,
        status_tag: statusTag,
        is_skipped: statusTag === "skipped",
      });
      setSession(updated);
      recognition.clearTranscript();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save answer.");
    } finally {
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#416B8A]/30 bg-white px-4 py-3 text-xs text-[#172536]">
        <div>
          <strong>Deterministic Adaptive Interview Engine:</strong> Rule-based extraction tracks known,
          missing, unclear, and conflicting facts locally (no cloud LLM API keys required).
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded border border-[#E7E5DF] bg-[#F7F6F2] px-2.5 py-1 font-semibold">
            Status: {session.status}
          </span>
          {!isCompleted && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handlePauseOrResume()}
              className="rounded-lg border border-[#416B8A] bg-white px-3 py-1 font-semibold text-[#416B8A] hover:bg-[#416B8A]/10"
            >
              {isPaused ? "Resume Interview" : "Pause Interview"}
            </button>
          )}
        </div>
      </div>

      {adaptive?.safety_alert.level === "critical" ? (
        <div
          role="alert"
          className="rounded-xl border-2 border-red-400 bg-red-50 p-4 text-sm text-red-950"
        >
          <div className="font-heading text-sm font-bold uppercase tracking-wide text-red-900">
            Immediate Electrical Safety Warning ({adaptive.safety_alert.hazards_detected.join(", ")})
          </div>
          <p className="mt-1">{adaptive.safety_alert.warning_message}</p>
        </div>
      ) : (
        <ElectricalSafetyAlert
          texts={[session.topic, session.initial_problem, ...session.qa_entries.map((q) => q.answer_text)]}
          isElectrician={isElectrician}
        />
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </div>
      )}

      {isPaused && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <strong>Interview Paused:</strong> All extracted facts, unknown fields, and answers are
          saved in SQLite. Click <strong>Resume Interview</strong> above or submit your next answer
          to continue cleanly from where you left off.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="space-y-4 rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#777B80]">
              <span>
                {nextQuestion
                  ? `Adaptive Focus: ${nextQuestion.label} (${nextQuestion.reason.replace(/_/g, " ")})`
                  : "Core Knowledge Complete"}
              </span>
              <span>{progressPct}% required facts covered</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#F7F6F2]">
              <div
                className="h-full rounded-full bg-[#416B8A] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {adaptive?.interview_sufficient ? (
              <div className="rounded-lg border border-[#758777]/40 bg-[#758777]/10 p-4 text-sm text-[#172536]">
                <strong>Sufficient Information Collected:</strong> All required {terminology.displayName}{" "}
                fields are covered with no unresolved conflicts or ambiguities. You can proceed to
                Transcript Review or add optional notes below.
              </div>
            ) : null}

            <h2 className="font-heading text-xl font-bold text-[#172536]">
              {currentQuestionText}
            </h2>

            <SpeechSynthesisControls
              personality="master"
              synthesis={synthesis}
              textToSpeak={currentQuestionText}
              speakLabel="Speak Question"
            />

            <SpeechRecognitionPanel
              title="Worker Answer Capture (Microphone or Typed Fallback)"
              recognition={recognition}
              placeholder="Speak into microphone or type the master worker's response..."
              showConfirmCheckbox={false}
            />

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={submitting || isCompleted || !recognition.finalTranscript.trim()}
                onClick={() => void submitTurn(recognition.finalTranscript.trim(), "answered")}
                className="rounded-lg bg-[#172536] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172536]/90 disabled:opacity-50"
              >
                Confirm Answer &amp; Next
              </button>
              <button
                type="button"
                disabled={submitting || isCompleted}
                onClick={() => void submitTurn("Skipped during interview", "skipped")}
                className="rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-xs font-semibold text-[#777B80] hover:text-[#172536]"
              >
                Skip Question
              </button>
              <button
                type="button"
                disabled={submitting || isCompleted}
                onClick={() =>
                  void submitTurn("I don't know / did not observe this", "unknown")
                }
                className="rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-xs font-semibold text-[#777B80] hover:text-[#172536]"
              >
                &quot;I don&apos;t know&quot;
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
            <h3 className="font-heading text-base font-bold text-[#172536]">
              Interview History &amp; Answer Corrections ({session.qa_entries.length})
            </h3>
            {session.qa_entries.length === 0 ? (
              <p className="mt-2 text-sm text-[#777B80]">No answers recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {session.qa_entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3.5 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#416B8A]">
                      <span>
                        Q{entry.sequence_no}: {entry.question_text}
                      </span>
                      <span className="rounded bg-white px-2 py-0.5 text-[11px] text-[#777B80]">
                        {entry.status_tag}
                      </span>
                    </div>

                    {editingQaId === entry.id ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={editingAnswer}
                          onChange={(e) => setEditingAnswer(e.target.value)}
                          className="w-full rounded border border-[#E7E5DF] bg-white px-2.5 py-1.5 text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(entry)}
                            className="rounded bg-[#172536] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Save Correction
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingQaId(null)}
                            className="rounded border border-[#E7E5DF] bg-white px-3 py-1 text-xs font-semibold text-[#777B80]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1.5 space-y-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-[#172536]">{entry.answer_text}</p>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQaId(entry.id);
                              setEditingAnswer(entry.answer_text);
                            }}
                            className="shrink-0 text-xs font-semibold text-[#416B8A] hover:underline"
                          >
                            Edit
                          </button>
                        </div>
                        {entry.original_answer_text &&
                          entry.original_answer_text !== entry.answer_text && (
                            <div className="text-xs text-[#777B80]">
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
              className="rounded-xl border border-amber-400 bg-amber-50 p-5 shadow-sm"
            >
              <h3 className="font-heading text-sm font-bold text-amber-950">
                Conflicting Information ({adaptive.conflicting_facts.length})
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-amber-900">
                {adaptive.conflicting_facts.map((c, idx) => (
                  <li key={idx}>• {c.summary}</li>
                ))}
              </ul>
            </section>
          )}

          {adaptive && adaptive.unclear_facts.length > 0 && (
            <section className="rounded-xl border border-[#416B8A]/40 bg-white p-5 shadow-sm">
              <h3 className="font-heading text-sm font-bold text-[#172536]">
                Unclear / Ambiguous Information ({adaptive.unclear_facts.length})
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-[#416B8A]">
                {adaptive.unclear_facts.map((u, idx) => (
                  <li key={idx}>
                    <strong>{u.field.replace(/_/g, " ")}:</strong> {u.reason}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
            <h3 className="font-heading text-base font-bold text-[#172536]">
              Captured Facts ({knownEntries.length})
            </h3>
            {knownEntries.length === 0 ? (
              <p className="mt-2 text-xs text-[#777B80]">No structured facts extracted yet.</p>
            ) : (
              <dl className="mt-3 space-y-2 text-xs">
                {knownEntries.map(([key, val]) => (
                  <div key={key} className="rounded bg-[#F7F6F2] px-2.5 py-2">
                    <dt className="flex items-center justify-between font-semibold text-[#416B8A]">
                      <span>{key.replace(/_/g, " ")}</span>
                      <span className="text-[11px] text-[#777B80]">
                        conf {Math.round((confidenceScores[key] ?? 0.8) * 100)}%
                      </span>
                    </dt>
                    <dd className="mt-0.5 text-[#172536]">
                      {Array.isArray(val) ? val.join("; ") : String(val)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
            <h3 className="font-heading text-base font-bold text-[#172536]">
              Missing Information ({adaptive?.missing_facts.length ?? 0})
            </h3>
            {!adaptive || adaptive.missing_facts.length === 0 ? (
              <p className="mt-2 text-xs text-[#374B39]">
                All required &amp; optional fields addressed.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {adaptive.missing_facts.map((field) => (
                  <span
                    key={field}
                    className="rounded border border-[#E7E5DF] bg-[#F7F6F2] px-2 py-0.5 text-[11px] text-[#777B80]"
                  >
                    {field.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            )}

            {adaptive && adaptive.unknown_fields.length > 0 && (
              <div className="mt-3 text-xs text-[#777B80]">
                <strong>Marked &ldquo;I don&apos;t know&rdquo;:</strong>{" "}
                {adaptive.unknown_fields.map((f) => f.replace(/_/g, " ")).join(", ")}
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleFinishToTranscript()}
              className="mt-5 w-full rounded-lg bg-[#172536] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90"
            >
              Finish &amp; Review Transcript
            </button>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
