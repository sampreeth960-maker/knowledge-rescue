import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient, InterviewSession, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { GuideStatusBadge, OriginBadge } from "../components/StatusBadges";
import { PointerGlowCard, TealLabel } from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";

export function MasterDashboardPage() {
  const navigate = useNavigate();
  const { authUser, round2DemoAccess, enterDemoRole, activeWorker, activeTrade, setActiveSessionId } =
    useAppContext();
  const [guides, setGuides] = useState<KnowledgeGuide[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const dashRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = dashRef.current;
    if (!el || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from(el.querySelectorAll("[data-kr-dash]"), {
        y: 12,
        duration: 0.45,
        stagger: 0.06,
        ease: "power2.out",
        clearProps: "transform",
      });
    }, el);
    return () => ctx.revert();
  }, []);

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
  const draftGuides = guides.filter((g) => g.status === "draft").length;
  const latestInProgress = sessions.find(
    (s) => s.status === "in_progress" || s.status === "paused"
  );

  const barSum = Math.max(1, approvedGuides + pendingGuides + draftGuides);
  const pctApproved = totalGuides === 0 ? 34 : Math.round((approvedGuides / barSum) * 100);
  const pctPending = totalGuides === 0 ? 33 : Math.round((pendingGuides / barSum) * 100);
  const pctDraft = Math.max(0, 100 - pctApproved - pctPending);

  return (
    <AppShell
      title="Master Workbench"
      eyebrow="Capture & Verification Workspace"
      subtitle="Capture diagnostic experience, review pending guides, and maintain verified workshop knowledge."
      breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Master Dashboard" }]}
    >
      <div ref={dashRef} className="space-y-6">
        {/* Deep Teal Hero Banner matching Teal Treasury */}
        <section data-kr-dash className="kr-deep p-6 sm:p-8">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-5">
            <div className="space-y-1.5">
              <TealLabel dark>
                Master Workbench · {activeTrade?.name ?? "All Five Trades"}
              </TealLabel>
              <h2 className="kr-h2 mt-2 !text-2xl !text-[#eef2ec] sm:!text-3xl">
                {activeWorker && !activeWorker.is_demo && !round2DemoAccess
                  ? activeWorker.full_name
                  : "Master Knowledge Capture"}
              </h2>
              <p className="max-w-xl text-sm text-[#93aaa6]">
                {activeWorker && !activeWorker.is_demo && activeWorker.specialization
                  ? activeWorker.specialization
                  : "Document practical experience across all five trades or review submitted workshop guides."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link to="/master/record" className="kr-btn kr-btn-lilac">
                Create New Interview
              </Link>
              {latestInProgress && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSessionId(latestInProgress.id);
                    navigate(`/master/interview?sessionId=${latestInProgress.id}`);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/25 bg-white/10 px-5 text-sm font-medium text-[#eef2ec] transition hover:bg-white/20"
                >
                  Resume Interview (#{latestInProgress.id})
                </button>
              )}
              <Link
                to="/library"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/20 px-4 text-sm font-medium text-[#eef2ec] transition hover:bg-white/10"
              >
                Open Knowledge Library
              </Link>
            </div>
          </div>
        </section>

        {loadError && !authUser && loadError.toLowerCase().includes("sign-in") ? (
          <PointerGlowCard data-kr-dash className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <TealLabel>{round2DemoAccess ? "Master View" : "Session Required"}</TealLabel>
                <p className="mt-1.5 text-sm text-[#10292d]">
                  {round2DemoAccess
                    ? "Select Master View in the top navigation to load interviews and workshop guides."
                    : "Sign in with an authorized Master or Reviewer PIN to load interviews and workshop guides."}
                </p>
              </div>
              {round2DemoAccess ? (
                <button
                  type="button"
                  onClick={() => void enterDemoRole("master")}
                  className="kr-btn kr-btn-dark"
                >
                  Open Master View
                </button>
              ) : (
                <Link to="/login?next=%2Fmaster" className="kr-btn kr-btn-dark">
                  Sign In to Workbench
                </Link>
              )}
            </div>
          </PointerGlowCard>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
          >
            {loadError}
          </div>
        ) : null}

        {/* Teal Treasury Proportional Bar & Three Metric Cards */}
        <div data-kr-dash className="kr-paper p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66726f]">
            <span className="font-medium text-[#10292d]">Knowledge Pipeline Breakdown</span>
            <div className="flex flex-wrap gap-4 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0f3238]" /> Approved ({approvedGuides})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#a8963f]" /> Pending Review ({pendingGuides})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#a9a2ee]" /> Draft ({draftGuides})
              </span>
            </div>
          </div>
          <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-[#f5f4ee]">
            <div style={{ width: `${pctApproved}%` }} className="bg-[#0f3238] transition-all" />
            <div style={{ width: `${pctPending}%` }} className="bg-[#a8963f] transition-all" />
            <div style={{ width: `${pctDraft}%` }} className="bg-[#a9a2ee] transition-all" />
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <Link
              to="/library"
              className="kr-paper-soft p-4 transition hover:border-[#0f3238]/40"
            >
              <div className="text-xs font-medium text-[#66726f]">Total Knowledge Guides</div>
              <div className="kr-tabular mt-1.5 text-3xl font-medium tracking-tight text-[#10292d]">
                {loading ? "…" : totalGuides}
              </div>
              <div className="mt-2 text-xs font-medium text-[#0f3238]">View all in library →</div>
            </Link>

            <Link
              to="/library?status=approved"
              className="kr-paper-soft p-4 transition hover:border-[#0f3238]/40"
            >
              <div className="text-xs font-medium text-[#66726f]">Approved Guides</div>
              <div className="kr-tabular mt-1.5 text-3xl font-medium tracking-tight text-[#2f7d57]">
                {loading ? "…" : approvedGuides}
              </div>
              <div className="mt-2 text-xs font-medium text-[#0f3238]">
                Filter approved guides →
              </div>
            </Link>

            <Link
              to="/library?status=pending_review"
              className="kr-paper-soft p-4 transition hover:border-[#0f3238]/40"
            >
              <div className="text-xs font-medium text-[#66726f]">Pending Review Guides</div>
              <div className="kr-tabular mt-1.5 text-3xl font-medium tracking-tight text-[#8c7b33]">
                {loading ? "…" : pendingGuides}
              </div>
              <div className="mt-2 text-xs font-medium text-[#0f3238]">Open review queue →</div>
            </Link>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="kr-paper p-6">
            <div className="flex items-center justify-between border-b border-[#e2e0d6] pb-3.5">
              <h2 className="text-lg font-medium tracking-tight text-[#10292d]">
                Recent Interviews
              </h2>
              <Link
                to="/master/record"
                className="text-xs font-medium text-[#0f3238] hover:underline"
              >
                + New capture
              </Link>
            </div>
            {loading ? (
              <p className="mt-4 text-sm text-[#66726f]">Loading interview sessions...</p>
            ) : sessions.length === 0 ? (
              <div className="mt-5 space-y-3 text-sm text-[#66726f]">
                <p>No interviews recorded yet.</p>
                <Link
                  to="/master/record"
                  className="kr-btn kr-btn-ghost !min-h-[36px] !px-4 text-xs"
                >
                  Start Interview
                </Link>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-[#e2e0d6] rounded-xl border border-[#e2e0d6]">
                {sessions.slice(0, 5).map((session) => (
                  <li key={session.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[#10292d]">{session.topic}</span>
                      <span className="rounded-full bg-[#f5f4ee] px-2.5 py-0.5 text-xs font-medium text-[#66726f]">
                        {session.status}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#66726f]">
                      {session.master_name?.trim() ? `Master: ${session.master_name.trim()} · ` : ""}
                      {session.trade_name ? `${session.trade_name} · ` : ""}
                      {session.equipment_or_vehicle || "Equipment not specified"} ·{" "}
                      {session.qa_entries.length} captured Q&amp;A · Lang:{" "}
                      {session.language_code.toUpperCase()}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(session.id);
                          navigate(`/master/interview?sessionId=${session.id}`);
                        }}
                        className="kr-btn kr-btn-lilac !min-h-[32px] !px-3.5 text-xs"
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
                        className="kr-btn kr-btn-ghost !min-h-[32px] !px-3.5 text-xs"
                      >
                        Review Transcript
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="kr-paper p-6">
            <div className="flex items-center justify-between border-b border-[#e2e0d6] pb-3.5">
              <h2 className="text-lg font-medium tracking-tight text-[#10292d]">
                Recent Knowledge Guides
              </h2>
              <Link to="/library" className="text-xs font-medium text-[#0f3238] hover:underline">
                All guides →
              </Link>
            </div>
            {loading ? (
              <p className="mt-4 text-sm text-[#66726f]">Loading guides...</p>
            ) : guides.length === 0 ? (
              <div className="mt-5 space-y-3 text-sm text-[#66726f]">
                <p>No knowledge guides available yet.</p>
                <Link
                  to="/master/record"
                  className="kr-btn kr-btn-ghost !min-h-[36px] !px-4 text-xs"
                >
                  Start Interview to Create a Guide
                </Link>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-[#e2e0d6] rounded-xl border border-[#e2e0d6]">
                {guides.slice(0, 5).map((guide) => (
                  <li key={guide.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`/master/guide/${guide.id}`}
                        className="font-medium text-[#10292d] hover:text-[#8c7b33] hover:underline"
                      >
                        {guide.title}
                      </Link>
                      <div className="flex items-center gap-1.5">
                        <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
                        <GuideStatusBadge status={guide.status} />
                      </div>
                    </div>
                    <div className="mt-1 text-xs text-[#66726f]">
                      {guide.trade_name ?? "Trade"} · Rev {guide.current_revision_number}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
