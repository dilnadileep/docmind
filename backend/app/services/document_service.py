"""Document upload, storage, listing, retrieval, and deletion service."""

import logging
from pathlib import Path
from typing import Literal
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile, status
from pypdf import PdfReader
from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.document import Document, DocumentStatus
from app.models.user import User
from app.schemas.document import (
    DocumentListResponse,
    DocumentPageResponse,
    DocumentResponse,
)
from app.services.chunking import normalize_whitespace

logger = logging.getLogger(__name__)

UPLOAD_CHUNK_SIZE = 64 * 1024
PDF_MAGIC_HEADER = b"%PDF"


def _validate_pdf_metadata(file: UploadFile) -> str:
    """Validate filename extension and MIME content type."""
    original_name = Path(file.filename or "").name
    if not original_name or not original_name.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF files (.pdf) are supported",
        )

    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type != "application/pdf":
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Invalid content type; expected application/pdf",
        )

    return original_name


def _stream_upload_to_disk(file: UploadFile, destination: Path, max_bytes: int) -> int:
    """Stream upload in chunks, verifying %PDF header and enforcing max_bytes."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    header_checked = False

    try:
        with destination.open("wb") as out_file:
            while True:
                chunk = file.file.read(UPLOAD_CHUNK_SIZE)
                if not chunk:
                    break

                if not header_checked:
                    if not chunk.startswith(PDF_MAGIC_HEADER):
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="File does not have a valid PDF header",
                        )
                    header_checked = True

                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        detail=f"File exceeds maximum allowed size of {settings.max_upload_mb} MB",
                    )

                out_file.write(chunk)

        if total_bytes == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty",
            )
    except Exception:
        destination.unlink(missing_ok=True)
        raise

    return total_bytes


def create_document(
    db: Session,
    user: User,
    file: UploadFile,
    title: str | None = None,
) -> Document:
    """Validate and store an uploaded PDF, then create a processing Document row."""
    original_name = _validate_pdf_metadata(file)
    unique_filename = f"{uuid4().hex}.pdf"
    destination = Path(settings.storage_dir) / str(user.id) / unique_filename

    size_bytes = _stream_upload_to_disk(file, destination, settings.max_upload_bytes)

    resolved_title = (title or "").strip() or Path(original_name).stem or "Untitled Document"
    document = Document(
        user_id=user.id,
        title=resolved_title[:255],
        filename=original_name[:255],
        storage_path=str(destination),
        size_bytes=size_bytes,
        status=DocumentStatus.PROCESSING.value,
    )
    db.add(document)
    try:
        db.commit()
    except Exception:
        db.rollback()
        destination.unlink(missing_ok=True)
        raise
    db.refresh(document)
    return document


def list_documents(
    db: Session,
    user_id: UUID,
    page: int = 1,
    page_size: int = 10,
    search: str | None = None,
    sort_by: Literal["created_at", "title"] = "created_at",
    sort_order: Literal["asc", "desc"] = "desc",
) -> DocumentListResponse:
    """Return paginated, filtered, and sorted documents owned by user_id."""
    filters = [Document.user_id == user_id]
    cleaned_search = (search or "").strip()
    if cleaned_search:
        filters.append(Document.title.ilike(f"%{cleaned_search}%"))

    total = db.scalar(select(func.count(Document.id)).where(*filters)) or 0

    sort_column = Document.title if sort_by == "title" else Document.created_at
    order_clause = asc(sort_column) if sort_order == "asc" else desc(sort_column)

    offset = (page - 1) * page_size
    rows = db.scalars(
        select(Document)
        .where(*filters)
        .order_by(order_clause, desc(Document.id))
        .offset(offset)
        .limit(page_size)
    ).all()

    return DocumentListResponse(
        items=[DocumentResponse.model_validate(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


def get_user_document(db: Session, document_id: UUID, user_id: UUID) -> Document:
    """Fetch a document owned by user_id, returning 404 if missing or owned by another user."""
    document = db.scalar(
        select(Document).where(Document.id == document_id, Document.user_id == user_id)
    )
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )
    return document


def delete_user_document(db: Session, document_id: UUID, user_id: UUID) -> None:
    """Delete the database record first, then remove the file on disk."""
    document = get_user_document(db, document_id, user_id)
    storage_path = Path(document.storage_path)

    db.delete(document)
    db.commit()

    try:
        storage_path.unlink()
    except FileNotFoundError:
        logger.warning("Document file already missing on disk during delete: %s", storage_path)


def get_document_page_text(
    db: Session,
    document_id: UUID,
    user_id: UUID,
    page_number: int,
) -> DocumentPageResponse:
    """Extract and return normalized text for a single 1-based page on demand."""
    document = get_user_document(db, document_id, user_id)
    if page_number < 1:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Page not found",
        )

    storage_path = Path(document.storage_path)
    if not storage_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document file not found",
        )

    reader = PdfReader(str(storage_path))
    total_pages = len(reader.pages)
    if page_number > total_pages:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Page not found",
        )

    raw_text = reader.pages[page_number - 1].extract_text() or ""
    return DocumentPageResponse(
        document_id=document.id,
        page_number=page_number,
        page_count=total_pages,
        text=normalize_whitespace(raw_text),
    )
