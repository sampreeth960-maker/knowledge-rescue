import { gsap } from "gsap";
import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient, ApprenticeQueryRecord, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { OriginBadge } from "../components/StatusBadges";
import { PointerGlowCard, TealLabel } from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology } from "../utils/tradeTerminology";

export function ApprenticeDashboardPage() {
  const navigate = useNavigate();
  const {
    authUser,
    round2DemoAccess,
    enterDemoRole,
    trades,
    activeTrade,
    selectedTradeSlug,
    setSelectedTradeSlug,
  } = useAppContext();
  const terminology = getTradeTerminology(selectedTradeSlug);

  const [question, setQuestion] = useState("");
  const [approvedGuides, setApprovedGuides] = useState<KnowledgeGuide[]>([]);
  const [recentQueries, setRecentQueries] = useState<ApprenticeQueryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
    Promise.all([
      apiClient.getApprenticeGuides(),
      apiClient.getApprenticeQueries({ limit: 8 }),
    ])
      .then(([guides, queries]) => {
        if (!mounted) return;
        setApprovedGuides(guides);
        setRecentQueries(queries);
        setError(null);
      })
      .catch((err) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Failed to load apprentice guides.");
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleAskSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    navigate(`/apprentice/assistant?q=${encodeURIComponent(q)}`);
  };

  return (
    <AppShell
      title="Apprentice Learning Home"
      eyebrow="Approved Learning Companion"
      subtitle="Access exclusively approved workshop knowledge guides and verified troubleshooting guidance."
      breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Apprentice Dashboard" }]}
    >
      <div ref={dashRef} className="space-y-6">
      <div
        role="note"
        className={`rounded-2xl border p-4 text-sm ${terminology.isElectrician
          ? "border-[#8c7b33]/50 bg-[#fcfaf2] text-[#10292d]"
          : "border-[#2f7d57]/30 bg-white text-[#10292d]"
          }`}
      >
        <strong className={terminology.isElectrician ? "text-[#8c7b33]" : "text-[#2f7d57]"}>
          {terminology.displayName} Safety Reminder:
        </strong>{" "}
        {terminology.apprenticeSafetyBanner}
      </div>

      {/* Deep Teal Hero Companion Ask Panel */}
      <section data-kr-dash className="kr-deep p-6 sm:p-8">
        <div className="relative z-10 space-y-4">
          <TealLabel dark>Grounded Apprentice Companion</TealLabel>
          <h2 className="kr-h2 !text-2xl !text-[#eef2ec] sm:!text-3xl">
            Search or Ask a Question
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[#93aaa6] sm:text-sm">
            Responses are grounded strictly in approved guides. If no approved guide matches, the
            assistant refuses rather than guessing.
          </p>

          <form onSubmit={handleAskSubmit} className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="apprentice-ask-input" className="sr-only">
              Ask a workshop question
            </label>
            <input
              id="apprentice-ask-input"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about a fault symptom, tool check, or isolation step..."
              className="kr-input flex-1 !rounded-full !border-white/15 !bg-white !px-5"
            />
            <button type="submit" className="kr-btn kr-btn-lilac shrink-0">
              Ask Assistant
            </button>
          </form>

          <div className="flex flex-wrap gap-2 pt-1">
            {terminology.suggestedQuickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => navigate(`/apprentice/assistant?q=${encodeURIComponent(q)}`)}
                className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-[#eef2ec] transition hover:bg-white/15"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="kr-paper p-5">
        <h2 className="text-base font-medium tracking-tight text-[#10292d]">
          Trade / Category Navigation
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {trades
            .filter((t) => t.is_active)
            .map((trade) => (
              <button
                key={trade.id}
                type="button"
                onClick={() => setSelectedTradeSlug(trade.slug)}
                className={`kr-btn !min-h-[34px] !px-4 text-xs ${activeTrade?.id === trade.id ? "kr-btn-dark" : "kr-btn-ghost"
                  }`}
              >
                {trade.name}
              </button>
            ))}
          <Link to="/library" className="kr-btn kr-btn-lilac !min-h-[34px] !px-4 text-xs">
            Open Full Approved Library
          </Link>
        </div>
      </section>

      {error && !authUser && error.toLowerCase().includes("sign-in") ? (
        <PointerGlowCard data-kr-dash className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <TealLabel>{round2DemoAccess ? "Apprentice View" : "Apprentice Sign In"}</TealLabel>
              <p className="mt-1.5 text-sm text-[#10292d]">
                {round2DemoAccess
                  ? "Select Apprentice View in the top navigation to browse approved workshop guides."
                  : "Sign in with an apprentice account at Sign In to access approved workshop guides."}
              </p>
            </div>
            {round2DemoAccess ? (
              <button
                type="button"
                onClick={() => void enterDemoRole("apprentice")}
                className="kr-btn kr-btn-dark"
              >
                Open Apprentice View
              </button>
            ) : (
              <Link to="/login?next=%2Fapprentice" className="kr-btn kr-btn-dark">
                Sign In
              </Link>
            )}
          </div>
        </PointerGlowCard>
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </div>
      ) : null}

      <div data-kr-dash className="grid gap-6 lg:grid-cols-12">
        <section className="kr-paper p-6 lg:col-span-7">
          <h2 className="text-lg font-medium tracking-tight text-[#10292d]">
            Approved Guide Recommendations ({approvedGuides.length})
          </h2>
          {loading ? (
            <p className="mt-3 text-sm text-[#66726f]">Loading approved guides...</p>
          ) : approvedGuides.length === 0 ? (
            <div className="mt-4 space-y-3 text-sm text-[#66726f]">
              <p>
                No knowledge guides available yet. Only approved, non-demonstration guides appear
                here.
              </p>
              <Link
                to="/library"
                className="kr-btn kr-btn-ghost !min-h-[34px] !px-4 text-xs"
              >
                Explore Approved Guides
              </Link>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#e2e0d6] rounded-xl border border-[#e2e0d6]">
              {approvedGuides.map((guide) => (
                <article key={guide.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/master/guide/${guide.id}`}
                      className="text-base font-medium text-[#10292d] hover:text-[#8c7b33] hover:underline"
                    >
                      {guide.title}
                    </Link>
                    <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#66726f]">{guide.summary}</p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#66726f]">
                    <span>
                      {guide.trade_name} · Approved Rev {guide.approved_revision_number}
                    </span>
                    <Link
                      to={`/pdf/${guide.id}`}
                      className="font-medium text-[#0f3238] hover:underline"
                    >
                      A4 Reference
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="kr-paper p-6 lg:col-span-5">
          <h2 className="text-lg font-medium tracking-tight text-[#10292d]">
            Recent Learning Activity
          </h2>
          {recentQueries.length === 0 ? (
            <div className="mt-4 space-y-3 text-sm text-[#66726f]">
              <p>No questions asked yet.</p>
              <Link
                to="/apprentice/assistant"
                className="kr-btn kr-btn-lilac !min-h-[34px] !px-4 text-xs"
              >
                Open Assistant
              </Link>
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5 text-xs">
              {recentQueries.map((item) => (
                <li key={item.id} className="kr-paper-soft p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium text-[#10292d]">&ldquo;{item.query_text}&rdquo;</div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${item.is_refusal || item.matched_guide_id === null
                        ? "bg-[#8c7b33]/15 text-[#8c7b33]"
                        : "bg-[#2f7d57]/12 text-[#2f7d57]"
                        }`}
                    >
                      {item.is_refusal || item.matched_guide_id === null
                        ? "Refused"
                        : "Approved Match"}
                    </span>
                  </div>
                  <div className="mt-1 text-[#66726f]">{item.response_summary}</div>
                  {item.matched_guide_id !== null && (
                    <Link
                      to={`/master/guide/${item.matched_guide_id}`}
                      className="mt-1.5 inline-block font-medium text-[#0f3238] hover:underline"
                    >
                      Open Matched Guide →
                    </Link>
                  )}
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
