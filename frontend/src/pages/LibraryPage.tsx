import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiClient, GuideStatus, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { GuideStatusBadge, OriginBadge } from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";

export function LibraryPage() {
  const [searchParams] = useSearchParams();
  const { roleMode, trades, languages } = useAppContext();

  const [guides, setGuides] = useState<KnowledgeGuide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [tradeFilter, setTradeFilter] = useState<string>("");
  const [languageFilter, setLanguageFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>(
    searchParams.get("status") ?? ""
  );
  const [equipmentFilter, setEquipmentFilter] = useState("");

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    const loader =
      roleMode === "apprentice"
        ? apiClient.getApprenticeGuides()
        : apiClient.getGuides();

    loader
      .then((list) => {
        if (!mounted) return;
        setGuides(list);
        setError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Failed to load library.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [roleMode]);

  const filtered = useMemo(() => {
    return guides.filter((g) => {
      if (roleMode === "apprentice" && g.status !== "approved") return false;
      if (roleMode !== "apprentice" && statusFilter && g.status !== (statusFilter as GuideStatus)) {
        return false;
      }
      if (tradeFilter && String(g.trade_id) !== tradeFilter) return false;
      if (languageFilter && g.language_code !== languageFilter) return false;

      const equip = (g.latest_revision?.equipment_details ?? g.approved_revision?.equipment_details ?? "").toLowerCase();
      if (equipmentFilter.trim() && !equip.includes(equipmentFilter.trim().toLowerCase())) {
        return false;
      }

      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hay = `${g.title} ${g.summary} ${equip}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [guides, roleMode, statusFilter, tradeFilter, languageFilter, equipmentFilter, searchTerm]);

  return (
    <AppShell
      title="Knowledge Library"
      subtitle={
        roleMode === "apprentice"
          ? "Showing verified approved knowledge guides only. Draft, pending-review, archived, and demonstration guides are excluded."
          : "Search and filter captured workshop guides across trades, languages, and lifecycle statuses."
      }
      breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Knowledge Library" }]}
    >
      <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="lib-search" className="block text-xs font-semibold text-[#172536]">
              Search Guides
            </label>
            <input
              id="lib-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Clutch, RCCB, brake..."
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="lib-trade" className="block text-xs font-semibold text-[#172536]">
              Trade
            </label>
            <select
              id="lib-trade"
              value={tradeFilter}
              onChange={(e) => setTradeFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
            >
              <option value="">All Trades</option>
              {trades.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lib-lang" className="block text-xs font-semibold text-[#172536]">
              Language
            </label>
            <select
              id="lib-lang"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
            >
              <option value="">All Languages</option>
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          {roleMode !== "apprentice" ? (
            <div>
              <label htmlFor="lib-status" className="block text-xs font-semibold text-[#172536]">
                Approval Status
              </label>
              <select
                id="lib-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
              >
                <option value="">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="pending_review">Pending Review</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          ) : (
            <div>
              <span className="block text-xs font-semibold text-[#172536]">
                Visibility Policy
              </span>
              <div className="mt-1 rounded-lg border border-[#758777]/40 bg-[#758777]/10 px-3 py-2 text-xs font-semibold text-[#374B39]">
                Approved Only
              </div>
            </div>
          )}

          <div>
            <label htmlFor="lib-equip" className="block text-xs font-semibold text-[#172536]">
              Equipment / Vehicle
            </label>
            <input
              id="lib-equip"
              type="text"
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value)}
              placeholder="e.g., Splendor, 230V"
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 text-sm text-[#777B80]">
          Loading knowledge library...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 text-sm text-[#777B80]">
          No knowledge guides match the selected filters.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((guide) => {
            const rev =
              roleMode === "apprentice"
                ? guide.approved_revision ?? guide.latest_revision
                : guide.latest_revision ?? guide.approved_revision;
            return (
              <article
                key={guide.id}
                className="flex flex-col justify-between rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <GuideStatusBadge status={guide.status} />
                    <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
                  </div>
                  <h2 className="mt-2.5 font-heading text-lg font-bold text-[#172536]">
                    <Link
                      to={`/master/guide/${guide.id}`}
                      className="hover:text-[#416B8A] hover:underline"
                    >
                      {guide.title}
                    </Link>
                  </h2>
                  <p className="mt-1 text-sm text-[#777B80]">{guide.summary}</p>
                  <div className="mt-3 text-xs text-[#777B80]">
                    {guide.trade_name ?? "Trade"} · Equipment:{" "}
                    {rev?.equipment_details || "Not provided"} · Lang:{" "}
                    {guide.language_code.toUpperCase()}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    to={`/master/guide/${guide.id}`}
                    className="rounded-lg bg-[#172536] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#172536]/90"
                  >
                    Open Guide
                  </Link>
                  <Link
                    to={`/pdf/${guide.id}`}
                    className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3 py-1.5 text-xs font-semibold text-[#172536]"
                  >
                    A4 Preview
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
