import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiClient, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import {
  ElectricalSafetyAlert,
  GuideStatusBadge,
  OriginBadge,
} from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology } from "../utils/tradeTerminology";

function StringListSection({
  title,
  items,
  sourceNote,
  tone = "neutral",
}: {
  title: string;
  items: string[];
  sourceNote?: string;
  tone?: "neutral" | "observation" | "hypothesis" | "confirmed" | "warning";
}) {
  const toneBorder =
    tone === "confirmed"
      ? "border-[#758777]/40 bg-[#758777]/10"
      : tone === "hypothesis"
        ? "border-[#416B8A]/30 bg-[#416B8A]/5"
        : tone === "warning"
          ? "border-amber-300 bg-amber-50"
          : "border-[#E7E5DF] bg-[#F7F6F2]";

  return (
    <section className={`rounded-xl border p-4 ${toneBorder}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-sm font-bold text-[#172536]">{title}</h3>
        {sourceNote && (
          <span className="rounded bg-white/80 px-2 py-0.5 text-[11px] text-[#777B80]">
            Source: {sourceNote}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="mt-1.5 text-sm italic text-[#777B80]">Not provided.</p>
      ) : (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#172536]">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function GuideDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { roleMode } = useAppContext();
  const [guide, setGuide] = useState<KnowledgeGuide | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const guideId = Number(id);
    if (!guideId) {
      setError("Invalid guide ID.");
      setLoading(false);
      return;
    }

    setLoading(true);
    const fetcher =
      roleMode === "apprentice"
        ? apiClient.getApprenticeGuide(guideId)
        : apiClient.getGuide(guideId);

    fetcher
      .then((data) => {
        if (!mounted) return;
        setGuide(data);
        setError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Failed to load guide.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, roleMode]);

  if (loading) {
    return (
      <AppShell
        title="Structured Knowledge Guide"
        breadcrumbs={[{ label: "Library", to: "/library" }, { label: "Guide Detail" }]}
      >
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 text-sm text-[#777B80]">
          Loading structured guide...
        </div>
      </AppShell>
    );
  }

  if (error || !guide) {
    return (
      <AppShell
        title="Guide Unavailable"
        breadcrumbs={[{ label: "Library", to: "/library" }, { label: "Unavailable" }]}
      >
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900">
          {error || "Knowledge guide could not be loaded."}
        </div>
        <Link
          to="/library"
          className="inline-block rounded-lg bg-[#172536] px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Knowledge Library
        </Link>
      </AppShell>
    );
  }

  const activeRev =
    roleMode === "apprentice"
      ? guide.approved_revision ?? guide.latest_revision
      : guide.latest_revision ?? guide.approved_revision;

  const terminology = getTradeTerminology(guide.trade_slug);
  const sources = activeRev?.field_sources ?? {};
  const missingFields = activeRev?.missing_fields ?? [];
  const safetyTexts = [
    guide.title,
    activeRev?.problem_description ?? "",
    ...(activeRev?.symptoms ?? []),
    ...(activeRev?.safety_warnings ?? []),
  ];

  return (
    <AppShell
      title={activeRev?.title ?? guide.title}
      subtitle={activeRev?.summary || guide.summary || "Structured workshop procedure"}
      breadcrumbs={[
        { label: roleMode === "apprentice" ? "Apprentice" : "Master", to: roleMode === "apprentice" ? "/apprentice" : "/master" },
        { label: "Library", to: "/library" },
        { label: `Guide #${guide.id}` },
      ]}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E5DF] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <GuideStatusBadge status={guide.status} />
          <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
          <span className="rounded border border-[#E7E5DF] bg-[#F7F6F2] px-2.5 py-0.5 text-xs font-medium text-[#172536]">
            {guide.trade_name ?? "Trade"}
          </span>
          <span className="text-xs text-[#777B80]">
            Rev {activeRev?.revision_number ?? guide.current_revision_number} · Lang:{" "}
            {guide.language_code.toUpperCase()}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {roleMode === "master" && (
            <>
              <Link
                to={`/master/guide/${guide.id}/edit`}
                className="rounded-lg border border-[#416B8A] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#416B8A] hover:bg-[#416B8A]/10"
              >
                Edit Guide
              </Link>
              <Link
                to={`/master/guide/${guide.id}/approve`}
                className="rounded-lg bg-[#172536] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#172536]/90"
              >
                Review &amp; Approve
              </Link>
            </>
          )}
          <Link
            to={`/pdf/${guide.id}`}
            className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3.5 py-1.5 text-xs font-semibold text-[#172536] hover:bg-[#E7E5DF]/60"
          >
            Print / PDF Preview
          </Link>
        </div>
      </div>

      {roleMode !== "apprentice" &&
        guide.status !== "approved" &&
        guide.approved_revision_number !== null && (
          <div className="rounded-xl border border-[#416B8A]/30 bg-white p-4 text-xs text-[#172536]">
            <strong>Revision Status:</strong> Viewing pending Revision{" "}
            {guide.current_revision_number}. Previously approved Revision{" "}
            {guide.approved_revision_number} remains available to apprentices until this revision
            is approved.
          </div>
        )}

      {roleMode !== "apprentice" && missingFields.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <strong>Missing Information ({missingFields.length} fields need review):</strong>{" "}
          {missingFields.map((f) => f.replace(/_/g, " ")).join(", ")}.
        </div>
      )}

      <ElectricalSafetyAlert texts={safetyTexts} isElectrician={terminology.isElectrician} />

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <h2 className="font-heading text-base font-bold text-[#172536]">
          Attribution, Equipment &amp; Review Metadata
        </h2>
        <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs text-[#777B80]">Worker Attribution</dt>
            <dd className="mt-0.5 font-medium text-[#172536]">
              {guide.author_name || "Not provided."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#777B80]">Workshop Information</dt>
            <dd className="mt-0.5 font-medium text-[#172536]">
              {guide.workshop_name || "Not provided."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#777B80]">{terminology.equipmentLabel}</dt>
            <dd className="mt-0.5 font-medium text-[#172536]">
              {activeRev?.equipment_details || "Not provided."}
            </dd>
            {sources.equipment_details && (
              <div className="text-[11px] text-[#777B80]">Source: {sources.equipment_details}</div>
            )}
          </div>
          <div>
            <dt className="text-xs text-[#777B80]">
              {terminology.isElectrician ? "Circuit or Equipment Location" : "Problem Location"}
            </dt>
            <dd className="mt-0.5 font-medium text-[#172536]">
              {activeRev?.circuit_or_location || "Not provided."}
            </dd>
            {sources.circuit_or_location && (
              <div className="text-[11px] text-[#777B80]">Source: {sources.circuit_or_location}</div>
            )}
          </div>
          <div>
            <dt className="text-xs text-[#777B80]">{terminology.conditionsLabel}</dt>
            <dd className="mt-0.5 font-medium text-[#172536]">
              {activeRev?.conditions || "Not provided."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#777B80]">
              {terminology.isElectrician ? "Qualified Reviewer Information" : "Reviewer"}
            </dt>
            <dd className="mt-0.5 font-medium text-[#172536]">
              {activeRev?.reviewer_name_snapshot
                ? `${activeRev.reviewer_name_snapshot} (${(activeRev.reviewer_role_snapshot ?? "reviewer").replace(/_/g, " ")})`
                : "Not provided."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#777B80]">Created / Modified</dt>
            <dd className="mt-0.5 text-xs text-[#172536]">
              Created: {new Date(guide.created_at).toLocaleString()} · Updated:{" "}
              {new Date(guide.updated_at).toLocaleString()}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            {terminology.problemLabel}
          </h2>
          {sources.problem_description && (
            <span className="rounded bg-[#F7F6F2] px-2 py-0.5 text-[11px] text-[#777B80]">
              Source: {sources.problem_description}
            </span>
          )}
        </div>
        <p className="mt-2 text-sm text-[#172536]">
          {activeRev?.problem_description || "Not provided."}
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <StringListSection
          title={terminology.symptomsLabel}
          items={activeRev?.symptoms ?? []}
          sourceNote={sources.symptoms}
        />
        <StringListSection
          title={terminology.observationsLabel}
          items={activeRev?.diagnostic_observations ?? []}
          sourceNote={sources.diagnostic_observations}
          tone="observation"
        />
        <StringListSection
          title={`${terminology.causesLabel} (Unconfirmed Hypotheses)`}
          items={activeRev?.possible_causes ?? []}
          sourceNote={sources.possible_causes}
          tone="hypothesis"
        />
        <StringListSection
          title={`${terminology.findingsLabel} (Verified Diagnosis)`}
          items={activeRev?.confirmed_findings ?? []}
          sourceNote={sources.confirmed_findings}
          tone="confirmed"
        />
      </div>

      {terminology.isElectrician && (
        <StringListSection
          title="Diagnostic History"
          items={activeRev?.diagnostic_history ?? []}
          sourceNote={sources.diagnostic_history}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <StringListSection
          title="Tools &amp; Equipment Required"
          items={activeRev?.tools_required ?? []}
          sourceNote={sources.tools_required}
        />
        <StringListSection
          title={terminology.safetyHeading}
          items={activeRev?.safety_warnings ?? []}
          sourceNote={sources.safety_warnings}
          tone="warning"
        />
      </div>

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            {terminology.isElectrician ? "Work Performed (De-energized Procedure)" : "Repair Procedure"}
          </h2>
          {sources.steps && (
            <span className="rounded bg-[#F7F6F2] px-2 py-0.5 text-[11px] text-[#777B80]">
              Source: {sources.steps}
            </span>
          )}
        </div>
        {!activeRev || activeRev.steps.length === 0 ? (
          <p className="mt-2 text-sm italic text-[#777B80]">Not provided.</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {activeRev.steps.map((step) => (
              <li
                key={step.step_number}
                className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-4"
              >
                <div className="font-heading text-xs font-bold uppercase text-[#416B8A]">
                  Step {step.step_number}
                </div>
                <p className="mt-1 text-sm text-[#172536]">{step.instruction}</p>
                <div className="mt-1.5 text-xs text-[#777B80]">
                  <strong>Provenance / Check:</strong> {step.check_point || "Not provided."}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-[#172536]">
              {terminology.verificationLabel}
            </h2>
            {sources.verification_notes && (
              <span className="rounded bg-[#F7F6F2] px-2 py-0.5 text-[11px] text-[#777B80]">
                Source: {sources.verification_notes}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm text-[#172536]">
            {activeRev?.verification_notes || "Not provided."}
          </p>
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            Original Interview Transcript
          </h2>
          {guide.source_transcript_text ? (
            <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#F7F6F2] p-3 text-xs text-[#172536]">
              {guide.source_transcript_text}
            </pre>
          ) : (
            <p className="mt-2 text-sm italic text-[#777B80]">Not provided.</p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
