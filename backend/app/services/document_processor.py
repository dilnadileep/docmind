"""Background document processing pipeline: extract, chunk, embed, and store."""

import logging
from uuid import UUID

from pypdf import PdfReader
from sqlalchemy import delete
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.chunk import Chunk
from app.models.document import Document, DocumentStatus
from app.services.chunking import PageText, chunk_pages, normalize_whitespace
from app.services.embedding_service import EmbeddingService, get_embedding_service

logger = logging.getLogger(__name__)

EMPTY_TEXT_ERROR = "No extractable text found (the PDF may be scanned images)"
SAFE_FAILURE_MESSAGE = "Failed to process document. Please verify the PDF is valid and try again."


def _mark_failed(db: Session, document_id: UUID, message: str, page_count: int | None = None) -> None:
    """Persist failed processing state and user-safe error message."""
    document = db.get(Document, document_id)
    if document is None:
        return
    if page_count is not None:
        document.page_count = page_count
    document.chunk_count = 0
    document.status = DocumentStatus.FAILED.value
    document.error_message = message
    db.commit()


def process_uploaded_document(
    document_id: UUID,
    session_factory: sessionmaker[Session] | None = None,
    embedding_service: EmbeddingService | None = None,
) -> None:
    """Synchronously extract text, chunk, embed, and save chunks in a worker thread."""
    factory = session_factory if session_factory is not None else SessionLocal
    embedder = embedding_service if embedding_service is not None else get_embedding_service()
    db = factory()

    try:
        document = db.get(Document, document_id)
        if document is None:
            return

        reader = PdfReader(document.storage_path)
        page_count = len(reader.pages)
        if page_count > settings.max_pages:
            _mark_failed(
                db,
                document_id,
                f"Document is too long (maximum {settings.max_pages} pages)",
                page_count=page_count,
            )
            return

        pages: list[PageText] = []
        for index, page in enumerate(reader.pages, start=1):
            normalized = normalize_whitespace(page.extract_text() or "")
            if normalized:
                pages.append(PageText(page_number=index, text=normalized))

        if not pages:
            _mark_failed(db, document_id, EMPTY_TEXT_ERROR, page_count=page_count)
            return

        text_chunks = chunk_pages(pages)
        if not text_chunks:
            _mark_failed(db, document_id, EMPTY_TEXT_ERROR, page_count=page_count)
            return

        embeddings = embedder.embed_texts([chunk.content for chunk in text_chunks])
        if len(embeddings) != len(text_chunks):
            raise RuntimeError("Embedding count mismatch")

        # Idempotent single transaction: replace existing chunks and mark document ready.
        db.execute(delete(Chunk).where(Chunk.document_id == document.id))
        chunk_rows = [
            Chunk(
                document_id=document.id,
                page_number=chunk.page_number,
                chunk_index=chunk.chunk_index,
                content=chunk.content,
                embedding=vector,
            )
            for chunk, vector in zip(text_chunks, embeddings, strict=True)
        ]
        db.add_all(chunk_rows)
        document.page_count = page_count
        document.chunk_count = len(chunk_rows)
        document.status = DocumentStatus.READY.value
        document.error_message = None
        db.commit()
    except Exception:
        logger.exception("Failed processing document %s", document_id)
        db.rollback()
        _mark_failed(db, document_id, SAFE_FAILURE_MESSAGE)
    finally:
        db.close()
