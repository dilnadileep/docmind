"""Tests for document upload, processing pipeline, search, page endpoint, and deletion."""

from collections.abc import Generator, Sequence
from io import BytesIO
from pathlib import Path
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from pypdf import PdfWriter
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.main import app as fastapi_app
from app.models.chunk import Chunk
from app.models.document import Document, DocumentStatus
from app.services import chunk_service, document_processor
from app.services.embedding_service import EmbeddingService, get_embedding_service


class FakeEmbeddingService(EmbeddingService):
    """Deterministic in-memory embedding service for tests (no model download)."""

    def __init__(self, dimension: int = 384, fail: bool = False) -> None:
        self.dimension = dimension
        self.fail = fail
        self.calls: list[list[str]] = []

    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        if self.fail:
            raise RuntimeError("Simulated embedding provider failure")
        self.calls.append(list(texts))
        return [self._vector_for(text) for text in texts]

    def embed_query(self, query: str) -> list[float]:
        return self._vector_for(query)

    def _vector_for(self, text: str) -> list[float]:
        lowered = text.lower()
        vec = [0.0] * self.dimension
        vec[0] = float(lowered.count("vector") + 1)
        vec[1] = float(lowered.count("python") + 1)
        vec[2] = float(len(lowered) % 10 + 1)
        return vec


def _make_blank_pdf_bytes(pages: int = 1) -> bytes:
    """Create a valid PDF with blank pages (no extractable text)."""
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=200, height=200)
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def _make_text_pdf_bytes(page_texts: Sequence[str]) -> bytes:
    """Build a minimal valid PDF 1.4 file with extractable text on each page."""
    objects: list[bytes] = []
    page_ids: list[int] = []
    next_id = 4

    for text in page_texts:
        safe_text = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        stream_data = f"BT /F1 12 Tf 72 720 Td ({safe_text}) Tj ET".encode("latin-1")
        page_id = next_id
        content_id = next_id + 1
        next_id += 2
        page_ids.append(page_id)

        objects.append(
            f"{page_id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>\nendobj\n".encode(
                "ascii"
            )
        )
        objects.append(
            f"{content_id} 0 obj\n<< /Length {len(stream_data)} >>\nstream\n".encode("ascii")
            + stream_data
            + b"\nendstream\nendobj\n"
        )

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    catalog = b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
    pages_obj = f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>\nendobj\n".encode(
        "ascii"
    )
    font_obj = (
        b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
    )

    all_objs = [catalog, pages_obj, font_obj, *objects]
    out = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = [0]
    for obj in all_objs:
        offsets.append(len(out))
        out.extend(obj)

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(all_objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer\n<< /Size {len(all_objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode(
            "ascii"
        )
    )
    return bytes(out)


def _register_and_login(
    client: TestClient,
    email: str,
    password: str = "StrongPass123!",
) -> dict[str, str]:
    """Register a user, log in, and return Authorization headers."""
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": email.split("@")[0]},
    )
    assert reg.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def fake_embedder() -> Generator[FakeEmbeddingService, None, None]:
    """Inject a deterministic FakeEmbeddingService into FastAPI dependencies."""
    embedder = FakeEmbeddingService(dimension=settings.embedding_dimension)
    fastapi_app.dependency_overrides[get_embedding_service] = lambda: embedder
    yield embedder
    fastapi_app.dependency_overrides.pop(get_embedding_service, None)


@pytest.fixture(autouse=True)
def _isolated_storage_and_processor_db(
    tmp_path: Path,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
    fake_embedder: FakeEmbeddingService,
) -> None:
    """Point storage_dir to tmp_path and bind background processor to the test DB."""
    monkeypatch.setattr(settings, "storage_dir", str(tmp_path))
    test_session_factory = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=db_session.get_bind(),
    )
    monkeypatch.setattr(document_processor, "SessionLocal", test_session_factory)


def test_documents_endpoints_require_auth(client: TestClient) -> None:
    """All document endpoints reject unauthenticated requests with 401."""
    doc_id = uuid4()
    assert (
        client.post(
            "/api/v1/documents",
            files={"file": ("sample.pdf", _make_text_pdf_bytes(["Hello"]), "application/pdf")},
        ).status_code
        == 401
    )
    assert client.get("/api/v1/documents").status_code == 401
    assert client.get(f"/api/v1/documents/{doc_id}").status_code == 401
    assert client.get(f"/api/v1/documents/{doc_id}/pages/1").status_code == 401
    assert client.delete(f"/api/v1/documents/{doc_id}").status_code == 401


