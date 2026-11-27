import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiClient, InterviewQAEntry, InterviewSession } from "../api/client";
import { AppShell } from "../components/AppShell";
import { SpeechSynthesisControls } from "../components/VoiceControls";
import { useAppContext } from "../context/AppContext";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";

export function TranscriptReviewPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { activeSessionId, voiceSettings, selectedLanguageCode, setNotification } = useAppContext();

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
      subtitle="Verify worker answers and language metadata before generating a structured draft guide."
      breadcrumbs={[
        { label: "Master", to: "/master" },
        { label: "Interview", to: "/master/interview" },
        { label: "Transcript Review" },
      ]}
    >
      {loading && (
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 text-sm text-[#777B80]">
          Loading transcript...
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      {!loading && !session && (
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 text-sm text-[#777B80]">
          No interview session found.{" "}
          <Link to="/master/record" className="font-semibold text-[#416B8A] underline">
            Start a new recording
          </Link>
          .
        </div>
      )}

      {session && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
              <h2 className="font-heading text-lg font-bold text-[#172536]">
                Individual Answers (Original Statements Preserved)
              </h2>
              <div className="mt-4 space-y-4">
                {session.qa_entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-4 text-sm"
                  >
                    <div className="font-semibold text-[#416B8A]">
                      Q{entry.sequence_no}: {entry.question_text}
                    </div>
                    {editingEntry?.id === entry.id ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={3}
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="w-full rounded border border-[#E7E5DF] bg-white p-2 text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSaveAnswerEdit()}
                            className="rounded bg-[#172536] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEntry(null)}
                            className="rounded border border-[#E7E5DF] bg-white px-3 py-1 text-xs font-semibold text-[#777B80]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-start justify-between gap-3">
                        <p className="text-[#172536]">{entry.answer_text}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEntry(entry);
                            setEditValue(entry.answer_text);
                          }}
                          className="shrink-0 text-xs font-semibold text-[#416B8A] hover:underline"
                        >
                          Edit Answer
                        </button>
                      </div>
                    )}

                    {entry.original_answer_text &&
                      entry.original_answer_text !== entry.answer_text && (
                        <div className="mt-2 rounded border border-[#E7E5DF] bg-white p-2 text-xs text-[#777B80]">
                          <strong>Original worker statement:</strong> {entry.original_answer_text}
                        </div>
                      )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-4 lg:col-span-5">
            <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
              <h2 className="font-heading text-base font-bold text-[#172536]">
                Interview Metadata
              </h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#777B80]">Session ID</dt>
                  <dd className="font-semibold text-[#172536]">#{session.id}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#777B80]">Language</dt>
                  <dd className="font-semibold text-[#172536]">
                    {session.language_code.toUpperCase()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#777B80]">Capture Mode</dt>
                  <dd className="font-semibold text-[#172536]">{session.capture_mode}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#777B80]">Transcript Engine</dt>
                  <dd className="font-semibold text-[#172536]">
                    {session.transcript?.engine_used ?? "deterministic_local"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#777B80]">Word Count</dt>
                  <dd className="font-semibold text-[#172536]">
                    {session.transcript?.word_count ?? 0}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateGuide()}
                className="mt-5 w-full rounded-lg bg-[#172536] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90 disabled:opacity-50"
              >
                {generating ? "Generating Draft Guide..." : "Continue to Guide Generation"}
              </button>
            </section>

            <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
              <h3 className="font-heading text-sm font-bold text-[#172536]">
                Raw Transcript Snapshot
              </h3>
              <div className="mt-2">
                <SpeechSynthesisControls
                  personality="master"
                  synthesis={synthesis}
                  textToSpeak={session.transcript?.raw_text || ""}
                  speakLabel="Listen to Transcript"
                />
              </div>
              <pre className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#F7F6F2] p-3 text-xs text-[#172536]">
                {session.transcript?.raw_text || "No transcript text yet."}
              </pre>
            </section>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
