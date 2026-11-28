"""Orchestration service for generating, persisting, and serving guide PDFs."""

from io import BytesIO
from pathlib import Path
from typing import List, Optional, Tuple
from uuid import uuid4

from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.core.errors import ForbiddenError, NotFoundError, StorageError
from app.models.interview import InterviewSession
from app.models.knowledge import GuideRevision, KnowledgeGuide, PdfDocument
from app.models.worker import WorkerProfile
from app.schemas.knowledge import PdfDocumentGenerateRequest, PdfDocumentRead
from app.services import knowledge_service
from app.services.pdf.templates import render_guide_pdf_bytes
from app.services.storage_service import StorageService


def _serialize_pdf_doc(doc: PdfDocument) -> PdfDocumentRead:
    return PdfDocumentRead(
        id=doc.id,
        guide_id=doc.guide_id,
        revision_id=doc.revision_id,
        revision_number=doc.revision_number,
        language_code=doc.language_code,
        document_mode=doc.document_mode,
        file_name=doc.file_name,
        file_size_bytes=doc.file_size_bytes,
        sha256_checksum=doc.sha256_checksum,
        page_count=doc.page_count,
        generator_engine=doc.generator_engine,
        approval_status_at_generation=doc.approval_status_at_generation,
        document_type=doc.document_type,
        generation_status=doc.generation_status,
        generated_at=doc.generated_at,
    )


def _load_guide_with_context(db: Session, guide_id: int) -> KnowledgeGuide:
    stmt = (
        select(KnowledgeGuide)
        .where(KnowledgeGuide.id == guide_id)
        .options(
            selectinload(KnowledgeGuide.revisions),
            selectinload(KnowledgeGuide.trade),
            selectinload(KnowledgeGuide.author_worker).selectinload(WorkerProfile.workshop),
            selectinload(KnowledgeGuide.source_session).selectinload(InterviewSession.transcript),
        )
        .execution_options(populate_existing=True)
    )
    guide = db.scalar(stmt)
    if guide is None:
        raise NotFoundError(f"Knowledge guide {guide_id} was not found.")
    return guide


def _assert_apprentice_can_access_guide(guide: KnowledgeGuide) -> None:
    if guide.is_demo or guide.origin_type == "demo_sample":
        raise ForbiddenError(
            "Demonstration guide PDFs are not accessible as verified apprentice knowledge."
        )
    if guide.status == "archived" or guide.approved_revision_number is None:
        raise ForbiddenError(
            "Only approved knowledge guide PDFs are accessible to apprentices."
        )


