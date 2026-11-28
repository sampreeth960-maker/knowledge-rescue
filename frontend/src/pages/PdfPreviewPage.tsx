import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  apiClient,
  GuideRevision,
  KnowledgeGuide,
  PdfDocumentMode,
  PdfDocumentRecord,
} from "../api/client";
import { AppShell } from "../components/AppShell";
import { GuideStatusBadge, OriginBadge } from "../components/StatusBadges";
import { TealLabel } from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";

export function PdfPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const { roleMode, setNotification } = useAppContext();

  const [guide, setGuide] = useState<KnowledgeGuide | null>(null);
  const [revisions, setRevisions] = useState<GuideRevision[]>([]);
  const [pdfs, setPdfs] = useState<PdfDocumentRecord[]>([]);
  const [selectedPdf, setSelectedPdf] = useState<PdfDocumentRecord | null>(null);

  const [selectedRevisionNo, setSelectedRevisionNo] = useState<number | undefined>(undefined);
  const [documentMode, setDocumentMode] = useState<PdfDocumentMode>("original");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    const guideId = Number(id);
    if (!guideId) {
      setError("Invalid guide ID.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const guideData =
        roleMode === "apprentice"
          ? await apiClient.getApprenticeGuide(guideId)
          : await apiClient.getGuide(guideId);
      setGuide(guideData);

      const revList =
        roleMode === "apprentice"
          ? guideData.approved_revision
            ? [guideData.approved_revision]
            : []
          : await apiClient.getGuideRevisions(guideId);
      setRevisions(revList);
      setSelectedRevisionNo(
        roleMode === "apprentice"
          ? guideData.approved_revision_number ?? undefined
          : guideData.current_revision_number
      );

      const pdfList = await apiClient.listGuidePdfs(guideId, roleMode);
      setPdfs(pdfList);
      setSelectedPdf(pdfList[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load PDF workspace.");
    } finally {
      setLoading(false);
    }
  }, [id, roleMode]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleGeneratePdf = async () => {
    if (!guide) return;
    setGenerating(true);
    setError(null);
    try {
      const generated = await apiClient.generateGuidePdf(guide.id, {
        revision_number: selectedRevisionNo,
        document_mode: documentMode,
        audience: roleMode,
      });
      const updatedList = await apiClient.listGuidePdfs(guide.id, roleMode);
      setPdfs(updatedList);
      setSelectedPdf(generated);
      setNotification(
        `Generated A4 PDF (${generated.file_name}, ${generated.page_count} page(s)).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const previewUrl = selectedPdf
    ? apiClient.getPdfPreviewUrl(selectedPdf.id, roleMode)
    : null;
  const downloadUrl = selectedPdf
    ? apiClient.getPdfDownloadUrl(selectedPdf.id, roleMode)
    : null;

  const isTranslationNoticeNeeded =
    guide &&
    guide.language_code !== "en" &&
    (documentMode === "english" || documentMode === "bilingual");

  return (
    <AppShell
      title="Server-Side PDF Generation & Preview"
      subtitle="Generate, inspect, and download persistent ReportLab A4 PDF documents stored on disk with SHA-256 verification."
      breadcrumbs={[
        { label: "Library", to: "/library" },
        {
          label: guide ? `Guide #${guide.id}` : "Guide",
          to: guide ? `/master/guide/${guide.id}` : undefined,
        },
        { label: "PDF Document" },
      ]}
    >
      {loading && (
        <div className="kr-paper p-6 text-sm text-[#66726f]">
          Loading guide and persistent PDF records...
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </div>
      )}

      {guide && (
        <>
          <section className="kr-paper space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <TealLabel>ReportLab A4 Export</TealLabel>
                  <GuideStatusBadge status={guide.status} />
                  <OriginBadge originType={guide.origin_type} isDemo={guide.is_demo} />
                  <span className="text-xs text-[#66726f]">
                    {guide.trade_name} · Capture Lang: {guide.language_code.toUpperCase()}
                  </span>
                </div>
                <h2 className="kr-h2 mt-2 !text-2xl">{guide.title}</h2>
              </div>

              <Link
                to={`/master/guide/${guide.id}`}
                className="kr-btn kr-btn-ghost !min-h-[36px] !px-4 text-xs"
              >
                Back to Guide Detail
              </Link>
            </div>

            {guide.status !== "approved" && roleMode !== "apprentice" && (
              <div className="rounded-xl border border-[#8c7b33]/40 bg-[#fcfaf2] p-3.5 text-xs text-[#10292d]">
                <strong className="text-[#8c7b33]">Not Approved Notice:</strong> Unapproved or draft
                revisions are stamped <strong>NOT APPROVED</strong> in the generated PDF and remain
                inaccessible to apprentices.
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pdf-rev-select" className="block text-xs font-medium text-[#10292d]">
                  Guide Revision
                </label>
                <select
                  id="pdf-rev-select"
                  value={selectedRevisionNo ?? ""}
                  onChange={(e) => setSelectedRevisionNo(Number(e.target.value))}
                  disabled={roleMode === "apprentice"}
                  className="kr-input mt-1.5 disabled:bg-[#f5f4ee]"
                >
                  {revisions.map((r) => (
                    <option key={r.id} value={r.revision_number}>
                      Revision #{r.revision_number} ({r.approval_status_at_revision})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pdf-lang-mode" className="block text-xs font-medium text-[#10292d]">
                  Document Language Option
                </label>
                <select
                  id="pdf-lang-mode"
                  value={documentMode}
                  onChange={(e) => setDocumentMode(e.target.value as PdfDocumentMode)}
                  className="kr-input mt-1.5"
                >
                  <option value="original">
                    Original Language ({guide.language_code.toUpperCase()})
                  </option>
                  <option value="english">
                    English Labels (Original Content · No AI Translation)
                  </option>
                  <option value="bilingual">
                    Bilingual Layout (Original Content + English Headers)
                  </option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={generating || !selectedRevisionNo}
                  onClick={() => void handleGeneratePdf()}
                  className="kr-btn kr-btn-dark w-full"
                >
                  {generating ? "Generating PDF..." : "Generate A4 PDF"}
                </button>
              </div>
            </div>

            {isTranslationNoticeNeeded && (
              <div role="status" className="kr-paper-soft p-3.5 text-xs text-[#10292d]">
                <strong>Translation Availability Notice:</strong> Reviewed English translation is
                not available for non-English worker statements. This export applies English
                section labels while preserving original {guide.language_code.toUpperCase()}{" "}
                statements verbatim without machine translation.
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-12">
            <section className="kr-paper space-y-4 p-5 lg:col-span-4">
              <h3 className="text-base font-semibold tracking-tight text-[#10292d]">
                Generated PDF Documents ({pdfs.length})
              </h3>
              {pdfs.length === 0 ? (
                <p className="text-sm text-[#66726f]">
                  No server-side PDF has been generated for this guide yet. Click{" "}
                  <strong>Generate A4 PDF</strong> above to build and store one.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {pdfs.map((doc) => (
                    <li key={doc.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedPdf(doc)}
                        className={`w-full rounded-xl border p-3 text-left text-xs transition ${selectedPdf?.id === doc.id
                          ? "border-[#0f3238] bg-[#f5f4ee]"
                          : "border-[#e2e0d6] bg-white hover:bg-[#faf9f6]"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold text-[#10292d]">
                          <span>
                            Doc #{doc.id} · Rev {doc.revision_number} ({doc.document_mode})
                          </span>
                          <span className="rounded-full border border-[#e2e0d6] bg-white px-2 py-0.5 text-[10px] text-[#0f3238]">
                            {doc.approval_status_at_generation}
                          </span>
                        </div>
                        <div className="kr-tabular mt-1 text-[#66726f]">
                          {doc.page_count} page(s) · {(doc.file_size_bytes / 1024).toFixed(1)} KB
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {selectedPdf && (
                <div className="space-y-2 border-t border-[#e2e0d6] pt-4 text-xs">
                  <div className="text-sm font-semibold text-[#10292d]">Document Metadata</div>
                  <dl className="space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#66726f]">Document ID</dt>
                      <dd className="kr-tabular font-medium text-[#10292d]">#{selectedPdf.id}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#66726f]">Revision / Status</dt>
                      <dd className="font-medium text-[#10292d]">
                        Rev {selectedPdf.revision_number} ({selectedPdf.approval_status_at_generation})
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#66726f]">Language / Mode</dt>
                      <dd className="font-medium text-[#10292d]">
                        {selectedPdf.language_code.toUpperCase()} · {selectedPdf.document_mode}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#66726f]">Document Type</dt>
                      <dd className="font-medium text-[#10292d]">{selectedPdf.document_type}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#66726f]">Engine</dt>
                      <dd className="font-medium text-[#10292d]">
                        {selectedPdf.generator_engine}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#66726f]">SHA-256 Checksum</dt>
                      <dd className="mt-0.5 break-all font-mono text-[10px] text-[#10292d]">
                        {selectedPdf.sha256_checksum}
                      </dd>
                    </div>
                  </dl>

                  {downloadUrl && (
                    <a
                      href={downloadUrl}
                      download={selectedPdf.file_name}
                      className="kr-btn kr-btn-dark mt-3 w-full text-xs"
                    >
                      Download A4 PDF ({selectedPdf.file_name})
                    </a>
                  )}
                </div>
              )}
            </section>

            <section className="kr-paper p-5 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e0d6] pb-3">
                <h3 className="text-base font-semibold tracking-tight text-[#10292d]">
                  Live PDF Preview
                </h3>
                {previewUrl && (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-[#0f3238] hover:underline"
                  >
                    Open PDF in new tab →
                  </a>
                )}
              </div>

              {previewUrl ? (
                <iframe
                  title="Generated A4 PDF Preview"
                  src={previewUrl}
                  className="mt-4 h-[720px] w-full rounded-xl border border-[#e2e0d6] bg-[#faf9f6]"
                />
              ) : (
                <div className="mt-4 flex h-64 items-center justify-center rounded-xl border border-dashed border-[#e2e0d6] bg-[#faf9f6] p-6 text-center text-sm text-[#66726f]">
                  No PDF selected. Generate an A4 PDF on the left to preview and download it.
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}
