import { useNavigate } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology } from "../utils/tradeTerminology";

export function TradeSelectionPage() {
  const navigate = useNavigate();
  const {
    trades,
    selectedTradeSlug,
    setSelectedTradeSlug,
    roleMode,
    setNotification,
  } = useAppContext();

  const terminology = getTradeTerminology(selectedTradeSlug);

  const handleSelectTrade = (slug: string, isOperational: boolean, name: string) => {
    if (!isOperational) return;
    setSelectedTradeSlug(slug);
    setNotification(`Trade context switched to ${name}.`);
  };

  return (
    <AppShell
      title="Trade Profile Selection"
      subtitle="Select an operational trade flow. Trade choice determines interview prompts, terminology, and safety rules."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Role", to: "/role" },
        { label: "Trade Profile" },
      ]}
    >
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {trades.map((trade) => {
          const isOperational =
            trade.slug === "motorcycle-mechanics" || trade.slug === "electrical-work";
          const isSelected = selectedTradeSlug === trade.slug;

          return (
            <div
              key={trade.id}
              className={`flex flex-col justify-between rounded-xl border p-5 shadow-sm ${
                !isOperational
                  ? "border-[#E7E5DF] bg-[#F7F6F2]/70 opacity-85"
                  : isSelected
                    ? "border-[#172536] bg-white ring-2 ring-[#172536]/15"
                    : "border-[#E7E5DF] bg-white"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-heading text-lg font-bold text-[#172536]">
                    {trade.name}
                  </h2>
                  {trade.pilot_status === "active_pilot" && (
                    <span className="rounded bg-[#758777]/20 px-2 py-0.5 text-xs font-semibold text-[#374B39]">
                      Active Pilot
                    </span>
                  )}
                  {trade.pilot_status === "extensible_ready" && (
                    <span className="rounded bg-[#416B8A]/15 px-2 py-0.5 text-xs font-semibold text-[#416B8A]">
                      Operational
                    </span>
                  )}
                  {!isOperational && (
                    <span className="rounded bg-[#E7E5DF] px-2 py-0.5 text-xs font-semibold text-[#777B80]">
                      Coming Soon
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-[#777B80]">{trade.description}</p>
                {isOperational && (
                  <p className="mt-3 text-xs text-[#416B8A]">
                    {trade.default_prompts.length} configured interview prompts
                  </p>
                )}
              </div>

              <div className="mt-5">
                {isOperational ? (
                  <button
                    type="button"
                    onClick={() => handleSelectTrade(trade.slug, true, trade.name)}
                    className={`w-full rounded-lg px-4 py-2 text-sm font-semibold transition ${
                      isSelected
                        ? "bg-[#172536] text-white"
                        : "border border-[#172536] text-[#172536] hover:bg-[#F7F6F2]"
                    }`}
                  >
                    {isSelected ? "Selected Trade" : `Select ${trade.name}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="w-full cursor-not-allowed rounded-lg border border-[#E7E5DF] bg-white px-4 py-2 text-sm font-medium text-[#777B80]"
                  >
                    Coming Soon (Not Yet Active)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <h2 className="font-heading text-lg font-bold text-[#172536]">
          Active Trade Configuration: {terminology.displayName}
        </h2>
        <p className="mt-1 text-xs text-[#777B80]">
          Structured forms, interview prompts, and safety rules automatically adapt to the active trade.
        </p>

        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3">
            <dt className="text-xs text-[#777B80]">Equipment Field Label</dt>
            <dd className="mt-1 text-sm font-semibold text-[#172536]">
              {terminology.equipmentLabel}
            </dd>
          </div>
          <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3">
            <dt className="text-xs text-[#777B80]">Problem Field Label</dt>
            <dd className="mt-1 text-sm font-semibold text-[#172536]">
              {terminology.problemLabel}
            </dd>
          </div>
          <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3">
            <dt className="text-xs text-[#777B80]">Verification Label</dt>
            <dd className="mt-1 text-sm font-semibold text-[#172536]">
              {terminology.verificationLabel}
            </dd>
          </div>
          <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3">
            <dt className="text-xs text-[#777B80]">Approval Rule</dt>
            <dd className="mt-1 text-sm font-semibold text-[#172536]">
              {terminology.isElectrician
                ? "Qualified electrical review required"
                : "Master mechanic checklist review"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate("/language")}
            className="rounded-lg bg-[#172536] px-5 py-2 text-sm font-semibold text-white hover:bg-[#172536]/90"
          >
            Continue to Language Selection
          </button>
          <button
            type="button"
            onClick={() => navigate(roleMode === "apprentice" ? "/apprentice" : "/master")}
            className="rounded-lg border border-[#E7E5DF] px-4 py-2 text-sm font-semibold text-[#172536] hover:bg-[#F7F6F2]"
          >
            Open {roleMode === "apprentice" ? "Apprentice" : "Master"} Dashboard
          </button>
        </div>
      </section>
    </AppShell>
  );
}
