import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiClient, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { GuideStatusBadge, OriginBadge } from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology } from "../utils/tradeTerminology";

export function PdfPreviewPage() {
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

    const fetcher =
      roleMode === "apprentice"
        ? apiClient.getApprenticeGuide(guideId)
        : apiClient.getGuide(guideId);

    fetcher
      .then((g) => {
        if (mounted) setGuide(g);
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : "Failed to load guide preview.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, roleMode]);

  const rev =
    roleMode === "apprentice"
      ? guide?.approved_revision ?? guide?.latest_revision
      : guide?.latest_revision ?? guide?.approved_revision;
  const terminology = getTradeTerminology(guide?.trade_slug);

  return (
    <AppShell
      title="Printable A4 Document Preview"
      subtitle="Clean A4 workshop reference layout using browser Print / Save as PDF."
      breadcrumbs={[
        { label: "Library", to: "/library" },
        { label: guide ? `Guide #${guide.id}` : "Preview", to: guide ? `/master/guide/${guide.id}` : undefined },
        { label: "PDF Preview" },
      ]}
    >
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#416B8A]/30 bg-white p-4">
        <div className="text-xs text-[#172536]">
          <strong>PDF Availability Notice:</strong> Server-side binary PDF file generation is
          deferred beyond Phase 2. Use <strong>Print / Save as PDF</strong> below to export this
          A4 sheet directly from your browser.
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!guide}
            onClick={() => window.print()}
            className="rounded-lg bg-[#172536] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172536]/90 disabled:opacity-50"
          >
            Print / Save as PDF
          </button>
          {guide && (
            <Link
              to={`/master/guide/${guide.id}`}
              className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3 py-2 text-xs font-semibold text-[#172536]"
            >
              Back to Guide
            </Link>
          )}
        </div>
      </div>

      {loading && (
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 text-sm text-[#777B80]">
          Preparing A4 document preview...
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      {guide && rev && (
        <article className="a4-sheet mx-auto max-w-[794px] rounded-xl border border-[#E7E5DF] bg-white p-8 shadow-sm sm:p-12">
          <header className="border-b-2 border-[#172536] pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-heading text-xs font-bold uppercase tracking-widest text-[#416B8A]">
                Knowledge Rescue · Workshop Field Guide
              </span>
              <div className="flex items-center gap-2">
                <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
                <GuideStatusBadge status={guide.status} />
              </div>
            </div>
            <h2 className="mt-2 font-heading text-2xl font-bold text-[#172536]">
              {rev.title}
            </h2>
            <p className="mt-1 text-sm text-[#777B80]">{rev.summary}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E7E5DF] pt-3 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-[#777B80]">Trade</dt>
                <dd className="font-semibold text-[#172536]">{guide.trade_name ?? "Not provided"}</dd>
              </div>
              <div>
                <dt className="text-[#777B80]">Contributor</dt>
                <dd className="font-semibold text-[#172536]">{guide.author_name ?? "Not provided"}</dd>
              </div>
              <div>
                <dt className="text-[#777B80]">Workshop</dt>
                <dd className="font-semibold text-[#172536]">{guide.workshop_name ?? "Not provided"}</dd>
              </div>
              <div>
                <dt className="text-[#777B80]">Revision / Lang</dt>
                <dd className="font-semibold text-[#172536]">
                  Rev {rev.revision_number} · {guide.language_code.toUpperCase()}
                </dd>
              </div>
            </dl>
          </header>

          <div className="mt-6 space-y-5 text-sm">
            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#416B8A]">
                {terminology.equipmentLabel}
              </h3>
              <p className="mt-1">{rev.equipment_details || "Not provided"}</p>
            </div>

            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#416B8A]">
                {terminology.problemLabel}
              </h3>
              <p className="mt-1">{rev.problem_description || "Not provided"}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#416B8A]">
                  {terminology.symptomsLabel}
                </h3>
                <p className="mt-1">
                  {rev.symptoms.length > 0 ? rev.symptoms.join("; ") : "Not provided"}
                </p>
              </div>
              <div>
                <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#416B8A]">
                  Tools Required
                </h3>
                <p className="mt-1">
                  {rev.tools_required.length > 0 ? rev.tools_required.join(", ") : "Not provided"}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5">
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-amber-900">
                {terminology.safetyHeading}
              </h3>
              <p className="mt-1 text-amber-950">
                {rev.safety_warnings.length > 0 ? rev.safety_warnings.join(" · ") : "Not provided"}
              </p>
            </div>

            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#416B8A]">
                Procedure Steps
              </h3>
              {rev.steps.length === 0 ? (
                <p className="mt-1 italic text-[#777B80]">Not provided</p>
              ) : (
                <ol className="mt-2 list-decimal space-y-2 pl-5">
                  {rev.steps.map((s) => (
                    <li key={s.step_number}>
                      <span className="font-medium">{s.instruction}</span>
                      {s.check_point && (
                        <span className="block text-xs text-[#777B80]">
                          Check: {s.check_point}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#416B8A]">
                {terminology.verificationLabel}
              </h3>
              <p className="mt-1">{rev.verification_notes || "Not provided"}</p>
            </div>

            <div className="border-t border-[#E7E5DF] pt-4">
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#777B80]">
                Original Worker Transcript
              </h3>
              <pre className="mt-1.5 whitespace-pre-wrap rounded bg-[#F7F6F2] p-3 text-xs text-[#172536]">
                {guide.source_transcript_text || "Not provided"}
              </pre>
            </div>
          </div>
        </article>
      )}
    </AppShell>
  );
}
