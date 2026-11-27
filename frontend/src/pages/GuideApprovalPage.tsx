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

export function GuideApprovalPage() {
  const { id } = useParams<{ id: string }>();
  const { activeWorker, setNotification } = useAppContext();

  const [guide, setGuide] = useState<KnowledgeGuide | null>(null);
  const [logs, setLogs] = useState<GuideApprovalLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [checkAccuracy, setCheckAccuracy] = useState(false);
  const [checkCompleteness, setCheckCompleteness] = useState(false);
  const [checkSafety, setCheckSafety] = useState(false);
  const [checkTools, setCheckTools] = useState(false);
  const [checkWorkerConfirm, setCheckWorkerConfirm] = useState(false);
  const [checkElectricalQualified, setCheckElectricalQualified] = useState(false);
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
  const allBaseChecks =
    checkAccuracy && checkCompleteness && checkSafety && checkTools && checkWorkerConfirm;
  const canApprove =
    guide.status === "pending_review" &&
    allBaseChecks &&
    (!terminology.isElectrician || checkElectricalQualified);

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
        checklist_confirmed: allBaseChecks,
        qualified_electrical_review: checkElectricalQualified,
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
      subtitle="Guides require explicit verification and checklist confirmation before apprentices can access them."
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
          Reviewer Profile: {activeWorker ? `${activeWorker.full_name} (${activeWorker.role})` : "None selected"}
        </span>
      </div>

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
            Mandatory Verification Checklist
          </h2>
          <p className="text-xs text-[#777B80]">
            No guide is ever approved automatically. Complete all items before approving.
          </p>

          <div className="space-y-3 text-sm">
            {[
              ["Factual accuracy matches workshop practice", checkAccuracy, setCheckAccuracy],
              ["Completeness (symptoms, steps, verification included)", checkCompleteness, setCheckCompleteness],
              ["Safety precautions clearly protect apprentices", checkSafety, setCheckSafety],
              ["Correct tools and procedures specified", checkTools, setCheckTools],
              ["Original worker confirmation recorded", checkWorkerConfirm, setCheckWorkerConfirm],
            ].map(([label, checked, setter]) => (
              <label key={label as string} className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={checked as boolean}
                  onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-[#E7E5DF]"
                />
                <span>{label as string}</span>
              </label>
            ))}

            {terminology.isElectrician && (
              <label className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 font-medium text-amber-950">
                <input
                  type="checkbox"
                  checked={checkElectricalQualified}
                  onChange={(e) => setCheckElectricalQualified(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-amber-400"
                />
                <span>
                  Qualified Electrical Review Confirmed: verified by an experienced electrician
                  (energized work prohibited for apprentices).
                </span>
              </label>
            )}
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
