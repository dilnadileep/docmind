"""Pydantic schemas for conversations and RAG chat messages."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ConversationCreateRequest(BaseModel):
    """Optional request body when starting a conversation for a document."""

    title: str | None = Field(default=None, max_length=255)


class ConversationResponse(BaseModel):
    """Public representation of a document conversation."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    document_id: UUID
    title: str | None
    created_at: datetime


class MessageCreateRequest(BaseModel):
    """Request body for asking a question in a conversation."""

    question: str

    @field_validator("question")
    @classmethod
    def validate_trimmed_question(cls, value: str) -> str:
        """Trim whitespace and enforce 1..1000 character length."""
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Question must not be empty")
        if len(trimmed) > 1000:
            raise ValueError("Question must be at most 1000 characters")
        return trimmed


class MessageSource(BaseModel):
    """Deduplicated document page citation attached to an assistant message."""

    chunk_id: str
    page_number: int
    snippet: str
    score: float


class MessageResponse(BaseModel):
    """Public representation of a user or assistant chat message."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    conversation_id: UUID
    role: str
    content: str
    sources: list[MessageSource] | None = None
    created_at: datetime