def generate_guide_pdf(
    db: Session,
    settings: Settings,
    guide_id: int,
    payload: PdfDocumentGenerateRequest,
) -> PdfDocumentRead:
    """Generate and persist an A4 PDF for a specific guide revision."""
    guide = _load_guide_with_context(db, guide_id)
    is_apprentice = payload.audience == "apprentice"

    if is_apprentice:
        _assert_apprentice_can_access_guide(guide)
        target_rev_no = guide.approved_revision_number
        if payload.revision_number is not None and payload.revision_number != target_rev_no:
            raise ForbiddenError(
                "Apprentices may only access the currently approved guide revision PDF."
            )
    else:
        target_rev_no = payload.revision_number or guide.current_revision_number

    revision: Optional[GuideRevision] = next(
        (r for r in guide.revisions if r.revision_number == target_rev_no),
        None,
    )
    if revision is None:
        raise NotFoundError(
            f"Revision {target_rev_no} for knowledge guide {guide_id} was not found."
        )

    if is_apprentice and revision.approval_status_at_revision != "approved":
        raise ForbiddenError("Only approved revisions can be rendered for apprentices.")

    # Reuse existing stable approved PDF when already persisted on disk so
    # historical approved documents keep a stable reference without accidental overwrite.
    existing = db.scalar(
        select(PdfDocument).where(
            PdfDocument.guide_id == guide.id,
            PdfDocument.revision_number == revision.revision_number,
            PdfDocument.document_mode == payload.document_mode,
            PdfDocument.language_code == guide.language_code,
            PdfDocument.approval_status_at_generation == revision.approval_status_at_revision,
            PdfDocument.generation_status == "completed",
        )
    )
    storage = StorageService(settings)
    if existing is not None:
        existing_path = storage.resolve_safe_pdf_path(existing.relative_storage_path)
        if existing_path.exists():
            return _serialize_pdf_doc(existing)

    rev_read = knowledge_service.serialize_revision(revision)
    rev_dict = rev_read.model_dump()

    pdf_bytes = render_guide_pdf_bytes(
        guide=guide,
        revision=revision,
        revision_data=rev_dict,
        document_mode=payload.document_mode,
    )
    page_count = len(PdfReader(BytesIO(pdf_bytes)).pages)

    trade_slug = guide.trade.slug if guide.trade else "general"
    doc_type_map = {
        "electrical-work": "electrical_guide",
        "carpentry": "carpentry_guide",
        "plumbing": "plumbing_guide",
        "welding": "welding_guide",
        "motorcycle-mechanics": "motorcycle_guide",
    }
    doc_type = doc_type_map.get(trade_slug, "general_guide")
    filename = f"guide_{guide.id}_rev_{revision.revision_number}_{payload.document_mode}_{uuid4().hex[:8]}.pdf"
    rel_path = f"guide_{guide.id}/{filename}"

    saved_rel, sha256_hex, size_bytes = storage.save_pdf_bytes(rel_path, pdf_bytes)

    doc_record = PdfDocument(
        guide_id=guide.id,
        revision_id=revision.id,
        revision_number=revision.revision_number,
        language_code=guide.language_code,
        document_mode=payload.document_mode,
        file_name=filename,
        relative_storage_path=saved_rel,
        file_size_bytes=size_bytes,
        sha256_checksum=sha256_hex,
        page_count=page_count,
        generator_engine="reportlab_uharfbuzz_local",
        approval_status_at_generation=revision.approval_status_at_revision,
        document_type=doc_type,
        generation_status="completed",
    )
    db.add(doc_record)
    db.flush()
    db.refresh(doc_record)
    return _serialize_pdf_doc(doc_record)


def list_pdfs_for_guide(
    db: Session,
    guide_id: int,
    *,
    audience: str = "master",
) -> List[PdfDocumentRead]:
    """List persisted PDF metadata for a guide, filtered for apprentices."""
    guide = _load_guide_with_context(db, guide_id)
    stmt = (
        select(PdfDocument)
        .where(PdfDocument.guide_id == guide_id)
        .order_by(PdfDocument.id.desc())
    )
    if audience == "apprentice":
        _assert_apprentice_can_access_guide(guide)
        stmt = stmt.where(
            PdfDocument.revision_number == guide.approved_revision_number,
            PdfDocument.approval_status_at_generation == "approved",
        )

    docs = list(db.scalars(stmt).all())
    return [_serialize_pdf_doc(d) for d in docs]


def get_pdf_metadata(
    db: Session,
    document_id: int,
    *,
    audience: str = "master",
) -> PdfDocumentRead:
    """Retrieve non-sensitive metadata for a single PDF document."""
    doc = db.get(PdfDocument, document_id)
    if doc is None:
        raise NotFoundError(f"PDF document {document_id} was not found.")
    if audience == "apprentice":
        guide = _load_guide_with_context(db, doc.guide_id)
        _assert_apprentice_can_access_guide(guide)
        if (
            doc.revision_number != guide.approved_revision_number
            or doc.approval_status_at_generation != "approved"
        ):
            raise ForbiddenError("Only approved revision PDFs are accessible to apprentices.")
    return _serialize_pdf_doc(doc)


def resolve_pdf_file_for_serving(
    db: Session,
    settings: Settings,
    document_id: int,
    *,
    audience: str = "master",
) -> Tuple[PdfDocumentRead, Path]:
    """Validate authorization and safely resolve a PDF file path for download/preview."""
    meta = get_pdf_metadata(db, document_id, audience=audience)
    doc = db.get(PdfDocument, document_id)
    assert doc is not None

    storage = StorageService(settings)
    file_path = storage.resolve_safe_pdf_path(doc.relative_storage_path)
    if not file_path.exists():
        raise StorageError("Stored PDF file is missing from persistent storage.", status_code=404)
    return meta, file_path
