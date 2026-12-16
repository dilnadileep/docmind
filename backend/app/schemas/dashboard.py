"""Pydantic schemas for the user dashboard summary endpoint."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class RecentDocumentSummary(BaseModel):
    """Compact document item shown in the dashboard recent documents list."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    status: str
    created_at: datetime


class RecentConversationSummary(BaseModel):
    """Compact conversation item shown in the dashboard recent conversations list."""

    id: UUID
    document_id: UUID
    document_title: str
    title: str | None
    created_at: datetime


class DashboardSummaryResponse(BaseModel):
    """Aggregated counts and recent items for the authenticated user."""

    total_documents: int
    ready_documents: int
    processing_documents: int
    failed_documents: int
    total_conversations: int
    total_questions: int
    last_upload_at: datetime | None
    recent_documents: list[RecentDocumentSummary]
    recent_conversations: list[RecentConversationSummary]
