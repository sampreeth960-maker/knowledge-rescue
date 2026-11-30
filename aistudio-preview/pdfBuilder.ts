/**
 * AI Studio Preview-Only Compatibility Layer — Ephemeral A4 PDF Generator (PDFKit).
 *
 * Produces real A4 PDF binaries in memory for preview and download inside AI Studio
 * where Python/ReportLab/uharfbuzz cannot run. Clearly stamps the generator engine as
 * "aistudio_preview_pdfkit_ephemeral" and does not claim persistent disk storage or
 * complex Indic HarfBuzz shaping.
 */

import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import type { GuideRevision, KnowledgeGuide, PdfDocumentMode } from "./types.ts";

export interface BuiltPdfResult {
  buffer: Buffer;
  sha256: string;
  pageCount: number;
  sizeBytes: number;
}

export async function renderPreviewGuidePdf(params: {
  guide: KnowledgeGuide;
  revision: GuideRevision;
  documentMode: PdfDocumentMode;
}): Promise<BuiltPdfResult> {
  const { guide, revision, documentMode } = params;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      bufferPages: true,
      info: {
        Title: revision.title,
        Author: guide.author_name ?? "Knowledge Rescue",
        Subject: `${guide.trade_name ?? "Skilled Trade"} — Revision ${revision.revision_number}`,
        Creator: "Knowledge Rescue AI Studio Preview Adapter (pdfkit)",
      },
    });

    const chunks: Buffer[] = [];
    let finalPageCount = 1;
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", (err: Error) => reject(err));
    doc.on("end", () => {
      const buffer = Buffer.concat(chunks);
      const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
      resolve({
        buffer,
        sha256,
        pageCount: finalPageCount,
        sizeBytes: buffer.length,
      });
    });

    const isApproved = revision.approval_status_at_revision === "approved";

    // Header banner
    doc
      .rect(48, 40, 499, 58)
      .fill("#0c2f35");
    doc
      .fillColor("#eef2ec")
      .font("Helvetica-Bold")
      .fontSize(15)
      .text("KNOWLEDGE RESCUE — TRADE KNOWLEDGE GUIDE", 62, 52);
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#cdc8f6")
      .text(
        `AI STUDIO PREVIEW EXPORT (EPHEMERAL IN-MEMORY PDFKIT) · MODE: ${documentMode.toUpperCase()} · STATUS: ${
          isApproved ? "APPROVED" : "NOT APPROVED (" + revision.approval_status_at_revision.toUpperCase() + ")"
        }`,
        62,
        74
      );

    doc.moveDown(3);

    // Status stamp if unapproved
    if (!isApproved) {
      doc
        .rect(48, doc.y, 499, 26)
        .fill("#fcfaf2")
        .stroke("#8c7b33");
      doc
        .fillColor("#8c7b33")
        .font("Helvetica-Bold")
        .fontSize(10)
        .text(
          "NOT APPROVED — DRAFT / PENDING REVIEW ONLY (INACCESSIBLE TO APPRENTICES)",
          58,
          doc.y - 18
        );
      doc.moveDown(1.4);
    }

    // Guide Title & Metadata
    doc.fillColor("#10292d").font("Helvetica-Bold").fontSize(16).text(revision.title);
    doc.moveDown(0.4);
    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor("#66726f")
      .text(
        `Guide #${guide.id} · Revision #${revision.revision_number} · Trade: ${
          guide.trade_name ?? "Skilled Trade"
        } · Capture Language: ${guide.language_code.toUpperCase()} · Author: ${
          guide.author_name ?? "Senior Technician"
        }`
      );
    if (revision.summary) {
      doc.moveDown(0.5);
      doc.fillColor("#10292d").fontSize(10).text(revision.summary);
    }
    doc.moveDown(0.8);

    const writeSection = (heading: string, body: string | string[]) => {
      const items = Array.isArray(body) ? body.filter(Boolean) : body.trim() ? [body.trim()] : [];
      if (items.length === 0) return;

      if (doc.y > 720) doc.addPage();
      doc.fillColor("#0f3238").font("Helvetica-Bold").fontSize(11).text(heading);
      doc.moveDown(0.25);
      doc.fillColor("#10292d").font("Helvetica").fontSize(9.5);
      for (const item of items) {
        doc.text(Array.isArray(body) ? `• ${item}` : item, { indent: Array.isArray(body) ? 10 : 0 });
      }
      doc.moveDown(0.6);
    };

    // Safety Warnings first (prominent)
    if (revision.safety_warnings.length > 0) {
      doc.fillColor("#991b1b").font("Helvetica-Bold").fontSize(11).text("SAFETY WARNINGS & ISOLATION");
      doc.moveDown(0.25);
      doc.fillColor("#7f1d1d").font("Helvetica").fontSize(9.5);
      for (const w of revision.safety_warnings) {
        doc.text(`! ${w}`, { indent: 8 });
      }
      doc.moveDown(0.7);
    }

    writeSection("Equipment / System Details", revision.equipment_details);
    writeSection("Circuit / Location", revision.circuit_or_location);
    writeSection("Problem Description", revision.problem_description);
    writeSection("Operating Conditions", revision.conditions);
    writeSection("Observed Symptoms", revision.symptoms);
    writeSection("Diagnostic Observations", revision.diagnostic_observations);
    writeSection("Possible Causes (Suspected)", revision.possible_causes);
    writeSection("Confirmed Findings", revision.confirmed_findings);
    writeSection("Tools & Equipment Required", revision.tools_required);

    if (revision.steps.length > 0) {
      if (doc.y > 700) doc.addPage();
      doc.fillColor("#0f3238").font("Helvetica-Bold").fontSize(11).text("Step-by-Step Procedure");
      doc.moveDown(0.3);
      doc.fillColor("#10292d").font("Helvetica").fontSize(9.5);
      for (const step of revision.steps) {
        doc.font("Helvetica-Bold").text(`Step ${step.step_number}: `, { continued: true });
        doc.font("Helvetica").text(step.instruction);
        if (step.check_point) {
          doc.fillColor("#66726f").fontSize(8.5).text(`   Check point: ${step.check_point}`);
          doc.fillColor("#10292d").fontSize(9.5);
        }
        doc.moveDown(0.2);
      }
      doc.moveDown(0.5);
    }

    writeSection("Post-Work Verification Notes", revision.verification_notes);

    // Footer on every page
    const range = doc.bufferedPageRange();
    finalPageCount = Math.max(1, range.count);
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#66726f")
        .text(
          `Knowledge Rescue · AI Studio Preview Adapter (ephemeral in-memory; original ReportLab/SQLite backend offline) · Page ${
            i + 1
          } of ${range.count}`,
          48,
          790,
          { align: "center", width: 499 }
        );
    }

    doc.end();
  });
}