def test_upload_pdf_success_extracts_chunks_and_sets_ready(
    client: TestClient,
    db_session: Session,
    tmp_path: Path,
    fake_embedder: FakeEmbeddingService,
) -> None:
    """Uploading a valid text PDF saves chunks, embeddings, counts, and sets ready."""
    headers = _register_and_login(client, "alice@example.com")
    pdf_bytes = _make_text_pdf_bytes(
        ["Page one covers vector search.", "Page two covers Python FastAPI."]
    )

    resp = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("../my secret report.pdf", pdf_bytes, "application/pdf")},
        data={"title": "Q4 Report"},
    )
    assert resp.status_code == 201
    created = resp.json()
    assert created["title"] == "Q4 Report"
    assert created["filename"] == "my secret report.pdf"
    assert created["size_bytes"] == len(pdf_bytes)
    assert "storage_path" not in created

    doc_in_db = db_session.scalar(select(Document).where(Document.id == UUID(created["id"])))
    assert doc_in_db is not None
    stored_path = Path(doc_in_db.storage_path)
    assert stored_path.exists()
    assert stored_path.parent.parent == tmp_path
    assert stored_path.name != "my secret report.pdf"

    db_session.refresh(doc_in_db)
    assert doc_in_db.status == DocumentStatus.READY.value
    assert doc_in_db.page_count == 2
    assert doc_in_db.chunk_count == 2
    assert len(fake_embedder.calls) == 1

    chunks = list(
        db_session.scalars(
            select(Chunk)
            .where(Chunk.document_id == doc_in_db.id)
            .order_by(Chunk.chunk_index)
        ).all()
    )
    assert len(chunks) == 2
    assert chunks[0].page_number == 1
    assert "vector search" in chunks[0].content
    assert chunks[1].page_number == 2
    assert "Python FastAPI" in chunks[1].content
    assert len(chunks[0].embedding) == settings.embedding_dimension


def test_empty_text_pdf_marks_failed_with_message(
    client: TestClient,
    db_session: Session,
) -> None:
    """A scanned/empty-text PDF fails with the expected user-facing error message."""
    headers = _register_and_login(client, "alice@example.com")
    resp = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("scanned.pdf", _make_blank_pdf_bytes(pages=2), "application/pdf")},
    )
    assert resp.status_code == 201
    doc_id = UUID(resp.json()["id"])

    doc_in_db = db_session.scalar(select(Document).where(Document.id == doc_id))
    assert doc_in_db is not None
    db_session.refresh(doc_in_db)
    assert doc_in_db.status == DocumentStatus.FAILED.value
    assert doc_in_db.error_message == "No extractable text found (the PDF may be scanned images)"
    assert doc_in_db.chunk_count == 0


def test_max_pages_exceeded_marks_failed_without_embedding(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
    fake_embedder: FakeEmbeddingService,
) -> None:
    """PDFs exceeding MAX_PAGES fail before any chunking or embedding runs."""
    monkeypatch.setattr(settings, "max_pages", 2)
    headers = _register_and_login(client, "alice@example.com")
    pdf_bytes = _make_text_pdf_bytes(["Page 1", "Page 2", "Page 3"])

    resp = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("too-long.pdf", pdf_bytes, "application/pdf")},
    )
    assert resp.status_code == 201
    doc_id = UUID(resp.json()["id"])

    doc_in_db = db_session.scalar(select(Document).where(Document.id == doc_id))
    assert doc_in_db is not None
    db_session.refresh(doc_in_db)
    assert doc_in_db.status == DocumentStatus.FAILED.value
    assert doc_in_db.error_message == "Document is too long (maximum 2 pages)"
    assert doc_in_db.page_count == 3
    assert fake_embedder.calls == []


def test_embedding_failure_marks_document_failed_with_safe_message(
    client: TestClient,
    db_session: Session,
) -> None:
    """Embedding errors mark the document failed with a safe error_message."""
    failing_embedder = FakeEmbeddingService(dimension=settings.embedding_dimension, fail=True)
    fastapi_app.dependency_overrides[get_embedding_service] = lambda: failing_embedder

    headers = _register_and_login(client, "alice@example.com")
    resp = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("doc.pdf", _make_text_pdf_bytes(["Some text"]), "application/pdf")},
    )
    assert resp.status_code == 201
    doc_id = UUID(resp.json()["id"])

    doc_in_db = db_session.scalar(select(Document).where(Document.id == doc_id))
    assert doc_in_db is not None
    db_session.refresh(doc_in_db)
    assert doc_in_db.status == DocumentStatus.FAILED.value
    assert doc_in_db.error_message == document_processor.SAFE_FAILURE_MESSAGE
    assert db_session.scalars(select(Chunk).where(Chunk.document_id == doc_id)).all() == []


