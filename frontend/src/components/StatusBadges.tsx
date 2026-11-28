import { GuideOriginType, GuideStatus } from "../api/client";
import { detectTradeHazards, getTradeTerminology } from "../utils/tradeTerminology";

export function GuideStatusBadge({ status }: { status: GuideStatus }) {
  const styles: Record<GuideStatus, string> = {
    draft: "border-[#e2e0d6] bg-[#f5f4ee] text-[#66726f]",
    pending_review: "border-[#cdc8f6] bg-[#cdc8f6]/35 text-[#1e1a44]",
    approved: "border-[#2f7d57]/30 bg-[#2f7d57]/10 text-[#2f7d57]",
    archived: "border-[#e2e0d6] bg-[#faf9f6] text-[#66726f]",
  };
  const labels: Record<GuideStatus, string> = {
    draft: "Draft",
    pending_review: "Pending Review",
    approved: "Approved",
    archived: "Archived",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function OriginBadge({
  originType,
  isDemo,
}: {
  originType: GuideOriginType;
  isDemo: boolean;
}) {
  if (isDemo || originType === "demo_sample") {
    return (
      <span className="inline-flex items-center rounded-full border border-[#8c7b33]/40 bg-[#8c7b33]/10 px-2.5 py-0.5 text-xs font-medium text-[#8c7b33]">
        Demonstration Sample
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-[#2f7d57]/30 bg-[#2f7d57]/10 px-2.5 py-0.5 text-xs font-medium text-[#2f7d57]">
      Field Capture
    </span>
  );
}

export function ElectricalSafetyAlert({
  texts,
  isElectrician,
  tradeSlug,
}: {
  texts: string[];
  isElectrician: boolean;
  tradeSlug?: string | null;
}) {
  const effectiveSlug = tradeSlug ?? (isElectrician ? "electrical-work" : "motorcycle-mechanics");
  const terminology = getTradeTerminology(effectiveSlug);
  const hazards = detectTradeHazards(texts, effectiveSlug);
  const showStandard =
    isElectrician ||
    effectiveSlug === "electrical-work" ||
    effectiveSlug === "carpentry" ||
    effectiveSlug === "plumbing" ||
    effectiveSlug === "welding";

  if (!showStandard && hazards.length === 0) {
    return null;
  }

  return (
    <div
      role="alert"
      className="rounded-2xl border border-[#8c7b33]/45 bg-[#fcfaf2] p-4 text-sm text-[#10292d] shadow-krSoft"
    >
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8c7b33]">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#8c7b33]" aria-hidden="true" />
        <span>{terminology.safetyHeading}</span>
      </div>
      <p className="mt-1.5 leading-relaxed text-[#10292d]">{terminology.safetyPolicyText}</p>
      {hazards.length > 0 && (
        <p className="mt-2 font-semibold text-red-900">
          Critical hazard indicators detected ({hazards.join(", ")}): pause unsafe steps immediately
          and require qualified {terminology.displayName} review before proceeding.
        </p>
      )}
    </div>
  );
}
