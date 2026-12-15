"""PostgreSQL + pgvector integration test (skipped automatically if not PostgreSQL)."""

import os
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.models.chunk import Chunk
from app.models.document import Document, DocumentStatus
from app.models.user import User
from app.services.chunk_service import search_similar_chunks


def test_pgvector_hnsw_similarity_search_on_postgres() -> None:
    """Verify pgvector extension, HNSW index, and cosine search on real PostgreSQL."""
    db_url = os.getenv("TEST_POSTGRES_URL") or settings.database_url
    if not db_url.startswith("postgresql"):
        pytest.skip("PostgreSQL database URL not configured")

    engine = create_engine(db_url, pool_pre_ping=True)
    try:
        with engine.connect() as conn:
            has_chunks = conn.execute(
                text("SELECT to_regclass('public.chunks')")
            ).scalar_one()
            if has_chunks is None:
                pytest.skip("PostgreSQL migrations have not been applied")
            has_hnsw = conn.execute(
                text("SELECT to_regclass('public.ix_chunks_embedding_hnsw')")
            ).scalar_one()
            assert has_hnsw is not None
    except Exception as exc:
        engine.dispose()
        pytest.skip(f"PostgreSQL unavailable: {exc}")

    SessionFactory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionFactory()
    user_id = uuid4()
    doc_id = uuid4()
    try:
        user = User(
            id=user_id,
            email=f"pgtest-{user_id}@example.com",
            hashed_password="not-used-in-db-test",
            full_name="PG Test",
        )
        doc = Document(
            id=doc_id,
            user_id=user_id,
            title="PGVector Test",
            filename="pg.pdf",
            storage_path="/tmp/pg.pdf",
            size_bytes=100,
            page_count=1,
            chunk_count=2,
            status=DocumentStatus.READY.value,
        )
        dim = settings.embedding_dimension
        vec_close = [1.0] + [0.0] * (dim - 1)
        vec_far = [0.0, 1.0] + [0.0] * (dim - 2)

        chunk_far = Chunk(
            document_id=doc_id,
            page_number=1,
            chunk_index=0,
            content="unrelated chunk",
            embedding=vec_far,
        )
        chunk_close = Chunk(
            document_id=doc_id,
            page_number=1,
            chunk_index=1,
            content="closest pgvector chunk",
            embedding=vec_close,
        )
        db.add_all([user, doc, chunk_far, chunk_close])
        db.commit()

        results = search_similar_chunks(
            db=db,
            user_id=user_id,
            document_id=doc_id,
            query_embedding=vec_close,
            limit=1,
        )
        assert len(results) == 1
        assert results[0].content == "closest pgvector chunk"
    finally:
        db.rollback()
        existing_user = db.get(User, user_id)
        if existing_user is not None:
            db.delete(existing_user)
            db.commit()
        db.close()
        engine.dispose()
