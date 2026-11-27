import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiClient, GuideApprovalLog, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import {
  ElectricalSafetyAlert,
  GuideStatusBadge,
  OriginBadge,
} from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology } from "../utils/tradeTerminology";

interface ChecklistItemDef {
  key: string;
  label: string;
  critical?: boolean;
}

const MOTORCYCLE_CHECKLIST: ChecklistItemDef[] = [
  { key: "problem_accurate", label: "Problem description is accurate." },
  { key: "vehicle_info_correct", label: "Vehicle information is correct." },
  { key: "observations_recorded", label: "Observations are accurately recorded." },
  { key: "causes_separated", label: "Possible and confirmed causes are distinguished." },
  { key: "procedure_reviewed", label: "Repair procedure is reviewed." },
  { key: "safety_present", label: "Safety precautions are present." },
  { key: "verification_documented", label: "Verification is documented where available." },
];

const ELECTRICIAN_CHECKLIST: ChecklistItemDef[] = [
  { key: "equipment_circuit_reviewed", label: "Electrical equipment and circuit details are reviewed." },
  { key: "observations_accurate", label: "Observations are accurate." },
  { key: "causes_separated", label: "Suspected and confirmed causes are separated." },
  {
    key: "no_live_circuit_instructions",
    label: "No unsafe live-circuit instructions are present.",
    critical: true,
  },
  { key: "safety_warnings_correct", label: "Safety warnings are correct.", critical: true },
  {
    key: "qualified_electrician_review",
    label: "Qualified electrician review is completed (apprentices cannot approve).",
    critical: true,
  },
  { key: "verification_documented", label: "Verification is documented where available." },
];

const QUALIFIED_ELECTRICIAN_ROLES = new Set([
  "experienced_electrician",
  "master_worker",
  "reviewer",
]);

