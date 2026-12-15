"""Vector similarity search service for document chunks."""

from collections.abc import Sequence
from dataclasses import dataclass
import math
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.chunk import Chunk
from app.models.document import Document


@dataclass(frozen=True)
class ScoredChunk:
    """Chunk paired with its cosine similarity score."""

    chunk: Chunk
    score: float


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


def search_similar_chunks_with_scores(
    db: Session,
    user_id: UUID,
    document_id: UUID,
    query_embedding: Sequence[float],
    limit: int = 5,
) -> list[ScoredChunk]:
    """Return closest chunks and cosine similarity scores, scoped to user_id and document_id."""
    if limit <= 0:
        return []

    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        distance_expr = Chunk.embedding.cosine_distance(list(query_embedding))
        stmt = (
            select(Chunk, (1.0 - distance_expr).label("score"))
            .join(Document, Chunk.document_id == Document.id)
            .where(Document.user_id == user_id, Chunk.document_id == document_id)
            .order_by(distance_expr)
            .limit(limit)
        )
        rows = db.execute(stmt).all()
        return [ScoredChunk(chunk=row[0], score=float(row[1])) for row in rows]

    chunks = list(
        db.scalars(
            select(Chunk)
            .join(Document, Chunk.document_id == Document.id)
            .where(Document.user_id == user_id, Chunk.document_id == document_id)
        ).all()
    )
    scored = [
        ScoredChunk(chunk=chunk, score=1.0 - _cosine_distance(chunk.embedding, query_embedding))
        for chunk in chunks
    ]
    scored.sort(key=lambda item: item.score, reverse=True)
    return scored[:limit]


def search_similar_chunks(
    db: Session,
    user_id: UUID,
    document_id: UUID,
    query_embedding: Sequence[float],
    limit: int = 5,
) -> list[Chunk]:
    """Return the closest chunks by cosine distance, scoped to user_id and document_id."""
    return [
        item.chunk
        for item in search_similar_chunks_with_scores(
            db=db,
            user_id=user_id,
            document_id=document_id,
            query_embedding=query_embedding,
            limit=limit,
        )
    ]
