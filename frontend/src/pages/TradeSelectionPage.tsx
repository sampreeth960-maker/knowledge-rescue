import { useNavigate } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { TealLabel } from "../components/TealPrimitives";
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
      eyebrow="Five Operational Trades"
      subtitle="Select an operational trade flow. Trade choice determines interview prompts, terminology, and safety rules."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Trade Profile" },
      ]}
    >
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {trades.map((trade) => {
          const isOperational = trade.is_active;
          const isSelected = selectedTradeSlug === trade.slug;

          return (
            <div
              key={trade.id}
              className={`kr-paper flex flex-col justify-between p-5 sm:p-6 ${
                !isOperational
                  ? "!bg-[#faf9f6] opacity-80"
                  : isSelected
                    ? "!border-[#0f3238] ring-2 ring-[#0f3238]/12"
                    : ""
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-medium tracking-tight text-[#10292d]">
                    {trade.name}
                  </h2>
                  {trade.pilot_status === "active_pilot" && (
                    <span className="shrink-0 rounded-full bg-[#2f7d57]/12 px-2.5 py-0.5 text-xs font-medium text-[#2f7d57]">
                      Active Pilot
                    </span>
                  )}
                  {isOperational && trade.pilot_status !== "active_pilot" && (
                    <span className="shrink-0 rounded-full bg-[#cdc8f6]/55 px-2.5 py-0.5 text-xs font-medium text-[#1e1a44]">
                      Operational
                    </span>
                  )}
                  {!isOperational && (
                    <span className="shrink-0 rounded-full bg-[#e2e0d6] px-2.5 py-0.5 text-xs font-medium text-[#66726f]">
                      Inactive
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#66726f]">{trade.description}</p>
                {isOperational && (
                  <p className="mt-3 font-mono text-[11px] uppercase tracking-wider text-[#8c7b33]">
                    {trade.default_prompts.length} configured interview prompts
                  </p>
                )}
              </div>

              <div className="mt-5 border-t border-[#e2e0d6] pt-4">
                {isOperational ? (
                  <button
                    type="button"
                    onClick={() => handleSelectTrade(trade.slug, true, trade.name)}
                    className={`kr-btn w-full ${isSelected ? "kr-btn-dark" : "kr-btn-ghost"}`}
                  >
                    {isSelected ? "Selected Trade" : `Select ${trade.name}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="kr-btn kr-btn-ghost w-full text-[#66726f]"
                  >
                    Coming Soon (Not Yet Active)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <section className="kr-paper p-6">
        <TealLabel>Trade Configuration</TealLabel>
        <h2 className="kr-h3 mt-2.5 text-[#10292d]">
          Active Trade Configuration: {terminology.displayName}
        </h2>
        <p className="mt-1 text-xs text-[#66726f]">
          Structured forms, interview prompts, and safety rules automatically adapt to the active trade.
        </p>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="kr-paper-soft p-3.5">
            <dt className="text-xs text-[#66726f]">Equipment Field Label</dt>
            <dd className="mt-1 text-sm font-medium text-[#10292d]">
              {terminology.equipmentLabel}
            </dd>
          </div>
          <div className="kr-paper-soft p-3.5">
            <dt className="text-xs text-[#66726f]">Problem Field Label</dt>
            <dd className="mt-1 text-sm font-medium text-[#10292d]">
              {terminology.problemLabel}
            </dd>
          </div>
          <div className="kr-paper-soft p-3.5">
            <dt className="text-xs text-[#66726f]">Verification Label</dt>
            <dd className="mt-1 text-sm font-medium text-[#10292d]">
              {terminology.verificationLabel}
            </dd>
          </div>
          <div className="kr-paper-soft p-3.5">
            <dt className="text-xs text-[#66726f]">Approval Rule</dt>
            <dd className="mt-1 text-sm font-medium text-[#10292d]">
              {terminology.isElectrician
                ? "Qualified electrical review required"
                : `${terminology.displayName} 7-point safety & quality review`}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate("/language")}
            className="kr-btn kr-btn-dark"
          >
            Continue to Language Selection
          </button>
          <button
            type="button"
            onClick={() => navigate(roleMode === "apprentice" ? "/apprentice" : "/master")}
            className="kr-btn kr-btn-ghost"
          >
            Open {roleMode === "apprentice" ? "Apprentice" : "Master"} Dashboard
          </button>
        </div>
      </section>
    </AppShell>
  );
}
