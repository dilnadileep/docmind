"""Pydantic schemas for document endpoints."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class DocumentResponse(BaseModel):
    """Public metadata for an uploaded PDF document."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    title: str
    filename: str
    size_bytes: int
    page_count: int | None
    chunk_count: int | None
    status: str
    error_message: str | None
    created_at: datetime


class DocumentListResponse(BaseModel):
    """Paginated list of user documents."""

    items: list[DocumentResponse]
    total: int
    page: int
    page_size: int


class DocumentPageResponse(BaseModel):
    """Extracted text for a single page of a document."""

    document_id: UUID
    page_number: int
    page_count: int
    text: str
