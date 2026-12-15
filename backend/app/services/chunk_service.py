"""Vector similarity search service for document chunks."""

from collections.abc import Sequence
import math
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.chunk import Chunk
from app.models.document import Document


def _cosine_distance(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    """Compute cosine distance (1 - cosine similarity) between two vectors."""
    if len(vec_a) != len(vec_b):
        raise ValueError("Embedding dimensions must match")
    dot = sum(a * b for a, b in zip(vec_a, vec_b, strict=True))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 1.0
    return 1.0 - (dot / (norm_a * norm_b))


def search_similar_chunks(
    db: Session,
    user_id: UUID,
    document_id: UUID,
    query_embedding: Sequence[float],
    limit: int = 5,
) -> list[Chunk]:
    """Return the closest chunks by cosine distance, scoped to user_id and document_id."""
    if limit <= 0:
        return []

    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        distance_expr = Chunk.embedding.cosine_distance(list(query_embedding))
        stmt = (
            select(Chunk)
            .join(Document, Chunk.document_id == Document.id)
            .where(Document.user_id == user_id, Chunk.document_id == document_id)
            .order_by(distance_expr)
            .limit(limit)
        )
        return list(db.scalars(stmt).all())

    rows = list(
        db.scalars(
            select(Chunk)
            .join(Document, Chunk.document_id == Document.id)
            .where(Document.user_id == user_id, Chunk.document_id == document_id)
        ).all()
    )
    rows.sort(key=lambda chunk: _cosine_distance(chunk.embedding, query_embedding))
    return rows[:limit]
