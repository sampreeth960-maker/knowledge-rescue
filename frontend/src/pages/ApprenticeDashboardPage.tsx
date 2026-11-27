import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient, ApprenticeQueryRecord, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { OriginBadge } from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology } from "../utils/tradeTerminology";

export function ApprenticeDashboardPage() {
  const navigate = useNavigate();
  const { trades, activeTrade, selectedTradeSlug, setSelectedTradeSlug } = useAppContext();
  const terminology = getTradeTerminology(selectedTradeSlug);

  const [question, setQuestion] = useState("");
  const [approvedGuides, setApprovedGuides] = useState<KnowledgeGuide[]>([]);
  const [recentQueries, setRecentQueries] = useState<ApprenticeQueryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      subtitle="Access exclusively approved workshop knowledge guides and verified troubleshooting guidance."
      breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Apprentice Dashboard" }]}
    >
      <div
        role="note"
        className={`rounded-xl border p-4 text-sm ${
          terminology.isElectrician
            ? "border-amber-400 bg-amber-50 text-amber-950"
            : "border-[#758777]/40 bg-white text-[#172536]"
        }`}
      >
        <strong>{terminology.displayName} Safety Reminder:</strong>{" "}
        {terminology.apprenticeSafetyBanner}
      </div>

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <h2 className="font-heading text-lg font-bold text-[#172536]">
          Search or Ask a Question
        </h2>
        <p className="mt-1 text-xs text-[#777B80]">
          Responses are grounded strictly in approved guides. If no approved guide matches, the
          assistant refuses rather than guessing.
        </p>
        <form onSubmit={handleAskSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="apprentice-ask-input" className="sr-only">
            Ask a workshop question
          </label>
          <input
            id="apprentice-ask-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about a fault symptom, tool check, or isolation step..."
            className="flex-1 rounded-lg border border-[#E7E5DF] px-4 py-2.5 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#172536] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90"
          >
            Ask Assistant
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          {terminology.suggestedQuickQuestions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => navigate(`/apprentice/assistant?q=${encodeURIComponent(q)}`)}
              className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3 py-1.5 text-xs font-medium text-[#172536] hover:border-[#416B8A]"
            >
              {q}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
        <h2 className="font-heading text-base font-bold text-[#172536]">
          Trade / Category Navigation
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {trades
            .filter((t) => t.slug === "motorcycle-mechanics" || t.slug === "electrical-work")
            .map((trade) => (
              <button
                key={trade.id}
                type="button"
                onClick={() => setSelectedTradeSlug(trade.slug)}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  activeTrade?.id === trade.id
                    ? "bg-[#172536] text-white"
                    : "border border-[#E7E5DF] bg-[#F7F6F2] text-[#172536]"
                }`}
              >
                {trade.name}
              </button>
            ))}
          <Link
            to="/library"
            className="rounded-lg border border-[#416B8A] px-4 py-2 text-xs font-semibold text-[#416B8A]"
          >
            Open Full Approved Library
          </Link>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            Approved Guide Recommendations ({approvedGuides.length})
          </h2>
          {loading ? (
            <p className="mt-3 text-sm text-[#777B80]">Loading approved guides...</p>
          ) : approvedGuides.length === 0 ? (
            <p className="mt-3 text-sm text-[#777B80]">
              No verified approved guides are published yet. Demonstration, draft, and
              pending-review guides are excluded from apprentice knowledge.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {approvedGuides.map((guide) => (
                <article
                  key={guide.id}
                  className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/master/guide/${guide.id}`}
                      className="font-heading text-base font-bold text-[#172536] hover:text-[#416B8A] hover:underline"
                    >
                      {guide.title}
                    </Link>
                    <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
                  </div>
                  <p className="mt-1 text-xs text-[#777B80]">{guide.summary}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#777B80]">
                    <span>
                      {guide.trade_name} · Approved Rev {guide.approved_revision_number}
                    </span>
                    <Link
                      to={`/pdf/${guide.id}`}
                      className="font-semibold text-[#416B8A] hover:underline"
                    >
                      A4 Reference
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            Recent Learning Activity
          </h2>
          {recentQueries.length === 0 ? (
            <p className="mt-3 text-sm text-[#777B80]">
              No apprentice questions logged yet. Ask the assistant to start learning history.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5 text-xs">
              {recentQueries.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-[#172536]">&ldquo;{item.query_text}&rdquo;</div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        item.is_refusal || item.matched_guide_id === null
                          ? "bg-amber-100 text-amber-900"
                          : "bg-[#758777]/20 text-[#374B39]"
                      }`}
                    >
                      {item.is_refusal || item.matched_guide_id === null ? "Refused" : "Approved Match"}
                    </span>
                  </div>
                  <div className="mt-1 text-[#777B80]">{item.response_summary}</div>
                  {item.matched_guide_id !== null && (
                    <Link
                      to={`/master/guide/${item.matched_guide_id}`}
                      className="mt-1.5 inline-block font-semibold text-[#416B8A] hover:underline"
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
    </AppShell>
  );
}
