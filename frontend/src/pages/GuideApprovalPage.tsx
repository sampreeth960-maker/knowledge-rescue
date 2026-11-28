import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiClient, GuideApprovalLog, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import {
  ElectricalSafetyAlert,
  GuideStatusBadge,
  OriginBadge,
} from "../components/StatusBadges";
import { TealLabel } from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology } from "../utils/tradeTerminology";

const QUALIFIED_ELECTRICIAN_ROLES = new Set([
  "experienced_electrician",
  "master_worker",
  "reviewer",
]);

export function GuideApprovalPage() {
  const { id } = useParams<{ id: string }>();
  const { authUser, activeWorker, setNotification } = useAppContext();

  const [guide, setGuide] = useState<KnowledgeGuide | null>(null);
  const [logs, setLogs] = useState<GuideApprovalLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittingTarget, setSubmittingTarget] = useState<
    "draft" | "pending_review" | "approved" | "archived" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");
  const submitInFlightRef = useRef(false);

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
        <div className="kr-paper p-6 text-sm text-[#66726f]">
          {error || "Loading review checklist..."}
        </div>
      </AppShell>
    );
  }

  const terminology = getTradeTerminology(guide.trade_slug);
  const activeChecklistDefs = terminology.checklistItems;
  const mandatoryChecklistDefs = activeChecklistDefs.filter((item) => !item.optional);
  const mandatoryChecksComplete = mandatoryChecklistDefs.every((item) => Boolean(checklist[item.key]));
  const remainingMandatoryCount = mandatoryChecklistDefs.filter(
    (item) => !checklist[item.key]
  ).length;

  const effectiveReviewer =
    activeWorker ??
    (authUser
      ? {
          id: authUser.worker_id,
          full_name: authUser.full_name,
          role: authUser.worker_role,
          is_demo: authUser.is_demo,
        }
      : undefined);

  const isApprenticeReviewer = Boolean(effectiveReviewer?.role.includes("apprentice"));
  const isAuthorizedElectricianReviewer =
    !terminology.isElectrician ||
    Boolean(effectiveReviewer && QUALIFIED_ELECTRICIAN_ROLES.has(effectiveReviewer.role));

  const canApprove =
    guide.status === "pending_review" &&
    Boolean(effectiveReviewer) &&
    !isApprenticeReviewer &&
    isAuthorizedElectricianReviewer &&
    mandatoryChecksComplete;

  let approvalDisabledReason: string | null = null;
  if (guide.status === "pending_review" && !canApprove) {
    if (!effectiveReviewer) {
      approvalDisabledReason = "An active reviewer session is required to approve this guide.";
    } else if (isApprenticeReviewer) {
      approvalDisabledReason =
        "Apprentice profiles cannot approve knowledge guides. Switch to Master View.";
    } else if (!isAuthorizedElectricianReviewer) {
      approvalDisabledReason =
        "Electrical Work guides require a qualified Electrician Reviewer (experienced_electrician, master_worker, or reviewer).";
    } else if (!mandatoryChecksComplete) {
      approvalDisabledReason = `Complete ${remainingMandatoryCount} mandatory checklist item${remainingMandatoryCount === 1 ? "" : "s"} above to enable approval. Optional items may be left unchecked.`;
    }
  }

  const handleTransition = async (
    targetStatus: "draft" | "pending_review" | "approved" | "archived"
  ) => {
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    setSubmitting(true);
    setSubmittingTarget(targetStatus);
    setError(null);
    try {
      const updated = await apiClient.transitionGuideStatus(guide.id, {
        target_status: targetStatus,
        actor_worker_id: effectiveReviewer?.id,
        notes: notes.trim() || `Transitioned to ${targetStatus}`,
        checklist_confirmed: mandatoryChecksComplete,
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
      submitInFlightRef.current = false;
      setSubmitting(false);
      setSubmittingTarget(null);
    }
  };

  return (
    <AppShell
      title={`Approval Review: ${guide.title}`}
      eyebrow="Stage 03 · Peer Verification"
      subtitle="Guides require explicit verification and role-authorized approval before apprentices can access them."
      breadcrumbs={[
        { label: "Master", to: "/master" },
        { label: `Guide #${guide.id}`, to: `/master/guide/${guide.id}` },
        { label: "Approval" },
      ]}
    >
      <div className="kr-paper flex flex-wrap items-center gap-2.5 px-5 py-3.5">
        <GuideStatusBadge status={guide.status} />
        <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
        <span className="text-xs text-[#66726f]">
          Active Reviewer:{" "}
          {effectiveReviewer && !effectiveReviewer.is_demo
            ? `${effectiveReviewer.full_name} (${effectiveReviewer.role.replace(/_/g, " ")})`
            : effectiveReviewer
              ? `Master Session (${effectiveReviewer.role.replace(/_/g, " ")})`
              : "None selected"}
        </span>
      </div>

      {isApprenticeReviewer && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          Apprentice profiles cannot approve knowledge guides. Switch to Master View in the top
          navigation.
        </div>
      )}

      {!isApprenticeReviewer && !isAuthorizedElectricianReviewer && (
        <div
          role="alert"
          className="rounded-2xl border border-[#8c7b33]/50 bg-[#fcfaf2] p-4 text-sm text-[#10292d]"
        >
          <strong className="text-[#8c7b33]">Qualified Electrical Review Required:</strong> Only an{" "}
          <code>experienced_electrician</code>, <code>master_worker</code>, or{" "}
          <code>reviewer</code> can approve Electrical Work guides.
        </div>
      )}

      <ElectricalSafetyAlert
        texts={[guide.title, ...(guide.latest_revision?.safety_warnings ?? [])]}
        isElectrician={terminology.isElectrician}
        tradeSlug={guide.trade_slug}
      />

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="kr-paper space-y-4 p-6 lg:col-span-7">
          <TealLabel>Human Verification Gate</TealLabel>
          <h2 className="kr-h2 !text-2xl">{terminology.checklistTitle}</h2>
          <p className="text-xs text-[#66726f]">
            A checklist supports human review and never triggers automatic approval. Complete all{" "}
            {mandatoryChecklistDefs.length} mandatory items before approving; optional items apply
            where available.
          </p>

          <div className="space-y-2.5 text-sm">
            {activeChecklistDefs.map((item) => (
              <label
                key={item.key}
                className={`flex items-start justify-between gap-3 rounded-xl p-3.5 ${
                  item.critical
                    ? "border border-[#8c7b33]/45 bg-[#fcfaf2] font-medium text-[#10292d]"
                    : "border border-[#e2e0d6] bg-[#faf9f6]"
                }`}
              >
                <span className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={Boolean(checklist[item.key])}
                    onChange={(e) =>
                      setChecklist({ ...checklist, [item.key]: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[#e2e0d6] accent-[#0f3238]"
                  />
                  <span>{item.label}</span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    item.optional
                      ? "bg-[#e2e0d6]/60 text-[#66726f]"
                      : item.critical
                        ? "bg-[#8c7b33]/15 text-[#8c7b33]"
                        : "bg-[#0f3238]/10 text-[#0f3238]"
                  }`}
                >
                  {item.optional
                    ? "Optional"
                    : item.critical
                      ? "Mandatory · Critical"
                      : "Mandatory"}
                </span>
              </label>
            ))}
          </div>

          <div>
            <label htmlFor="approval-notes" className="block text-xs font-medium text-[#10292d]">
              Reviewer Notes
            </label>
            <textarea
              id="approval-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document review verification or requested corrections..."
              className="kr-input mt-1.5"
            />
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            {guide.status === "draft" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleTransition("pending_review")}
                className="kr-btn kr-btn-lilac"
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
                  className="kr-btn kr-btn-dark"
                >
                  {submitting && submittingTarget === "approved"
                    ? "Approving Guide..."
                    : "Approve Knowledge Guide"}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleTransition("draft")}
                  className="kr-btn kr-btn-ghost"
                >
                  {submitting && submittingTarget === "draft"
                    ? "Returning to Draft..."
                    : "Return to Draft"}
                </button>
              </>
            )}

            {guide.status !== "archived" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleTransition("archived")}
                className="kr-btn kr-btn-ghost text-[#66726f]"
              >
                Archive Guide
              </button>
            )}

            {guide.status === "archived" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleTransition("draft")}
                className="kr-btn kr-btn-ghost"
              >
                Restore to Draft
              </button>
            )}

            <Link to={`/master/guide/${guide.id}`} className="kr-btn kr-btn-ghost">
              Back to Guide
            </Link>
          </div>

          {approvalDisabledReason && (
            <p
              role="status"
              className="rounded-xl border border-[#e2e0d6] bg-[#faf9f6] px-3.5 py-2.5 text-xs text-[#66726f]"
            >
              <strong className="text-[#10292d]">Approval disabled:</strong>{" "}
              {approvalDisabledReason}
            </p>
          )}
        </section>

        <section className="kr-paper p-6 lg:col-span-5">
          <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
            Approval Audit Trail ({logs.length})
          </h2>
          {logs.length === 0 ? (
            <p className="mt-2 text-sm text-[#66726f]">No lifecycle transitions logged yet.</p>
          ) : (
            <ul className="mt-3 space-y-2.5 text-xs">
              {logs.map((log) => (
                <li key={log.id} className="kr-paper-soft p-3">
                  <div className="font-semibold text-[#10292d]">
                    Rev {log.revision_number}: {log.from_status} → {log.to_status}
                  </div>
                  {log.reviewer_role_snapshot && (
                    <div className="mt-0.5 text-[#8c7b33]">
                      Role: {log.reviewer_role_snapshot.replace(/_/g, " ")}
                    </div>
                  )}
                  <div className="mt-0.5 text-[#66726f]">{log.notes || "No note"}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
