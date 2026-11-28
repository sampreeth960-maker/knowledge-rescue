import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiClient, GuideStatus, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { GuideStatusBadge, OriginBadge } from "../components/StatusBadges";
import { PointerGlowCard, TealLabel } from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";

export function LibraryPage() {
  const [searchParams] = useSearchParams();
  const { authUser, round2DemoAccess, enterDemoRole, roleMode, trades, languages } = useAppContext();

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

      const equip = (
        g.latest_revision?.equipment_details ??
        g.approved_revision?.equipment_details ??
        ""
      ).toLowerCase();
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
      eyebrow={roleMode === "apprentice" ? "Approved Corpus Only" : "Five-Trade Directory"}
      subtitle={
        roleMode === "apprentice"
          ? "Showing verified approved knowledge guides only. Draft, pending-review, archived, and demonstration guides are excluded."
          : "Search and filter captured workshop guides across trades, languages, and lifecycle statuses."
      }
      breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Knowledge Library" }]}
    >
      <section className="kr-paper p-5 sm:p-6">
        <div className="mb-3">
          <TealLabel>Filter Directory</TealLabel>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="lib-search" className="block text-xs font-medium text-[#10292d]">
              Search Guides
            </label>
            <input
              id="lib-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Clutch, RCCB, brake..."
              className="kr-input mt-1"
            />
          </div>

          <div>
            <label htmlFor="lib-trade" className="block text-xs font-medium text-[#10292d]">
              Trade
            </label>
            <select
              id="lib-trade"
              value={tradeFilter}
              onChange={(e) => setTradeFilter(e.target.value)}
              className="kr-input mt-1"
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
            <label htmlFor="lib-lang" className="block text-xs font-medium text-[#10292d]">
              Language
            </label>
            <select
              id="lib-lang"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="kr-input mt-1"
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
              <label htmlFor="lib-status" className="block text-xs font-medium text-[#10292d]">
                Approval Status
              </label>
              <select
                id="lib-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="kr-input mt-1"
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
              <span className="block text-xs font-medium text-[#10292d]">
                Visibility Policy
              </span>
              <div className="mt-1 flex min-h-[44px] items-center rounded-xl border border-[#2f7d57]/30 bg-[#2f7d57]/10 px-3 text-xs font-medium text-[#2f7d57]">
                Approved Only
              </div>
            </div>
          )}

          <div>
            <label htmlFor="lib-equip" className="block text-xs font-medium text-[#10292d]">
              Equipment / Vehicle
            </label>
            <input
              id="lib-equip"
              type="text"
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value)}
              placeholder="e.g., Splendor, 230V"
              className="kr-input mt-1"
            />
          </div>
        </div>
      </section>

      {error && !authUser && error.toLowerCase().includes("sign-in") ? (
        <PointerGlowCard className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <TealLabel>{round2DemoAccess ? "Workspace View" : "Verified Access"}</TealLabel>
              <p className="mt-1.5 text-sm text-[#10292d]">
                {round2DemoAccess
                  ? "Select Master View or Apprentice View in the top navigation to browse workshop guides."
                  : "Sign in with your PIN to view and filter workshop guides."}
              </p>
            </div>
            {round2DemoAccess ? (
              <button
                type="button"
                onClick={() => void enterDemoRole(roleMode === "apprentice" ? "apprentice" : "master")}
                className="kr-btn kr-btn-dark"
              >
                {roleMode === "apprentice" ? "Open Apprentice View" : "Open Master View"}
              </button>
            ) : (
              <Link to="/login?next=%2Flibrary" className="kr-btn kr-btn-dark">
                Sign In to Library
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

      {loading ? (
        <div className="kr-paper p-6 text-sm text-[#66726f]">Loading knowledge library...</div>
      ) : filtered.length === 0 ? (
        <div className="kr-paper space-y-3 p-6 text-sm text-[#66726f]">
          <p>
            {guides.length === 0
              ? "No knowledge guides available."
              : "No knowledge guides match the selected filters."}
          </p>
          <div className="flex flex-wrap gap-2.5">
            {roleMode !== "apprentice" && (
              <Link
                to="/master/record"
                className="kr-btn kr-btn-dark !min-h-[36px] !px-4 text-xs"
              >
                Start Interview
              </Link>
            )}
            <Link
              to="/apprentice/assistant"
              className="kr-btn kr-btn-lilac !min-h-[36px] !px-4 text-xs"
            >
              Ask Apprentice Assistant
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((guide) => {
            const rev =
              roleMode === "apprentice"
                ? guide.approved_revision ?? guide.latest_revision
                : guide.latest_revision ?? guide.approved_revision;
            return (
              <article key={guide.id} className="kr-res-card justify-between">
                <div className="p-6">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <GuideStatusBadge status={guide.status} />
                    <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
                  </div>
                  <h2 className="mt-3 text-lg font-medium tracking-tight text-[#10292d]">
                    <Link
                      to={`/master/guide/${guide.id}`}
                      className="hover:text-[#8c7b33] hover:underline"
                    >
                      {guide.title}
                    </Link>
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#66726f]">{guide.summary}</p>
                  <div className="mt-3 font-mono text-[11px] text-[#66726f]">
                    {guide.trade_name ?? "Trade"} · Equipment:{" "}
                    {rev?.equipment_details || "Not provided"} · Lang:{" "}
                    {guide.language_code.toUpperCase()}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 bg-[#0c2f35] px-6 py-4">
                  <Link
                    to={`/master/guide/${guide.id}`}
                    className="kr-btn kr-btn-lilac !min-h-[34px] !px-4 text-xs"
                  >
                    Open Guide
                  </Link>
                  <Link
                    to={`/pdf/${guide.id}`}
                    className="inline-flex min-h-[34px] items-center rounded-full border border-white/25 px-4 text-xs font-medium text-[#eef2ec] transition hover:bg-white/10"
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
