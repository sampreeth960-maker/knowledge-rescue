import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiClient, InterviewQAEntry, InterviewSession } from "../api/client";
import { AppShell } from "../components/AppShell";
import { TealLabel } from "../components/TealPrimitives";
import { SpeechSynthesisControls } from "../components/VoiceControls";
import { useAppContext } from "../context/AppContext";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";

export function TranscriptReviewPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { activeSessionId, trades, voiceSettings, selectedLanguageCode, setNotification } =
    useAppContext();

  const paramId = Number(searchParams.get("sessionId") || 0);
  const sessionId = paramId || activeSessionId;

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<InterviewQAEntry | null>(null);
  const [editValue, setEditValue] = useState("");
  const [generating, setGenerating] = useState(false);

  const synthesis = useSpeechSynthesis({
    languageCode: session?.language_code ?? selectedLanguageCode,
    rate: voiceSettings.masterSpeed,
    pitch: voiceSettings.masterPitch,
    preferredVoiceURI: voiceSettings.preferredVoiceURI,
  });

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    const load = async () => {
      try {
        let targetId = sessionId;
        if (!targetId) {
          const sessions = await apiClient.getInterviews();
          targetId = sessions[0]?.id ?? null;
        }
        if (!targetId) {
          if (mounted) {
            setSession(null);
            setLoading(false);
          }
          return;
        }
        const data = await apiClient.getInterview(targetId);
        if (mounted) setSession(data);
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Failed to load transcript.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [sessionId]);

  const handleSaveAnswerEdit = async () => {
    if (!session || !editingEntry || !editValue.trim()) return;
    try {
      const updated = await apiClient.updateInterviewQA(session.id, editingEntry.id, {
        answer_text: editValue.trim(),
      });
      setSession(updated);
      setEditingEntry(null);
      setNotification("Saved edited answer. Original worker phrasing remains preserved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save edit.");
    }
  };

  const handleGenerateGuide = async () => {
    if (!session) return;
    setGenerating(true);
    setError(null);
    try {
      const guide = await apiClient.generateGuideFromInterview(session.id);
      setNotification(`Created draft knowledge guide "${guide.title}" from transcript.`);
      navigate(`/master/guide/${guide.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate guide.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <AppShell
      title="Transcript Review"
      eyebrow="Stage 02 · Provenance Review"
      subtitle="Verify worker answers and language metadata before generating a structured draft guide."
      breadcrumbs={[
        { label: "Master", to: "/master" },
        { label: "Interview", to: "/master/interview" },
        { label: "Transcript Review" },
      ]}
    >
      {loading && (
        <div className="kr-paper p-6 text-sm text-[#66726f]">Loading transcript...</div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </div>
      )}

      {!loading && !session && (
        <div className="kr-paper p-6 text-sm text-[#66726f]">
          No interview session found.{" "}
          <Link to="/master/record" className="font-medium text-[#0f3238] underline">
            Start a new recording
          </Link>
          .
        </div>
      )}

      {session && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <section className="kr-paper p-6">
              <TealLabel>Provenance Log</TealLabel>
              <h2 className="kr-h2 mt-2 !text-2xl">
                Individual Answers (Original Statements Preserved)
              </h2>
              <div className="mt-4 space-y-3.5">
                {session.qa_entries.map((entry) => (
                  <div key={entry.id} className="kr-paper-soft p-4 text-sm">
                    <div className="font-medium text-[#8c7b33]">
                      Q{entry.sequence_no}: {entry.question_text}
                    </div>
                    {editingEntry?.id === entry.id ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={3}
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="kr-input"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSaveAnswerEdit()}
                            className="kr-btn kr-btn-dark !min-h-[32px] !px-3.5 text-xs"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEntry(null)}
                            className="kr-btn kr-btn-ghost !min-h-[32px] !px-3.5 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-start justify-between gap-3">
                        <p className="text-[#10292d]">{entry.answer_text}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEntry(entry);
                            setEditValue(entry.answer_text);
                          }}
                          className="shrink-0 text-xs font-medium text-[#0f3238] hover:underline"
                        >
                          Edit Answer
                        </button>
                      </div>
                    )}

                    {entry.original_answer_text &&
                      entry.original_answer_text !== entry.answer_text && (
                        <div className="mt-2 rounded-xl border border-[#e2e0d6] bg-white p-2.5 text-xs text-[#66726f]">
                          <strong>Original worker statement:</strong> {entry.original_answer_text}
                        </div>
                      )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-4 lg:col-span-5">
            <section className="kr-paper p-5">
              <h2 className="text-base font-medium tracking-tight text-[#10292d]">
                Interview Metadata
              </h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between border-b border-[#e2e0d6] pb-1.5">
                  <dt className="text-[#66726f]">Session ID</dt>
                  <dd className="kr-tabular font-medium text-[#10292d]">#{session.id}</dd>
                </div>
                <div className="flex justify-between border-b border-[#e2e0d6] pb-1.5">
                  <dt className="text-[#66726f]">Master Name</dt>
                  <dd className="font-medium text-[#10292d]">
                    {session.master_name?.trim() || "Workshop Master"}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-[#e2e0d6] pb-1.5">
                  <dt className="text-[#66726f]">Trade</dt>
                  <dd className="font-medium text-[#10292d]">
                    {session.trade_name ??
                      trades.find((t) => t.id === session.trade_id)?.name ??
                      `Trade #${session.trade_id}`}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-[#e2e0d6] pb-1.5">
                  <dt className="text-[#66726f]">Interview Date</dt>
                  <dd className="font-medium text-[#10292d]">
                    {new Date(session.started_at).toLocaleDateString()}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-[#e2e0d6] pb-1.5">
                  <dt className="text-[#66726f]">Language</dt>
                  <dd className="font-medium text-[#10292d]">
                    {session.language_code.toUpperCase()}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-[#e2e0d6] pb-1.5">
                  <dt className="text-[#66726f]">Capture Mode</dt>
                  <dd className="font-medium text-[#10292d]">{session.capture_mode}</dd>
                </div>
                <div className="flex justify-between border-b border-[#e2e0d6] pb-1.5">
                  <dt className="text-[#66726f]">Transcript Engine</dt>
                  <dd className="font-medium text-[#10292d]">
                    {session.transcript?.engine_used ?? "deterministic_local"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#66726f]">Word Count</dt>
                  <dd className="kr-tabular font-medium text-[#10292d]">
                    {session.transcript?.word_count ?? 0}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerateGuide()}
                  className="kr-btn kr-btn-dark w-full"
                >
                  {generating ? "Generating Draft Guide..." : "Continue to Guide Generation"}
                </button>
                <Link
                  to={`/master/interview?sessionId=${session.id}`}
                  className="kr-btn kr-btn-ghost w-full"
                >
                  Return to Interview &amp; Edit Responses
                </Link>
              </div>
            </section>

            <section className="kr-paper p-5">
              <h3 className="text-sm font-medium text-[#10292d]">Raw Transcript Snapshot</h3>
              <div className="mt-2.5">
                <SpeechSynthesisControls
                  personality="master"
                  synthesis={synthesis}
                  textToSpeak={session.transcript?.raw_text || ""}
                  speakLabel="Listen to Transcript"
                />
              </div>
              <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#e2e0d6] bg-[#faf9f6] p-3 text-xs text-[#10292d]">
                {session.transcript?.raw_text || "No transcript text yet."}
              </pre>
            </section>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
