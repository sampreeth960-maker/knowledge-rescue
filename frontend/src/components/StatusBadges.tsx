import { GuideOriginType, GuideStatus } from "../api/client";
import { detectElectricalHazards } from "../utils/tradeTerminology";

export function GuideStatusBadge({ status }: { status: GuideStatus }) {
  const styles: Record<GuideStatus, string> = {
    draft: "border-[#E7E5DF] bg-[#F7F6F2] text-[#777B80]",
    pending_review: "border-[#416B8A]/30 bg-[#416B8A]/10 text-[#416B8A]",
    approved: "border-[#758777]/40 bg-[#758777]/15 text-[#374B39]",
    archived: "border-[#E7E5DF] bg-slate-100 text-slate-600",
  };
  const labels: Record<GuideStatus, string> = {
    draft: "Draft",
    pending_review: "Pending Review",
    approved: "Approved",
    archived: "Archived",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}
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
      <span className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
        Demonstration Sample
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-[#758777]/40 bg-[#758777]/10 px-2.5 py-0.5 text-xs font-semibold text-[#374B39]">
      Field Capture
    </span>
  );
}

export function ElectricalSafetyAlert({
  texts,
  isElectrician,
}: {
  texts: string[];
  isElectrician: boolean;
}) {
  const hazards = detectElectricalHazards(texts);
  if (!isElectrician && hazards.length === 0) {
    return null;
  }

  return (
    <div
      role="alert"
      className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <div className="font-heading text-sm font-bold uppercase tracking-wide text-amber-900">
        Electrical Safety Notice
      </div>
      <p className="mt-1">
        Never work on energized circuits. Isolate the main supply, lock out/tag out, and prove dead
        with a calibrated tester before inspecting conductors. Apprentices must only perform
        supervised, de-energized checks.
      </p>
      {hazards.length > 0 && (
        <p className="mt-2 font-semibold text-red-900">
          Critical hazard indicators detected ({hazards.join(", ")}): de-energize immediately and
          require qualified electrical review before proceeding.
        </p>
      )}
    </div>
  );
}
