"""Trade-specific A4 ReportLab PDF templates for all five supported trades."""

from io import BytesIO
from typing import Any, Dict, List

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.models.knowledge import GuideRevision, KnowledgeGuide
from app.services.pdf.fonts import PALETTE, build_pdf_styles, format_mixed_script_markup
from app.services.trade_profiles import (
    STANDARD_TRADE_SAFETY_POLICY,
    TRADE_FIELD_LABELS,
)


def _has_non_ascii(text: str) -> bool:
    return any(ord(ch) > 127 for ch in text)


def _p(text: str, style, *, bold: bool = False) -> Paragraph:
    return Paragraph(format_mixed_script_markup(text, bold=bold), style)


def _list_block(
    title: str,
    items: List[str],
    styles: Dict[str, Any],
    *,
    source_note: str = "",
    ordered: bool = False,
) -> List[Any]:
    flow: List[Any] = [_p(title, styles["section_heading"], bold=True)]
    if source_note:
        flow.append(_p(f"Source / Provenance: {source_note}", styles["muted"]))
    if not items:
        flow.append(_p("Not provided.", styles["muted"]))
        return flow

    for idx, item in enumerate(items, start=1):
        prefix = f"{idx}. " if ordered else "• "
        flow.append(_p(f"{prefix}{item}", styles["body"]))
    return flow


def _draw_page_chrome(canvas, doc, *, guide_id: int, rev_no: int, banner_status: str) -> None:
    canvas.saveState()
    width, height = A4
    canvas.setStrokeColor(PALETTE["soft_border"])
    canvas.setLineWidth(0.6)
    canvas.line(16 * mm, height - 13 * mm, width - 16 * mm, height - 13 * mm)
    canvas.line(16 * mm, 13 * mm, width - 16 * mm, 13 * mm)

    canvas.setFont("NotoSansBold", 8)
    canvas.setFillColor(PALETTE["steel"])
    canvas.drawString(16 * mm, height - 10.5 * mm, "KNOWLEDGE RESCUE · PRACTICAL WORKFORCE ARCHIVE")

    canvas.setFont("NotoSans", 8)
    canvas.setFillColor(PALETTE["warm_grey"])
    canvas.drawRightString(
        width - 16 * mm,
        height - 10.5 * mm,
        f"Guide #{guide_id} · Rev {rev_no} · {banner_status}",
    )

    canvas.drawString(
        16 * mm,
        8.5 * mm,
        "Preserving Experience. Empowering the Next Generation. (Verified Attribution)",
    )
    canvas.drawRightString(width - 16 * mm, 8.5 * mm, f"Page {doc.page}")
    canvas.restoreState()


