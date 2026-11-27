import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiClient, InterviewQAEntry, InterviewSession } from "../api/client";
import { AppShell } from "../components/AppShell";
import { ElectricalSafetyAlert } from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";
import { detectBrowserSpeechCapabilities, speakPromptText } from "../utils/speechSupport";
import { getTradeTerminology } from "../utils/tradeTerminology";

export function InterviewPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { activeSessionId, setActiveSessionId, voiceSettings, setNotification } = useAppContext();

  const paramId = Number(searchParams.get("sessionId") || 0);
  const resolvedSessionId = paramId || activeSessionId;

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answerDraft, setAnswerDraft] = useState("");
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [editingQaId, setEditingQaId] = useState<number | null>(null);
  const [editingAnswer, setEditingAnswer] = useState("");

  const speechCaps = detectBrowserSpeechCapabilities();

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
        title="Structured Interview"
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
        title="Structured Interview"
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

  const prompts = session.suggested_prompts;
  const answeredCount = session.qa_entries.length;
  const currentPrompt =
    prompts[answeredCount] ??
    "Add any final tips, edge cases, or verification checks you want apprentices to remember.";
  const remainingPrompts = prompts.slice(answeredCount + 1);
  const progressPct = Math.min(
    100,
    prompts.length > 0 ? Math.round((answeredCount / prompts.length) * 100) : 100
  );

  const isElectrician = session.trade_id === 2 || session.topic.toLowerCase().includes("rccb");
  const terminology = getTradeTerminology(isElectrician ? "electrical-work" : "motorcycle-mechanics");

  const inferQuestionKey = (promptText: string, index: number) => {
    const lower = promptText.toLowerCase();
    if (lower.includes("symptom") || lower.includes("fault")) return "symptom";
    if (lower.includes("tool") || lower.includes("spanner") || lower.includes("multimeter")) return "tools";
    if (lower.includes("safety") || lower.includes("lockout")) return "safety";
    if (lower.includes("verify") || lower.includes("road-test")) return "verification";
    return `step_${index + 1}`;
  };

  const submitTurn = async (text: string, statusTag: "answered" | "skipped" | "unknown") => {
    setError(null);
    setSubmitting(true);
    try {
      const updated = await apiClient.appendInterviewQA(session.id, {
        question_key: inferQuestionKey(currentPrompt, answeredCount),
        question_text: currentPrompt,
        answer_text: text,
        status_tag: statusTag,
        is_skipped: statusTag === "skipped",
      });
      setSession(updated);
      setAnswerDraft("");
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
      setNotification("Updated answer while preserving original worker statement.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update answer.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishToTranscript = async () => {
    setSubmitting(true);
    try {
      if (session.status === "in_progress") {
        await apiClient.completeInterview(session.id);
      }
      navigate(`/master/transcript?sessionId=${session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to finalize interview.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title={session.topic}
      subtitle={`${terminology.equipmentLabel}: ${session.equipment_or_vehicle || "Not provided"}`}
      breadcrumbs={[
        { label: "Master", to: "/master" },
        { label: "New Recording", to: "/master/record" },
        { label: "Interview" },
      ]}
    >
      <div className="rounded-xl border border-[#416B8A]/30 bg-white px-4 py-3 text-xs text-[#172536]">
        <strong>Basic Structured Interview Flow (Phase 2):</strong> Questions follow the deterministic{" "}
        <code>trade_categories</code> prompt sequence from the backend. Adaptive follow-up intelligence is deferred to Phase 4.
      </div>

      <ElectricalSafetyAlert
        texts={[session.topic, session.initial_problem, ...session.qa_entries.map((q) => q.answer_text)]}
        isElectrician={isElectrician}
      />

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2 text-xs text-[#777B80]">
              <span>
                Question {Math.min(answeredCount + 1, Math.max(prompts.length, 1))} of{" "}
                {Math.max(prompts.length, answeredCount + 1)}
              </span>
              <span>{progressPct}% captured</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#F7F6F2]">
              <div
                className="h-full rounded-full bg-[#416B8A] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <h2 className="mt-5 font-heading text-xl font-bold text-[#172536]">
              {currentPrompt}
            </h2>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const res = speakPromptText(currentPrompt, {
                    langCode: session.language_code,
                    rate: voiceSettings.masterSpeed,
                    pitch: voiceSettings.pitch,
                    voiceURI: voiceSettings.preferredVoiceURI,
                  });
                  setSpeechNotice(
                    res.spoken
                      ? "Replaying question via browser speech synthesis."
                      : res.reason ?? "Speech replay unavailable."
                  );
                }}
                className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3 py-1.5 text-xs font-semibold text-[#172536] hover:bg-[#E7E5DF]/60"
              >
                Repeat Question
              </button>
              <button
                type="button"
                onClick={() =>
                  setSpeechNotice(
                    speechCaps.hasSpeechRecognition
                      ? "Use browser dictation or type the worker's response directly below."
                      : "Browser speech recognition is not active here; typed input fallback is ready."
                  )
                }
                className="rounded-lg border border-[#416B8A] bg-white px-3 py-1.5 text-xs font-semibold text-[#416B8A]"
              >
                Voice Input Status
              </button>
            </div>

            {speechNotice && (
              <p role="status" className="mt-2 text-xs text-[#416B8A]">
                {speechNotice}
              </p>
            )}

            <div className="mt-4">
              <label htmlFor="interview-answer" className="block text-xs font-semibold text-[#172536]">
                Worker Response (Text Fallback / Verified Capture)
              </label>
              <textarea
                id="interview-answer"
                rows={4}
                value={answerDraft}
                onChange={(e) => setAnswerDraft(e.target.value)}
                placeholder="Type or dictate the master worker's explanation..."
                className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={submitting || !answerDraft.trim()}
                onClick={() => void submitTurn(answerDraft.trim(), "answered")}
                className="rounded-lg bg-[#172536] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172536]/90 disabled:opacity-50"
              >
                Save Answer &amp; Next
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitTurn("Skipped during interview", "skipped")}
                className="rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-xs font-semibold text-[#777B80] hover:text-[#172536]"
              >
                Skip Question
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void submitTurn("Worker stated: I don't know / did not observe this", "unknown")
                }
                className="rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-xs font-semibold text-[#777B80] hover:text-[#172536]"
              >
                &quot;I don&apos;t know&quot;
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
            <h3 className="font-heading text-base font-bold text-[#172536]">
              Interview History &amp; Edit Previous Answers ({session.qa_entries.length})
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
                            Save Edit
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
                      <div className="mt-1.5 flex items-start justify-between gap-3">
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
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
            <h3 className="font-heading text-base font-bold text-[#172536]">
              Captured Facts Summary
            </h3>
            <div className="mt-2 text-xs text-[#777B80]">
              Initial problem: {session.initial_problem || "Not provided"}
            </div>
            <ul className="mt-3 space-y-1.5 text-xs text-[#172536]">
              {session.qa_entries
                .filter((e) => e.status_tag === "answered")
                .map((e) => (
                  <li key={e.id} className="rounded bg-[#F7F6F2] px-2.5 py-1.5">
                    <strong>#{e.sequence_no}:</strong> {e.answer_text}
                  </li>
                ))}
            </ul>
          </section>

          <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
            <h3 className="font-heading text-base font-bold text-[#172536]">
              Remaining Prompts ({remainingPrompts.length})
            </h3>
            {remainingPrompts.length === 0 ? (
              <p className="mt-2 text-xs text-[#374B39]">
                All configured prompts have been covered. Ready for transcript review.
              </p>
            ) : (
              <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs text-[#777B80]">
                {remainingPrompts.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ol>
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
