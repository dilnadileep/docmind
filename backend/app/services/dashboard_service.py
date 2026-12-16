"""Aggregate dashboard summary queries scoped to the authenticated user."""

from uuid import UUID

from sqlalchemy import case, desc, func, select
from sqlalchemy.orm import Session

from app.models.conversation import Conversation
from app.models.document import Document, DocumentStatus
from app.models.message import Message, MessageRole
from app.schemas.dashboard import (
    DashboardSummaryResponse,
    RecentConversationSummary,
    RecentDocumentSummary,
)


def get_dashboard_summary(db: Session, user_id: UUID) -> DashboardSummaryResponse:
    """Compute document, conversation, and question aggregates plus top-5 recent lists."""
    doc_agg = db.execute(
        select(
            func.count(Document.id),
            func.coalesce(
                func.sum(case((Document.status == DocumentStatus.READY.value, 1), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(case((Document.status == DocumentStatus.PROCESSING.value, 1), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(case((Document.status == DocumentStatus.FAILED.value, 1), else_=0)),
                0,
            ),
            func.max(Document.created_at),
        ).where(Document.user_id == user_id)
    ).one()

    total_conversations = (
        db.scalar(
            select(func.count(Conversation.id)).where(Conversation.user_id == user_id)
        )
        or 0
    )

    total_questions = (
        db.scalar(
            select(func.count(Message.id))
            .join(Conversation, Message.conversation_id == Conversation.id)
            .where(
                Conversation.user_id == user_id,
                Message.role == MessageRole.USER.value,
            )
        )
        or 0
    )

    recent_doc_rows = list(
        db.scalars(
            select(Document)
            .where(Document.user_id == user_id)
            .order_by(desc(Document.created_at), desc(Document.id))
            .limit(5)
        ).all()
    )

    recent_conv_rows = db.execute(
        select(
            Conversation.id,
            Conversation.document_id,
            Document.title.label("document_title"),
            Conversation.title,
            Conversation.created_at,
        )
        .join(Document, Conversation.document_id == Document.id)
        .where(Conversation.user_id == user_id)
        .order_by(desc(Conversation.created_at), desc(Conversation.id))
        .limit(5)
    ).all()

    return DashboardSummaryResponse(
        total_documents=int(doc_agg[0] or 0),
        ready_documents=int(doc_agg[1] or 0),
        processing_documents=int(doc_agg[2] or 0),
        failed_documents=int(doc_agg[3] or 0),
        total_conversations=int(total_conversations),
        total_questions=int(total_questions),
        last_upload_at=doc_agg[4],
        recent_documents=[RecentDocumentSummary.model_validate(doc) for doc in recent_doc_rows],
        recent_conversations=[
            RecentConversationSummary(
                id=row.id,
                document_id=row.document_id,
                document_title=row.document_title,
                title=row.title,
                created_at=row.created_at,
            )
            for row in recent_conv_rows
        ],
    )