def render_guide_pdf_bytes(
    *,
    guide: KnowledgeGuide,
    revision: GuideRevision,
    revision_data: Dict[str, Any],
    document_mode: str,
) -> bytes:
    """Render a complete trade-specific A4 PDF document for any supported trade."""
    styles = build_pdf_styles()
    trade_slug = guide.trade.slug if guide.trade else "motorcycle-mechanics"
    is_elec = trade_slug == "electrical-work"
    is_carp = trade_slug == "carpentry"
    is_plumb = trade_slug == "plumbing"
    is_weld = trade_slug == "welding"

    rev_status = revision.approval_status_at_revision
    is_approved_rev = (
        rev_status == "approved"
        and guide.status != "archived"
        and not guide.is_demo
    )
    if guide.is_demo:
        status_banner = f"NOT APPROVED FOR FIELD USE — DEMONSTRATION SAMPLE ({rev_status.upper()})"
    elif rev_status == "approved":
        status_banner = "APPROVED FIELD KNOWLEDGE GUIDE"
    else:
        status_banner = f"NOT APPROVED — {rev_status.upper().replace('_', ' ')} PREVIEW"

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=revision.title,
        author=guide.author_worker.full_name if guide.author_worker else "Knowledge Rescue",
    )

    story: List[Any] = []

    # 1. Status & Branding Banner
    banner_bg = PALETTE["sage"] if is_approved_rev else PALETTE["amber_bg"]
    banner_text_color = PALETTE["white"] if is_approved_rev else PALETTE["danger_text"]
    banner_style = styles["body"].clone("BannerStyle")
    banner_style.textColor = banner_text_color
    banner_style.fontName = "NotoSansBold"
    banner_table = Table(
        [[_p(f"KNOWLEDGE RESCUE  |  {status_banner}", banner_style, bold=True)]],
        colWidths=[178 * mm],
    )
    banner_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), banner_bg),
                ("BOX", (0, 0), (-1, -1), 0.75, PALETTE["soft_border"]),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(banner_table)
    story.append(Spacer(1, 4 * mm))

    # 2. Title & Summary
    story.append(_p(revision.title, styles["title"], bold=True))
    if revision.summary:
        story.append(_p(revision.summary, styles["subtitle"]))

    # 3. Document Language & Translation Policy Notice
    transcript_text = ""
    if guide.source_session and guide.source_session.transcript:
        transcript_text = guide.source_session.transcript.raw_text or ""

    contains_non_english = _has_non_ascii(
        f"{revision.title} {revision.problem_description} {transcript_text}"
    )
    if document_mode in ("english", "bilingual") and (guide.language_code != "en" or contains_non_english):
        story.append(
            _p(
                f"Language & Translation Notice (Mode: {document_mode}): Reviewed English translation is unavailable for original non-English worker statements (source language: {guide.language_code}). Original worker wording is preserved verbatim without fabricated or silent translation.",
                styles["muted"],
            )
        )
    else:
        story.append(
            _p(
                f"Document Language Mode: {document_mode} · Original Capture Language: {guide.language_code.upper()}",
                styles["muted"],
            )
        )

    story.append(Spacer(1, 2 * mm))

    # 4. Metadata Grid
    author_override = (getattr(guide, "author_name_override", "") or "").strip()
    author_name = author_override or (
        guide.author_worker.full_name if guide.author_worker else "Not provided."
    )
    workshop_name = (
        guide.author_worker.workshop.name
        if guide.author_worker and guide.author_worker.workshop
        else "Not provided."
    )
    trade_name = guide.trade.name if guide.trade else "Skilled Trade"
    approved_date = (
        guide.approved_at.strftime("%Y-%m-%d %H:%M UTC")
        if guide.approved_at and rev_status == "approved"
        else "Not approved"
    )
    created_date = guide.created_at.strftime("%Y-%m-%d %H:%M UTC")

    worker_role_label = {
        "electrical-work": "Electrician Name",
        "carpentry": "Carpenter Name",
        "plumbing": "Plumber Name",
        "welding": "Welder / Fabricator Name",
    }.get(trade_slug, "Mechanic Name")

    equip_label = {
        "electrical-work": "Electrical System",
        "carpentry": "Wood / Board Material",
        "plumbing": "Pipe Material & Size",
        "welding": "Base Metal & Thickness",
    }.get(trade_slug, "Vehicle Make & Model")

    location_label = {
        "electrical-work": "Circuit / Equipment Location",
        "carpentry": "Work Type & Joint Method",
        "plumbing": "System Location & Fittings",
        "welding": "Task & Joint Position",
    }.get(trade_slug, "Problem Location")

    meta_rows = [
        [
            _p("Guide ID / Revision", styles["small_label"], bold=True),
            _p(f"Guide #{guide.id} · Revision #{revision.revision_number}", styles["body"]),
            _p("Trade / Status", styles["small_label"], bold=True),
            _p(f"{trade_name} · {rev_status.replace('_', ' ')}", styles["body"]),
        ],
        [
            _p(worker_role_label, styles["small_label"], bold=True),
            _p(author_name, styles["body"]),
            _p("Workshop Name", styles["small_label"], bold=True),
            _p(workshop_name, styles["body"]),
        ],
        [
            _p("Created Date", styles["small_label"], bold=True),
            _p(created_date, styles["body"]),
            _p("Approval Date", styles["small_label"], bold=True),
            _p(approved_date, styles["body"]),
        ],
        [
            _p(equip_label, styles["small_label"], bold=True),
            _p(revision.equipment_details or "Not provided.", styles["body"]),
            _p(location_label, styles["small_label"], bold=True),
            _p(revision.circuit_or_location or "Not provided.", styles["body"]),
        ],
    ]

    trade_metadata: Dict[str, Any] = revision_data.get("trade_metadata") or {}
    if trade_metadata:
        meta_items = [
            (TRADE_FIELD_LABELS.get(k, k.replace("_", " ").title()), str(v))
            for k, v in trade_metadata.items()
            if str(v).strip()
        ]
        for idx in range(0, len(meta_items), 2):
            k1, v1 = meta_items[idx]
            if idx + 1 < len(meta_items):
                k2, v2 = meta_items[idx + 1]
            else:
                k2, v2 = "Origin Classification", guide.origin_type.replace("_", " ")
            meta_rows.append(
                [
                    _p(k1, styles["small_label"], bold=True),
                    _p(v1, styles["body"]),
                    _p(k2, styles["small_label"], bold=True),
                    _p(v2, styles["body"]),
                ]
            )

    if is_elec:
        reviewer_info = (
            f"{revision.reviewer_name_snapshot} ({revision.reviewer_role_snapshot.replace('_', ' ')})"
            if revision.reviewer_name_snapshot
            else "Not provided."
        )
        meta_rows.append(
            [
                _p("Qualified Reviewer", styles["small_label"], bold=True),
                _p(reviewer_info, styles["body"]),
                _p("Origin Classification", styles["small_label"], bold=True),
                _p(guide.origin_type.replace("_", " "), styles["body"]),
            ]
        )

    meta_table = Table(meta_rows, colWidths=[35 * mm, 54 * mm, 38 * mm, 51 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), PALETTE["ivory"]),
                ("GRID", (0, 0), (-1, -1), 0.5, PALETTE["soft_border"]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 4 * mm))

    # 5. Prominent Trade Safety Block (Electrical mandatory block + Carpentry/Plumbing/Welding safety boxes)
    safety_warnings = list(revision_data.get("safety_warnings") or [])
    if is_elec or is_carp or is_plumb or is_weld:
        policy_banner = {
            "electrical-work": (
                "ELECTRICAL SAFETY POLICY: Never work on energized circuits. Apprentices and unqualified "
                "workers must stay clear of live equipment. Only competent, qualified personnel may isolate "
                "circuits when safe, prove dead with calibrated instruments, and approve electrical guides."
            ),
            "carpentry": STANDARD_TRADE_SAFETY_POLICY["carpentry"],
            "plumbing": STANDARD_TRADE_SAFETY_POLICY["plumbing"],
            "welding": STANDARD_TRADE_SAFETY_POLICY["welding"],
        }[trade_slug]
        heading_title = {
            "electrical-work": "MANDATORY ELECTRICAL SAFETY WARNINGS",
            "carpentry": "CARPENTRY POWER-TOOL, DUST & PPE SAFETY WARNINGS",
            "plumbing": "PLUMBING PRESSURE, CHEMICAL, CONFINED-SPACE & ELECTRICAL SAFETY",
            "welding": "WELDING ARC-FLASH, FIRE, FUME & GAS CYLINDER SAFETY",
        }[trade_slug]
        safety_lines = [policy_banner] + [
            w for w in safety_warnings if w != policy_banner
        ]
        safety_cells = [[_p(heading_title, styles["danger"], bold=True)]]
        for warn in safety_lines:
            safety_cells.append([_p(f"• {warn}", styles["warning_body"])])
        safety_table = Table(safety_cells, colWidths=[178 * mm])
        safety_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), PALETTE["danger_bg"]),
                    ("BOX", (0, 0), (-1, -1), 1.0, PALETTE["danger_border"]),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ]
            )
        )
        story.append(safety_table)
        story.append(Spacer(1, 3 * mm))

    sources: Dict[str, str] = revision_data.get("field_sources") or {}

    # 6. Core Problem & Operating Conditions
    story.append(
        _p(
            {
                "electrical-work": "Observed Fault",
                "carpentry": "Observed Defect or Problem",
                "plumbing": "Observed Leakage or Blockage",
                "welding": "Observed Weld Defect or Structural Issue",
            }.get(trade_slug, "Problem Description"),
            styles["section_heading"],
            bold=True,
        )
    )
    if sources.get("problem_description"):
        story.append(_p(f"Source: {sources['problem_description']}", styles["muted"]))
    story.append(_p(revision.problem_description or "Not provided.", styles["body"]))

    story.append(
        _p(
            {
                "electrical-work": "Operating Conditions and Load",
                "carpentry": "Dimensions & Work Conditions",
                "plumbing": "Water Supply / Drainage Type",
                "welding": "Welding Process, Equipment & Filler",
            }.get(trade_slug, "Operating Conditions"),
            styles["section_heading"],
            bold=True,
        )
    )
    if sources.get("conditions"):
        story.append(_p(f"Source: {sources['conditions']}", styles["muted"]))
    story.append(_p(revision.conditions or "Not provided.", styles["body"]))

    # 7. Symptoms, Observations, Diagnostic History, Causes, Confirmed Findings
    story.extend(
        _list_block(
            "Symptoms",
            revision_data.get("symptoms") or [],
            styles,
            source_note=sources.get("symptoms", ""),
        )
    )
    story.extend(
        _list_block(
            "Previous Observations" if is_elec else "Diagnostic Observations",
            revision_data.get("diagnostic_observations") or [],
            styles,
            source_note=sources.get("diagnostic_observations", ""),
        )
    )
    if is_elec or is_carp or is_plumb or is_weld:
        history_heading = {
            "electrical-work": "Diagnostic History",
            "carpentry": "Surface Finishing & Treatment",
            "plumbing": "Preventive Maintenance Guidance",
            "welding": "Finishing & Quality Inspection",
        }[trade_slug]
        story.extend(
            _list_block(
                history_heading,
                revision_data.get("diagnostic_history") or [],
                styles,
                source_note=sources.get("diagnostic_history", ""),
            )
        )
    story.extend(
        _list_block(
            "Suspected Causes (Unconfirmed Hypotheses)"
            if is_elec
            else "Possible Causes (Unconfirmed Hypotheses)",
            revision_data.get("possible_causes") or [],
            styles,
            source_note=sources.get("possible_causes", ""),
        )
    )
    story.extend(
        _list_block(
            "Confirmed Findings (Verified Diagnosis)",
            revision_data.get("confirmed_findings") or [],
            styles,
            source_note=sources.get("confirmed_findings", ""),
        )
    )

    # 8. Tools & Procedure
    story.extend(
        _list_block(
            "Tools and Equipment",
            revision_data.get("tools_required") or [],
            styles,
            source_note=sources.get("tools_required", ""),
        )
    )

    steps = revision_data.get("steps") or []
    step_lines = [
        f"{s['instruction']} (Check: {s['check_point'] or 'Not provided.'})"
        for s in steps
    ]
    story.extend(
        _list_block(
            {
                "electrical-work": "Work Performed (De-energized Procedure)",
                "carpentry": "Work & Finishing Procedure",
                "plumbing": "Inspection & Repair Procedure",
                "welding": "Preparation & Welding Procedure",
            }.get(trade_slug, "Repair Procedure"),
            step_lines,
            styles,
            source_note=sources.get("steps", ""),
            ordered=True,
        )
    )

    if trade_slug == "motorcycle-mechanics":
        story.extend(
            _list_block(
                "Safety Precautions",
                safety_warnings,
                styles,
                source_note=sources.get("safety_warnings", ""),
            )
        )

    # 9. Verification & Missing Information
    story.append(
        _p(
            {
                "electrical-work": "Verification",
                "carpentry": "Quality & Alignment Verification",
                "plumbing": "Pressure Testing & Verification",
                "welding": "Post-Weld Quality Verification",
            }.get(trade_slug, "Post-Repair Verification"),
            styles["section_heading"],
            bold=True,
        )
    )
    if sources.get("verification_notes"):
        story.append(_p(f"Source: {sources['verification_notes']}", styles["muted"]))
    story.append(_p(revision.verification_notes or "Not provided.", styles["body"]))

    missing_fields = revision_data.get("missing_fields") or []
    story.extend(
        _list_block(
            "Missing Information (Unfilled / Pending Capture)",
            [m.replace("_", " ") for m in missing_fields],
            styles,
        )
    )

    # 10. Source / Provenance Summary & Original Interview Transcript
    if sources:
        prov_lines = [f"{k.replace('_', ' ')}: {v}" for k, v in sources.items()]
        story.extend(_list_block("Source & Provenance Map", prov_lines, styles))

    story.append(_p("Original Interview Transcript (Preserved Verbatim)", styles["section_heading"], bold=True))
    if transcript_text.strip():
        for line in transcript_text.splitlines():
            if line.strip():
                story.append(_p(line, styles["transcript"]))
            else:
                story.append(Spacer(1, 2 * mm))
    else:
        story.append(_p("Not provided.", styles["muted"]))

    def _on_page(canvas, doc_obj):
        _draw_page_chrome(
            canvas,
            doc_obj,
            guide_id=guide.id,
            rev_no=revision.revision_number,
            banner_status=status_banner,
        )

    doc.build(story, onFirstPage=_on_page, onLaterPages=_on_page)
    return buffer.getvalue()
