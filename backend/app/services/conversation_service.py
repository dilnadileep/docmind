"""Conversation CRUD and transactional RAG message orchestration."""

import logging
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from app.core.config import settings

from app.models.conversation import Conversation
from app.models.document import Document, DocumentStatus
from app.models.message import Message, MessageRole
from app.services import document_service, rag_service
from app.services.embedding_service import EmbeddingService
from app.services.llm_client import ChatMessage, LlmClient, LlmProviderError

logger = logging.getLogger(__name__)


def _get_user_conversation(db: Session, conversation_id: UUID, user_id: UUID) -> Conversation:
    """Return a conversation owned by user_id, or raise 404."""
    conversation = db.scalar(
        select(Conversation).where(
            Conversation.id == conversation_id,
            Conversation.user_id == user_id,
        )
    )
    if conversation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )
    return conversation


def create_conversation(
    db: Session,
    user_id: UUID,
    document_id: UUID,
    title: str | None = None,
) -> Conversation:
    """Create a conversation for a ready document owned by user_id."""
    document = document_service.get_user_document(db, document_id, user_id)
    if document.status != DocumentStatus.READY.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Document is not ready for chat yet",
        )

    if settings.daily_question_limit_per_user > 0:
        day_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        today_count = db.scalar(
            select(func.count(Message.id))
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(
                Conversation.user_id == user_id,
                Message.role == MessageRole.USER.value,
                Message.created_at >= day_start,
            )
        )
        if (today_count or 0) >= settings.daily_question_limit_per_user:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Daily question limit reached ({settings.daily_question_limit_per_user} "
                    "per day). Please try again tomorrow."
                ),
            )

    cleaned_title = title.strip()[:255] if title and title.strip() else None
    conversation = Conversation(
        user_id=user_id,
        document_id=document.id,
        title=cleaned_title,
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


def list_conversations(
    db: Session,
    user_id: UUID,
    document_id: UUID,
) -> list[Conversation]:
    """List conversations for a user's document, newest first."""
    document_service.get_user_document(db, document_id, user_id)
    return list(
        db.scalars(
            select(Conversation)
            .where(
                Conversation.user_id == user_id,
                Conversation.document_id == document_id,
            )
            .order_by(desc(Conversation.created_at), desc(Conversation.id))
        ).all()
    )


def get_conversation_messages(
    db: Session,
    user_id: UUID,
    conversation_id: UUID,
) -> list[Message]:
    """Return message history for a user's conversation, oldest first."""
    _get_user_conversation(db, conversation_id, user_id)
    return list(
        db.scalars(
            select(Message)
            .where(Message.conversation_id == conversation_id)
            .order_by(asc(Message.created_at), asc(Message.id))
        ).all()
    )


def ask_question(
    db: Session,
    user_id: UUID,
    conversation_id: UUID,
    question: str,
    embedding_service: EmbeddingService,
    llm_client: LlmClient,
) -> Message:
    """Run RAG for a user question and persist both messages only after LLM success."""
    conversation = _get_user_conversation(db, conversation_id, user_id)
    document = db.get(Document, conversation.document_id)
    if document is None or document.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )
    if document.status != DocumentStatus.READY.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Document is not ready for chat yet",
        )

    if settings.daily_question_limit_per_user > 0:
        day_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        today_count = db.scalar(
            select(func.count(Message.id))
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(
                Conversation.user_id == user_id,
                Message.role == MessageRole.USER.value,
                Message.created_at >= day_start,
            )
        )
        if (today_count or 0) >= settings.daily_question_limit_per_user:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Daily question limit reached ({settings.daily_question_limit_per_user} "
                    "per day). Please try again tomorrow."
                ),
            )

    recent_rows = list(
        db.scalars(
            select(Message)
            .where(Message.conversation_id == conversation.id)
            .order_by(desc(Message.created_at), desc(Message.id))
            .limit(rag_service.MAX_HISTORY_MESSAGES)
        ).all()
    )
    recent_rows.reverse()

    history: list[ChatMessage] = []
    for row in recent_rows:
        role: Literal["user", "assistant"] = (
            "assistant" if row.role == MessageRole.ASSISTANT.value else "user"
        )
        history.append(ChatMessage(role=role, content=row.content))

    try:
        rag_result = rag_service.answer_question(
            db=db,
            user_id=user_id,
            document_id=document.id,
            question=question,
            history=history,
            embedding_service=embedding_service,
            llm_client=llm_client,
        )
    except LlmProviderError as exc:
        logger.error(
            "LLM provider failure for conversation %s: %s",
            conversation.id,
            type(exc).__name__,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI service is temporarily unavailable, please try again",
        ) from exc

    serialized_sources: list[dict[str, object]] = [
        {
            "chunk_id": src.chunk_id,
            "page_number": src.page_number,
            "snippet": src.snippet,
            "score": src.score,
        }
        for src in rag_result.sources
    ]

    user_message = Message(
        conversation_id=conversation.id,
        role=MessageRole.USER.value,
        content=question,
        sources=None,
    )
    assistant_message = Message(
        conversation_id=conversation.id,
        role=MessageRole.ASSISTANT.value,
        content=rag_result.answer,
        sources=serialized_sources,
    )
    if not conversation.title:
        conversation.title = question[:60]

    db.add_all([user_message, assistant_message])
    db.commit()
    db.refresh(assistant_message)
    return assistant_message


def delete_conversation(
    db: Session,
    user_id: UUID,
    conversation_id: UUID,
) -> None:
    """Delete a user's conversation and cascade its messages."""
    conversation = _get_user_conversation(db, conversation_id, user_id)
    db.delete(conversation)
    db.commit()