export function GuideApprovalPage() {
  const { id } = useParams<{ id: string }>();
  const { activeWorker, setNotification } = useAppContext();

  const [guide, setGuide] = useState<KnowledgeGuide | null>(null);
  const [logs, setLogs] = useState<GuideApprovalLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");

  const loadData = async (guideId: number) => {
    setLoading(true);
    try {
      const [g, logList] = await Promise.all([
        apiClient.getGuide(guideId),
        apiClient.getGuideApprovalLogs(guideId),
      ]);
      setGuide(g);
      setLogs(logList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load approval details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const guideId = Number(id);
    if (guideId) {
      void loadData(guideId);
    }
  }, [id]);

  if (loading || !guide) {
    return (
      <AppShell
        title="Guide Review & Approval"
        breadcrumbs={[{ label: "Master", to: "/master" }, { label: "Approval" }]}
      >
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 text-sm text-[#777B80]">
          {error || "Loading review checklist..."}
        </div>
      </AppShell>
    );
  }

  const terminology = getTradeTerminology(guide.trade_slug);
  const activeChecklistDefs = terminology.isElectrician
    ? ELECTRICIAN_CHECKLIST
    : MOTORCYCLE_CHECKLIST;

  const allChecksComplete = activeChecklistDefs.every((item) => Boolean(checklist[item.key]));
  const isApprenticeReviewer = Boolean(activeWorker?.role.includes("apprentice"));
  const isAuthorizedElectricianReviewer =
    !terminology.isElectrician ||
    Boolean(activeWorker && QUALIFIED_ELECTRICIAN_ROLES.has(activeWorker.role));

  const canApprove =
    guide.status === "pending_review" &&
    Boolean(activeWorker) &&
    !isApprenticeReviewer &&
    isAuthorizedElectricianReviewer &&
    allChecksComplete;

  const handleTransition = async (
    targetStatus: "draft" | "pending_review" | "approved" | "archived"
  ) => {
    setSubmitting(true);
    setError(null);
    try {
      const updated = await apiClient.transitionGuideStatus(guide.id, {
        target_status: targetStatus,
        actor_worker_id: activeWorker?.id,
        notes: notes.trim() || `Transitioned to ${targetStatus}`,
        checklist_confirmed: allChecksComplete,
        qualified_electrical_review: Boolean(checklist.qualified_electrician_review),
        checklist: targetStatus === "approved" ? checklist : {},
      });
      setGuide(updated);
      const logList = await apiClient.getGuideApprovalLogs(guide.id);
      setLogs(logList);
      setNotification(`Guide status updated to "${updated.status}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status transition rejected.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title={`Approval Review: ${guide.title}`}
      subtitle="Guides require explicit verification and role-authorized approval before apprentices can access them."
      breadcrumbs={[
        { label: "Master", to: "/master" },
        { label: `Guide #${guide.id}`, to: `/master/guide/${guide.id}` },
        { label: "Approval" },
      ]}
    >
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E7E5DF] bg-white p-4">
        <GuideStatusBadge status={guide.status} />
        <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
        <span className="text-xs text-[#777B80]">
          Active Reviewer:{" "}
          {activeWorker
            ? `${activeWorker.full_name} (${activeWorker.role.replace(/_/g, " ")})`
            : "None selected"}
        </span>
      </div>

      {isApprenticeReviewer && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          Apprentice profiles cannot approve knowledge guides. Switch to an authorized master
          profile in <Link to="/role" className="font-semibold underline">Role Selection</Link>.
        </div>
      )}

      {!isApprenticeReviewer && !isAuthorizedElectricianReviewer && (
        <div role="alert" className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950">
          <strong>Qualified Electrical Review Required:</strong> Only an{" "}
          <code>experienced_electrician</code>, <code>master_worker</code>, or{" "}
          <code>reviewer</code> can approve Electrical Work guides.
        </div>
      )}

      <ElectricalSafetyAlert
        texts={[guide.title, ...(guide.latest_revision?.safety_warnings ?? [])]}
        isElectrician={terminology.isElectrician}
      />

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            {terminology.isElectrician
              ? "Electrician Verification Checklist"
              : "Motorcycle Mechanic Verification Checklist"}
          </h2>
          <p className="text-xs text-[#777B80]">
            A checklist supports human review and never triggers automatic approval. Complete all
            items before approving.
          </p>

          <div className="space-y-2.5 text-sm">
            {activeChecklistDefs.map((item) => (
              <label
                key={item.key}
                className={`flex items-start gap-2.5 rounded-lg p-2.5 ${
                  item.critical
                    ? "border border-amber-300 bg-amber-50 font-medium text-amber-950"
                    : "border border-[#E7E5DF] bg-[#F7F6F2]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(checklist[item.key])}
                  onChange={(e) =>
                    setChecklist({ ...checklist, [item.key]: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-[#E7E5DF]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div>
            <label htmlFor="approval-notes" className="block text-xs font-semibold text-[#172536]">
              Reviewer Notes
            </label>
            <textarea
              id="approval-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document review verification or requested corrections..."
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            {guide.status === "draft" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleTransition("pending_review")}
                className="rounded-lg bg-[#416B8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#416B8A]/90"
              >
                Submit for Review
              </button>
            )}

            {guide.status === "pending_review" && (
              <>
                <button
                  type="button"
                  disabled={submitting || !canApprove}
                  onClick={() => void handleTransition("approved")}
                  className="rounded-lg bg-[#172536] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172536]/90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Approve Knowledge Guide
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleTransition("draft")}
                  className="rounded-lg border border-[#E7E5DF] bg-white px-4 py-2 text-sm font-semibold text-[#172536]"
                >
                  Return to Draft
                </button>
              </>
            )}

            {guide.status !== "archived" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleTransition("archived")}
                className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-4 py-2 text-sm font-semibold text-[#777B80]"
              >
                Archive Guide
              </button>
            )}

            {guide.status === "archived" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleTransition("draft")}
                className="rounded-lg border border-[#416B8A] bg-white px-4 py-2 text-sm font-semibold text-[#416B8A]"
              >
                Restore to Draft
              </button>
            )}

            <Link
              to={`/master/guide/${guide.id}`}
              className="rounded-lg border border-[#E7E5DF] px-4 py-2 text-sm font-semibold text-[#172536]"
            >
              Back to Guide
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            Approval Audit Trail ({logs.length})
          </h2>
          {logs.length === 0 ? (
            <p className="mt-2 text-sm text-[#777B80]">No lifecycle transitions logged yet.</p>
          ) : (
            <ul className="mt-3 space-y-2.5 text-xs">
              {logs.map((log) => (
                <li
                  key={log.id}
                  className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-3"
                >
                  <div className="font-semibold text-[#172536]">
                    Rev {log.revision_number}: {log.from_status} → {log.to_status}
                  </div>
                  {log.reviewer_role_snapshot && (
                    <div className="mt-0.5 text-[#416B8A]">
                      Role: {log.reviewer_role_snapshot.replace(/_/g, " ")}
                    </div>
                  )}
                  <div className="mt-0.5 text-[#777B80]">{log.notes || "No note"}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
