import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient, InterviewSession, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { GuideStatusBadge, OriginBadge } from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";

export function MasterDashboardPage() {
  const navigate = useNavigate();
  const { activeWorker, activeTrade, setActiveSessionId } = useAppContext();
  const [guides, setGuides] = useState<KnowledgeGuide[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([apiClient.getGuides(), apiClient.getInterviews()])
      .then(([guideList, sessionList]) => {
        if (!mounted) return;
        setGuides(guideList);
        setSessions(sessionList);
        setLoadError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load dashboard data.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const totalGuides = guides.length;
  const approvedGuides = guides.filter((g) => g.status === "approved").length;
  const pendingGuides = guides.filter((g) => g.status === "pending_review").length;
  const latestInProgress = sessions.find(
    (s) => s.status === "in_progress" || s.status === "paused"
  );

  return (
    <AppShell
      title="Master Workbench"
      subtitle="Capture diagnostic experience, review pending guides, and maintain verified workshop knowledge."
      breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Master Dashboard" }]}
    >
      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#416B8A]">
              Welcome back · {activeTrade?.name ?? "Motorcycle Mechanics"}
            </div>
            <h2 className="mt-1 font-heading text-xl font-bold text-[#172536]">
              {activeWorker ? activeWorker.full_name : "Master Technician"}
            </h2>
            <p className="mt-1 text-sm text-[#777B80]">
              {activeWorker?.specialization ||
                "Ready to record a new repair procedure or review submitted drafts."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/master/record"
              className="rounded-lg bg-[#172536] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90"
            >
              Create New Interview
            </Link>
            {latestInProgress && (
              <button
                type="button"
                onClick={() => {
                  setActiveSessionId(latestInProgress.id);
                  navigate(`/master/interview?sessionId=${latestInProgress.id}`);
                }}
                className="rounded-lg border border-[#416B8A] bg-white px-4 py-2.5 text-sm font-semibold text-[#416B8A] hover:bg-[#F7F6F2]"
              >
                Resume Interview (#{latestInProgress.id})
              </button>
            )}
            <Link
              to="/library"
              className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-4 py-2.5 text-sm font-semibold text-[#172536] hover:bg-[#E7E5DF]/60"
            >
              Open Knowledge Library
            </Link>
          </div>
        </div>
      </section>

      {loadError && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {loadError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          to="/library"
          className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm transition hover:border-[#416B8A]"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-[#777B80]">
            Total Knowledge Guides
          </div>
          <div className="mt-2 font-heading text-3xl font-bold text-[#172536]">
            {loading ? "…" : totalGuides}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#416B8A]">
            View all in library →
          </div>
        </Link>

        <Link
          to="/library?status=approved"
          className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm transition hover:border-[#416B8A]"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-[#777B80]">
            Approved Guides
          </div>
          <div className="mt-2 font-heading text-3xl font-bold text-[#374B39]">
            {loading ? "…" : approvedGuides}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#416B8A]">
            Filter approved guides →
          </div>
        </Link>

        <Link
          to="/library?status=pending_review"
          className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm transition hover:border-[#416B8A]"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-[#777B80]">
            Pending Review Guides
          </div>
          <div className="mt-2 font-heading text-3xl font-bold text-[#416B8A]">
            {loading ? "…" : pendingGuides}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#416B8A]">
            Open review queue →
          </div>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-bold text-[#172536]">
              Recent Interviews
            </h2>
            <Link to="/master/record" className="text-xs font-semibold text-[#416B8A] hover:underline">
              + New capture
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-sm text-[#777B80]">Loading interview sessions...</p>
          ) : sessions.length === 0 ? (
            <p className="mt-4 text-sm text-[#777B80]">
              No interview sessions recorded yet. Start your first capture to build a guide.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {sessions.slice(0, 5).map((session) => (
                <li
                  key={session.id}
                  className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#172536]">{session.topic}</span>
                    <span className="rounded bg-white px-2 py-0.5 text-xs font-medium text-[#777B80]">
                      {session.status}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#777B80]">
                    {session.equipment_or_vehicle || "Equipment not specified"} ·{" "}
                    {session.qa_entries.length} captured Q&amp;A · Lang: {session.language_code.toUpperCase()}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(session.id);
                        navigate(`/master/interview?sessionId=${session.id}`);
                      }}
                      className="rounded border border-[#416B8A] bg-white px-2.5 py-1 text-xs font-semibold text-[#416B8A] hover:bg-[#416B8A]/10"
                    >
                      {session.status === "in_progress" || session.status === "paused"
                        ? "Resume Interview"
                        : "Open Interview"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(session.id);
                        navigate(`/master/transcript?sessionId=${session.id}`);
                      }}
                      className="rounded border border-[#E7E5DF] bg-white px-2.5 py-1 text-xs font-semibold text-[#172536] hover:bg-slate-50"
                    >
                      Review Transcript
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-bold text-[#172536]">
              Recent Knowledge Guides
            </h2>
            <Link to="/library" className="text-xs font-semibold text-[#416B8A] hover:underline">
              All guides →
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-sm text-[#777B80]">Loading guides...</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {guides.slice(0, 5).map((guide) => (
                <li
                  key={guide.id}
                  className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/master/guide/${guide.id}`}
                      className="font-semibold text-[#172536] hover:text-[#416B8A] hover:underline"
                    >
                      {guide.title}
                    </Link>
                    <div className="flex items-center gap-1.5">
                      <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
                      <GuideStatusBadge status={guide.status} />
                    </div>
                  </div>
                  <div className="mt-1 text-xs text-[#777B80]">
                    {guide.trade_name ?? "Trade"} · Rev {guide.current_revision_number}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
