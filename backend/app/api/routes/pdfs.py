"""PDF generation, metadata, preview, and download API endpoints."""

from typing import List

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.auth import AuthPrincipal, require_principal
from app.core.config import Settings, get_settings
from app.core.errors import ForbiddenError
from app.db.session import get_db
from app.schemas.knowledge import (
    PdfAudience,
    PdfDocumentGenerateRequest,
    PdfDocumentRead,
    PdfDocumentStatusRead,
)
from app.services.pdf import generator as pdf_generator

router = APIRouter(tags=["PDF Documents"])


def _enforce_pdf_audience(principal: AuthPrincipal, requested: PdfAudience) -> PdfAudience:
    if principal.auth_role == "apprentice":
        if requested != "apprentice":
            raise ForbiddenError(
                "Apprentice sessions cannot request master-level draft or unapproved PDF access."
            )
        return "apprentice"
    return requested


@router.post(
    "/guides/{guide_id}/pdfs",
    response_model=PdfDocumentRead,
    status_code=status.HTTP_201_CREATED,
    summary="Generate server-side ReportLab A4 PDF for a guide revision",
)
def generate_guide_pdf(
    guide_id: int,
    payload: PdfDocumentGenerateRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    principal: AuthPrincipal = Depends(require_principal),
) -> PdfDocumentRead:
    """Render and persist an A4 PDF and record metadata in SQLite."""
    verified_audience = _enforce_pdf_audience(principal, payload.audience)
    safe_payload = payload.model_copy(update={"audience": verified_audience})
    return pdf_generator.generate_guide_pdf(db, settings, guide_id, safe_payload)


@router.get(
    "/guides/{guide_id}/pdfs",
    response_model=List[PdfDocumentRead],
    summary="List generated PDFs for a guide",
)
def list_guide_pdfs(
    guide_id: int,
    audience: PdfAudience = Query(default="master"),
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_principal),
) -> List[PdfDocumentRead]:
    """List persisted PDF metadata records associated with a guide."""
    verified_audience = _enforce_pdf_audience(principal, audience)
    return pdf_generator.list_pdfs_for_guide(db, guide_id, audience=verified_audience)


@router.get(
    "/apprentice/guides/{guide_id}/pdfs",
    response_model=List[PdfDocumentRead],
    summary="List approved PDFs for apprentices",
)
def list_apprentice_guide_pdfs(
    guide_id: int,
    db: Session = Depends(get_db),
    _principal: AuthPrincipal = Depends(require_principal),
) -> List[PdfDocumentRead]:
    """Strictly list only verified, approved revision PDFs for apprentices."""
    return pdf_generator.list_pdfs_for_guide(db, guide_id, audience="apprentice")


@router.get(
    "/pdfs/{document_id}",
    response_model=PdfDocumentRead,
    summary="Get PDF document metadata",
)
def get_pdf_metadata(
    document_id: int,
    audience: PdfAudience = Query(default="master"),
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_principal),
) -> PdfDocumentRead:
    """Retrieve metadata for a generated PDF document."""
    verified_audience = _enforce_pdf_audience(principal, audience)
    return pdf_generator.get_pdf_metadata(db, document_id, audience=verified_audience)


@router.get(
    "/pdfs/{document_id}/status",
    response_model=PdfDocumentStatusRead,
    summary="Check PDF document generation and storage status",
)
def get_pdf_status(
    document_id: int,
    audience: PdfAudience = Query(default="master"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    principal: AuthPrincipal = Depends(require_principal),
) -> PdfDocumentStatusRead:
    """Check database status and whether the PDF binary exists on persistent storage."""
    verified_audience = _enforce_pdf_audience(principal, audience)
    meta = pdf_generator.get_pdf_metadata(db, document_id, audience=verified_audience)
    file_present = True
    try:
        _, file_path = pdf_generator.resolve_pdf_file_for_serving(
            db, settings, document_id, audience=verified_audience
        )
        file_present = file_path.exists()
    except Exception:
        file_present = False
    return PdfDocumentStatusRead(
        document_id=meta.id,
        guide_id=meta.guide_id,
        revision_number=meta.revision_number,
        generation_status=meta.generation_status,
        file_present_on_disk=file_present,
        sha256_checksum=meta.sha256_checksum,
        file_size_bytes=meta.file_size_bytes,
    )


@router.get("/pdfs/{document_id}/download", summary="Download generated PDF")
def download_pdf(
    document_id: int,
    audience: PdfAudience = Query(default="master"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    principal: AuthPrincipal = Depends(require_principal),
) -> FileResponse:
    """Download a persisted PDF document with attachment headers."""
    verified_audience = _enforce_pdf_audience(principal, audience)
    meta, file_path = pdf_generator.resolve_pdf_file_for_serving(
        db, settings, document_id, audience=verified_audience
    )
    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=meta.file_name,
        content_disposition_type="attachment",
    )


@router.get("/pdfs/{document_id}/preview", summary="Preview generated PDF inline")
def preview_pdf(
    document_id: int,
    audience: PdfAudience = Query(default="master"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    principal: AuthPrincipal = Depends(require_principal),
) -> FileResponse:
    """Serve a persisted PDF document inline for browser preview."""
    verified_audience = _enforce_pdf_audience(principal, audience)
    meta, file_path = pdf_generator.resolve_pdf_file_for_serving(
        db, settings, document_id, audience=verified_audience
    )
    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=meta.file_name,
        content_disposition_type="inline",
    )


@router.get(
    "/apprentice/pdfs/{document_id}/download",
    summary="Download approved PDF for apprentices",
)
def download_apprentice_pdf(
    document_id: int,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    _principal: AuthPrincipal = Depends(require_principal),
) -> FileResponse:
    """Strictly serve only verified approved PDFs for apprentice downloads."""
    meta, file_path = pdf_generator.resolve_pdf_file_for_serving(
        db, settings, document_id, audience="apprentice"
    )
    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=meta.file_name,
        content_disposition_type="attachment",
    )


@router.get(
    "/apprentice/pdfs/{document_id}/preview",
    summary="Preview approved PDF inline for apprentices",
)
def preview_apprentice_pdf(
    document_id: int,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    _principal: AuthPrincipal = Depends(require_principal),
) -> FileResponse:
    """Strictly serve only verified approved PDFs for inline apprentice preview."""
    meta, file_path = pdf_generator.resolve_pdf_file_for_serving(
        db, settings, document_id, audience="apprentice"
    )
    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=meta.file_name,
        content_disposition_type="inline",
    )
