"""Conversation and RAG chat API endpoints."""

from uuid import UUID

from fastapi import APIRouter, Body, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.rate_limit import check_chat_rate_limit
from app.db.session import get_db
from app.models.user import User
from app.schemas.conversation import (
    ConversationCreateRequest,
    ConversationResponse,
    MessageCreateRequest,
    MessageResponse,
)
from app.services import conversation_service
from app.services.embedding_service import EmbeddingService, get_embedding_service
from app.services.llm_client import LlmClient, get_llm_client

router = APIRouter(tags=["conversations"])


@router.post(
    "/documents/{document_id}/conversations",
    response_model=ConversationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_conversation(
    document_id: UUID,
    payload: ConversationCreateRequest | None = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationResponse:
    """Create a new chat conversation for a ready document."""
    conversation = conversation_service.create_conversation(
        db=db,
        user_id=current_user.id,
        document_id=document_id,
        title=payload.title if payload is not None else None,
    )
    return ConversationResponse.model_validate(conversation)


@router.get(
    "/documents/{document_id}/conversations",
    response_model=list[ConversationResponse],
)
def list_conversations(
    document_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ConversationResponse]:
    """List conversations for a document, newest first."""
    rows = conversation_service.list_conversations(
        db=db,
        user_id=current_user.id,
        document_id=document_id,
    )
    return [ConversationResponse.model_validate(row) for row in rows]


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=list[MessageResponse],
)
def get_conversation_messages(
    conversation_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MessageResponse]:
    """Return conversation message history, oldest first."""
    rows = conversation_service.get_conversation_messages(
        db=db,
        user_id=current_user.id,
        conversation_id=conversation_id,
    )
    return [MessageResponse.model_validate(row) for row in rows]


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(check_chat_rate_limit)],
)
def post_conversation_message(
    conversation_id: UUID,
    payload: MessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    embedding_service: EmbeddingService = Depends(get_embedding_service),
    llm_client: LlmClient = Depends(get_llm_client),
) -> MessageResponse:
    """Ask a question about the conversation's document and return the assistant reply."""
    assistant_msg = conversation_service.ask_question(
        db=db,
        user_id=current_user.id,
        conversation_id=conversation_id,
        question=payload.question,
        embedding_service=embedding_service,
        llm_client=llm_client,
    )
    return MessageResponse.model_validate(assistant_msg)


@router.delete(
    "/conversations/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_conversation(
    conversation_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete a conversation and all of its messages."""
    conversation_service.delete_conversation(
        db=db,
        user_id=current_user.id,
        conversation_id=conversation_id,
    )