def test_reprocessing_document_is_idempotent(
    client: TestClient,
    db_session: Session,
    fake_embedder: FakeEmbeddingService,
) -> None:
    """Running process_uploaded_document twice replaces chunks without duplicates."""
    headers = _register_and_login(client, "alice@example.com")
    resp = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("doc.pdf", _make_text_pdf_bytes(["Page one", "Page two"]), "application/pdf")},
    )
    doc_id = UUID(resp.json()["id"])

    test_factory = sessionmaker(autocommit=False, autoflush=False, bind=db_session.get_bind())
    document_processor.process_uploaded_document(
        doc_id,
        session_factory=test_factory,
        embedding_service=fake_embedder,
    )

    chunks = list(db_session.scalars(select(Chunk).where(Chunk.document_id == doc_id)).all())
    assert len(chunks) == 2


def test_upload_rejects_non_pdf_files(client: TestClient, tmp_path: Path) -> None:
    """Reject wrong extension, wrong content type, empty file, and invalid %PDF header."""
    headers = _register_and_login(client, "alice@example.com")

    bad_ext = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("notes.txt", b"hello", "application/pdf")},
    )
    assert bad_ext.status_code == 415

    bad_mime = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("notes.pdf", _make_text_pdf_bytes(["Hello"]), "text/plain")},
    )
    assert bad_mime.status_code == 415

    spoofed = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("fake.pdf", b"NOT_A_PDF_HEADER", "application/pdf")},
    )
    assert spoofed.status_code == 400

    empty = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty.status_code == 400

    assert list(tmp_path.rglob("*.pdf")) == []


def test_upload_rejects_oversized_file(
    client: TestClient,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Files exceeding MAX_UPLOAD_MB are rejected with 413 and cleaned up from disk."""
    monkeypatch.setattr(settings, "max_upload_mb", 1)
    headers = _register_and_login(client, "alice@example.com")

    oversized = b"%PDF-1.4\n" + (b"0" * (1024 * 1024 + 1024))
    resp = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("big.pdf", oversized, "application/pdf")},
    )
    assert resp.status_code == 413
    assert list(tmp_path.rglob("*.pdf")) == []


def test_list_pagination_search_and_sort(client: TestClient) -> None:
    """GET /documents supports pagination, case-insensitive title search, and sorting."""
    headers = _register_and_login(client, "alice@example.com")
    pdf_bytes = _make_text_pdf_bytes(["Sample text"])

    for title in ["Alpha Guide", "Beta Spec", "Gamma Alpha Notes"]:
        res = client.post(
            "/api/v1/documents",
            headers=headers,
            files={"file": (f"{title}.pdf", pdf_bytes, "application/pdf")},
            data={"title": title},
        )
        assert res.status_code == 201

    page1 = client.get(
        "/api/v1/documents?page=1&page_size=2&sort_by=title&sort_order=asc",
        headers=headers,
    )
    assert page1.status_code == 200
    body1 = page1.json()
    assert body1["total"] == 3
    assert [item["title"] for item in body1["items"]] == ["Alpha Guide", "Beta Spec"]

    searched = client.get(
        "/api/v1/documents?search=alpha&sort_by=title&sort_order=desc",
        headers=headers,
    )
    assert searched.status_code == 200
    assert searched.json()["total"] == 2
    assert [item["title"] for item in searched.json()["items"]] == [
        "Gamma Alpha Notes",
        "Alpha Guide",
    ]


def test_user_cannot_read_or_delete_another_users_document(client: TestClient) -> None:
    """Accessing or deleting another user's document returns 404 (not 403)."""
    alice_headers = _register_and_login(client, "alice@example.com")
    bob_headers = _register_and_login(client, "bob@example.com")

    upload = client.post(
        "/api/v1/documents",
        headers=alice_headers,
        files={"file": ("secret.pdf", _make_text_pdf_bytes(["Top secret"]), "application/pdf")},
    )
    doc_id = upload.json()["id"]

    assert client.get(f"/api/v1/documents/{doc_id}", headers=bob_headers).status_code == 404
    assert client.get(f"/api/v1/documents/{doc_id}/pages/1", headers=bob_headers).status_code == 404
    assert client.delete(f"/api/v1/documents/{doc_id}", headers=bob_headers).status_code == 404
    assert client.get("/api/v1/documents", headers=bob_headers).json()["total"] == 0


def test_delete_removes_row_chunks_and_file(
    client: TestClient,
    db_session: Session,
) -> None:
    """DELETE /documents/{id} removes DB row, cascaded chunks, and disk file."""
    headers = _register_and_login(client, "alice@example.com")
    pdf_bytes = _make_text_pdf_bytes(["Chunked content"])

    first = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("first.pdf", pdf_bytes, "application/pdf")},
    )
    first_id = UUID(first.json()["id"])
    first_doc = db_session.scalar(select(Document).where(Document.id == first_id))
    assert first_doc is not None
    first_path = Path(first_doc.storage_path)
    assert first_path.exists()
    assert len(list(db_session.scalars(select(Chunk).where(Chunk.document_id == first_id)).all())) == 1

    del_resp = client.delete(f"/api/v1/documents/{first_id}", headers=headers)
    assert del_resp.status_code == 204
    assert not first_path.exists()
    assert db_session.scalar(select(Document).where(Document.id == first_id)) is None
    assert list(db_session.scalars(select(Chunk).where(Chunk.document_id == first_id)).all()) == []


