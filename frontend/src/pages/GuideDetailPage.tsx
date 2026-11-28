import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiClient, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import {
  ElectricalSafetyAlert,
  GuideStatusBadge,
  OriginBadge,
} from "../components/StatusBadges";
import { TealLabel } from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology, TRADE_METADATA_LABELS } from "../utils/tradeTerminology";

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
      ? "border-[#2f7d57]/30 bg-[#2f7d57]/5"
      : tone === "hypothesis"
        ? "border-[#cdc8f6] bg-[#cdc8f6]/15"
        : tone === "warning"
          ? "border-[#8c7b33]/40 bg-[#fcfaf2]"
          : "border-[#e2e0d6] bg-[#faf9f6]";

  return (
    <section className={`rounded-2xl border p-5 ${toneBorder}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold tracking-tight text-[#10292d]">{title}</h3>
        {sourceNote && (
          <span className="rounded-full border border-[#e2e0d6] bg-white px-2.5 py-0.5 text-[11px] text-[#66726f]">
            Source: {sourceNote}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-sm italic text-[#66726f]">Not provided.</p>
      ) : (
        <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-[#10292d]">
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
  const { authUser, round2DemoAccess, roleMode } = useAppContext();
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
        <div className="kr-paper p-6 text-sm text-[#66726f]">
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
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-5 text-sm text-red-900"
        >
          {error || "Knowledge guide could not be loaded."}
        </div>
        <div className="flex flex-wrap gap-3">
          {!authUser && !round2DemoAccess && (
            <Link
              to={`/login?next=${encodeURIComponent(`/master/guide/${id ?? ""}`)}`}
              className="kr-btn kr-btn-lilac"
            >
              Sign In
            </Link>
          )}
          <Link to="/library" className="kr-btn kr-btn-dark">
            Back to Knowledge Library
          </Link>
        </div>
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
        {
          label: roleMode === "apprentice" ? "Apprentice" : "Master",
          to: roleMode === "apprentice" ? "/apprentice" : "/master",
        },
        { label: "Library", to: "/library" },
        { label: `Guide #${guide.id}` },
      ]}
    >
      <div className="kr-paper flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <GuideStatusBadge status={guide.status} />
          <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
          <span className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-3 py-0.5 text-xs font-medium text-[#10292d]">
            {guide.trade_name ?? "Trade"}
          </span>
          <span className="font-mono text-[11px] text-[#66726f]">
            Rev {activeRev?.revision_number ?? guide.current_revision_number} · Lang:{" "}
            {guide.language_code.toUpperCase()}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {roleMode === "master" && (
            <>
              <Link
                to={`/master/guide/${guide.id}/edit`}
                className="kr-btn kr-btn-ghost !min-h-[34px] !px-4 text-xs"
              >
                Edit Guide
              </Link>
              <Link
                to={`/master/guide/${guide.id}/approve`}
                className="kr-btn kr-btn-dark !min-h-[34px] !px-4 text-xs"
              >
                Review &amp; Approve
              </Link>
            </>
          )}
          <Link
            to={`/pdf/${guide.id}`}
            className="kr-btn kr-btn-lilac !min-h-[34px] !px-4 text-xs"
          >
            Print / PDF Preview
          </Link>
        </div>
      </div>

      {roleMode !== "apprentice" &&
        guide.status !== "approved" &&
        guide.approved_revision_number !== null && (
          <div className="kr-paper p-4 text-xs text-[#10292d]">
            <strong>Revision Status:</strong> Viewing pending Revision{" "}
            {guide.current_revision_number}. Previously approved Revision{" "}
            {guide.approved_revision_number} remains available to apprentices until this revision
            is approved.
          </div>
        )}

      {roleMode !== "apprentice" && missingFields.length > 0 && (
        <div className="rounded-2xl border border-[#8c7b33]/40 bg-[#fcfaf2] p-4 text-xs text-[#10292d]">
          <strong className="text-[#8c7b33]">
            Missing Information ({missingFields.length} fields need review):
          </strong>{" "}
          {missingFields.map((f) => f.replace(/_/g, " ")).join(", ")}.
        </div>
      )}

      <ElectricalSafetyAlert
        texts={safetyTexts}
        isElectrician={terminology.isElectrician}
        tradeSlug={guide.trade_slug}
      />

      <section className="kr-paper p-6">
        <TealLabel>Provenance &amp; Context</TealLabel>
        <h2 className="mt-2 text-base font-semibold tracking-tight text-[#10292d]">
          Attribution, Equipment &amp; Review Metadata
        </h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs text-[#66726f]">Worker Attribution</dt>
            <dd className="mt-0.5 font-medium text-[#10292d]">
              {guide.author_name || "Not provided."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#66726f]">Workshop Information</dt>
            <dd className="mt-0.5 font-medium text-[#10292d]">
              {guide.workshop_name || "Not provided."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#66726f]">{terminology.equipmentLabel}</dt>
            <dd className="mt-0.5 font-medium text-[#10292d]">
              {activeRev?.equipment_details || "Not provided."}
            </dd>
            {sources.equipment_details && (
              <div className="text-[11px] text-[#66726f]">Source: {sources.equipment_details}</div>
            )}
          </div>
          <div>
            <dt className="text-xs text-[#66726f]">{terminology.locationLabel}</dt>
            <dd className="mt-0.5 font-medium text-[#10292d]">
              {activeRev?.circuit_or_location || "Not provided."}
            </dd>
            {sources.circuit_or_location && (
              <div className="text-[11px] text-[#66726f]">
                Source: {sources.circuit_or_location}
              </div>
            )}
          </div>
          <div>
            <dt className="text-xs text-[#66726f]">{terminology.conditionsLabel}</dt>
            <dd className="mt-0.5 font-medium text-[#10292d]">
              {activeRev?.conditions || "Not provided."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#66726f]">
              {terminology.isElectrician ? "Qualified Reviewer Information" : "Reviewer"}
            </dt>
            <dd className="mt-0.5 font-medium text-[#10292d]">
              {activeRev?.reviewer_name_snapshot
                ? `${activeRev.reviewer_name_snapshot} (${(activeRev.reviewer_role_snapshot ?? "reviewer").replace(/_/g, " ")})`
                : "Not provided."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#66726f]">Created / Modified</dt>
            <dd className="mt-0.5 text-xs text-[#10292d]">
              Created: {new Date(guide.created_at).toLocaleString()} · Updated:{" "}
              {new Date(guide.updated_at).toLocaleString()}
            </dd>
          </div>
        </dl>
      </section>

      <section className="kr-paper p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
            {terminology.problemLabel}
          </h2>
          {sources.problem_description && (
            <span className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-2.5 py-0.5 text-[11px] text-[#66726f]">
              Source: {sources.problem_description}
            </span>
          )}
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-[#10292d]">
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

      {activeRev?.trade_metadata && Object.keys(activeRev.trade_metadata).length > 0 && (
        <section className="kr-paper p-6">
          <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
            {terminology.displayName} Trade Specifications
          </h2>
          <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(activeRev.trade_metadata).map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-[#66726f]">
                  {TRADE_METADATA_LABELS[k] ?? k.replace(/_/g, " ")}
                </dt>
                <dd className="mt-0.5 font-medium text-[#10292d]">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {(terminology.isElectrician || (activeRev?.diagnostic_history?.length ?? 0) > 0) && (
        <StringListSection
          title={terminology.historyHeading}
          items={activeRev?.diagnostic_history ?? []}
          sourceNote={sources.diagnostic_history}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <StringListSection
          title="Tools & Equipment Required"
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

      <section className="kr-paper p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
            {terminology.procedureLabel}
          </h2>
          {sources.steps && (
            <span className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-2.5 py-0.5 text-[11px] text-[#66726f]">
              Source: {sources.steps}
            </span>
          )}
        </div>
        {!activeRev || activeRev.steps.length === 0 ? (
          <p className="mt-2 text-sm italic text-[#66726f]">Not provided.</p>
        ) : (
          <ol className="mt-4 space-y-3">
            {activeRev.steps.map((step) => (
              <li key={step.step_number} className="kr-paper-soft p-4">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8c7b33]">
                  Step {step.step_number}
                </div>
                <p className="mt-1 text-sm text-[#10292d]">{step.instruction}</p>
                <div className="mt-1.5 text-xs text-[#66726f]">
                  <strong>Provenance / Check:</strong> {step.check_point || "Not provided."}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="kr-paper p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
              {terminology.verificationLabel}
            </h2>
            {sources.verification_notes && (
              <span className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-2.5 py-0.5 text-[11px] text-[#66726f]">
                Source: {sources.verification_notes}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm text-[#10292d]">
            {activeRev?.verification_notes || "Not provided."}
          </p>
        </section>

        <section className="kr-paper p-6">
          <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
            Original Interview Transcript
          </h2>
          {guide.source_transcript_text ? (
            <pre className="mt-3 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#e2e0d6] bg-[#faf9f6] p-3.5 text-xs text-[#10292d]">
              {guide.source_transcript_text}
            </pre>
          ) : (
            <p className="mt-2 text-sm italic text-[#66726f]">Not provided.</p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