def test_search_similar_chunks_ranks_closest_and_scopes_to_user(
    client: TestClient,
    db_session: Session,
    fake_embedder: FakeEmbeddingService,
) -> None:
    """search_similar_chunks returns closest chunks by cosine distance and scopes to owner."""
    alice_headers = _register_and_login(client, "alice@example.com")
    bob_headers = _register_and_login(client, "bob@example.com")

    upload = client.post(
        "/api/v1/documents",
        headers=alice_headers,
        files={
            "file": (
                "guide.pdf",
                _make_text_pdf_bytes(["python", "vector vector vector vector vector"]),
                "application/pdf",
            )
        },
    )
    doc_id = UUID(upload.json()["id"])
    alice_me = UUID(client.get("/api/v1/users/me", headers=alice_headers).json()["id"])
    bob_me = UUID(client.get("/api/v1/users/me", headers=bob_headers).json()["id"])

    query_vec = fake_embedder.embed_query("vector vector vector")
    alice_results = chunk_service.search_similar_chunks(
        db=db_session,
        user_id=alice_me,
        document_id=doc_id,
        query_embedding=query_vec,
        limit=1,
    )
    assert len(alice_results) == 1
    assert "vector" in alice_results[0].content

    bob_results = chunk_service.search_similar_chunks(
        db=db_session,
        user_id=bob_me,
        document_id=doc_id,
        query_embedding=query_vec,
        limit=5,
    )
    assert bob_results == []


def test_get_document_page_endpoint(client: TestClient) -> None:
    """GET /documents/{id}/pages/{page} returns page text and 404 for invalid/other user."""
    alice_headers = _register_and_login(client, "alice@example.com")
    bob_headers = _register_and_login(client, "bob@example.com")

    upload = client.post(
        "/api/v1/documents",
        headers=alice_headers,
        files={
            "file": (
                "pages.pdf",
                _make_text_pdf_bytes(["First page text", "Second page text"]),
                "application/pdf",
            )
        },
    )
    doc_id = upload.json()["id"]

    page1 = client.get(f"/api/v1/documents/{doc_id}/pages/1", headers=alice_headers)
    assert page1.status_code == 200
    assert page1.json()["page_number"] == 1
    assert page1.json()["page_count"] == 2
    assert "First page text" in page1.json()["text"]

    page2 = client.get(f"/api/v1/documents/{doc_id}/pages/2", headers=alice_headers)
    assert page2.status_code == 200
    assert "Second page text" in page2.json()["text"]

    assert client.get(f"/api/v1/documents/{doc_id}/pages/0", headers=alice_headers).status_code == 404
    assert client.get(f"/api/v1/documents/{doc_id}/pages/3", headers=alice_headers).status_code == 404
    assert client.get(f"/api/v1/documents/{doc_id}/pages/1", headers=bob_headers).status_code == 404
