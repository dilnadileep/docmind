"""Endpoint tests for conversations and RAG chat messages."""

from collections.abc import Generator, Sequence
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import reset_rate_limiter
from app.main import app as fastapi_app
from app.models.chunk import Chunk
from app.models.conversation import Conversation
from app.models.document import Document, DocumentStatus
from app.models.message import Message
from app.models.user import User
from app.services.embedding_service import EmbeddingService, get_embedding_service
from app.services.llm_client import ChatMessage, LlmClient, LlmProviderError, get_llm_client


class _FakeEmbedder(EmbeddingService):
    def __init__(self, dimension: int = 384) -> None:
        self.dimension = dimension

    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        return [self.embed_query(text) for text in texts]

    def embed_query(self, query: str) -> list[float]:
        vec = [0.0] * self.dimension
        vec[0] = 1.0
        return vec


class _FakeLlm(LlmClient):
    def __init__(self, reply: str = "Answer from context.", fail: bool = False) -> None:
        self.reply = reply
        self.fail = fail
        self.calls: list[list[ChatMessage]] = []

    def generate(self, system_prompt: str, messages: Sequence[ChatMessage]) -> str:
        if self.fail:
            raise LlmProviderError("Simulated upstream timeout")
        self.calls.append(list(messages))
        return self.reply


def _register_and_login(client: TestClient, email: str) -> tuple[UUID, dict[str, str]]:
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongPass123!", "full_name": email.split("@")[0]},
    )
    assert reg.status_code == 201
    user_id = UUID(reg.json()["id"])
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPass123!"},
    )
    assert login.status_code == 200
    return user_id, {"Authorization": f"Bearer {login.json()['access_token']}"}


def _seed_document_with_chunk(
    db_session: Session,
    user_id: UUID,
    status: DocumentStatus = DocumentStatus.READY,
    content: str = "DocMind stores embeddings in PostgreSQL pgvector.",
) -> Document:
    doc = Document(
        user_id=user_id,
        title="DocMind Spec",
        filename="spec.pdf",
        storage_path="/tmp/spec.pdf",
        size_bytes=512,
        page_count=1,
        chunk_count=1 if status == DocumentStatus.READY else 0,
        status=status.value,
    )
    db_session.add(doc)
    db_session.flush()
    if status == DocumentStatus.READY:
        db_session.add(
            Chunk(
                document_id=doc.id,
                page_number=1,
                chunk_index=0,
                content=content,
                embedding=[1.0] + [0.0] * (settings.embedding_dimension - 1),
            )
        )
    db_session.commit()
    db_session.refresh(doc)
    return doc


@pytest.fixture(autouse=True)
def _reset_overrides_and_rate_limit(monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    reset_rate_limiter()
    monkeypatch.setattr(settings, "rag_min_score", 0.3)
    embedder = _FakeEmbedder(settings.embedding_dimension)
    llm = _FakeLlm()
    fastapi_app.dependency_overrides[get_embedding_service] = lambda: embedder
    fastapi_app.dependency_overrides[get_llm_client] = lambda: llm
    yield
    fastapi_app.dependency_overrides.pop(get_embedding_service, None)
    fastapi_app.dependency_overrides.pop(get_llm_client, None)
    reset_rate_limiter()


def test_conversation_endpoints_require_auth(client: TestClient) -> None:
    """All conversation and message routes reject unauthenticated calls with 401."""
    random_id = uuid4()
    assert client.post(f"/api/v1/documents/{random_id}/conversations").status_code == 401
    assert client.get(f"/api/v1/documents/{random_id}/conversations").status_code == 401
    assert client.get(f"/api/v1/conversations/{random_id}/messages").status_code == 401
    assert (
        client.post(
            f"/api/v1/conversations/{random_id}/messages",
            json={"question": "Hello?"},
        ).status_code
        == 401
    )
    assert client.delete(f"/api/v1/conversations/{random_id}").status_code == 401


def test_create_conversation_ready_vs_not_ready(
    client: TestClient,
    db_session: Session,
) -> None:
    """Creating a conversation succeeds for ready docs and returns 409 for non-ready docs."""
    alice_id, alice_headers = _register_and_login(client, "alice@example.com")
    ready_doc = _seed_document_with_chunk(db_session, alice_id, DocumentStatus.READY)
    processing_doc = _seed_document_with_chunk(db_session, alice_id, DocumentStatus.PROCESSING)

    ok_resp = client.post(
        f"/api/v1/documents/{ready_doc.id}/conversations",
        headers=alice_headers,
    )
    assert ok_resp.status_code == 201
    assert ok_resp.json()["document_id"] == str(ready_doc.id)

    conflict_resp = client.post(
        f"/api/v1/documents/{processing_doc.id}/conversations",
        headers=alice_headers,
    )
    assert conflict_resp.status_code == 409


def test_ownership_isolation_returns_404(
    client: TestClient,
    db_session: Session,
) -> None:
    """Another user cannot list, view, post to, or delete Alice's conversation."""
    alice_id, alice_headers = _register_and_login(client, "alice@example.com")
    _, bob_headers = _register_and_login(client, "bob@example.com")
    doc = _seed_document_with_chunk(db_session, alice_id)

    conv_id = client.post(
        f"/api/v1/documents/{doc.id}/conversations",
        headers=alice_headers,
    ).json()["id"]

    assert client.post(f"/api/v1/documents/{doc.id}/conversations", headers=bob_headers).status_code == 404
    assert client.get(f"/api/v1/documents/{doc.id}/conversations", headers=bob_headers).status_code == 404
    assert client.get(f"/api/v1/conversations/{conv_id}/messages", headers=bob_headers).status_code == 404
    assert (
        client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            headers=bob_headers,
            json={"question": "Steal info"},
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/conversations/{conv_id}", headers=bob_headers).status_code == 404


def test_post_message_validation_saving_title_and_history_order(
    client: TestClient,
    db_session: Session,
) -> None:
    """Message endpoint validates input, saves user+assistant turns, sets title, and orders history."""
    alice_id, alice_headers = _register_and_login(client, "alice@example.com")
    doc = _seed_document_with_chunk(db_session, alice_id)

    conv_id = client.post(
        f"/api/v1/documents/{doc.id}/conversations",
        headers=alice_headers,
    ).json()["id"]

    # Validation failures
    assert (
        client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            headers=alice_headers,
            json={"question": "   "},
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            headers=alice_headers,
            json={"question": "x" * 1001},
        ).status_code
        == 422
    )

    first_q = "  Where does DocMind store its vector embeddings in detail? Please explain.  "
    resp1 = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=alice_headers,
        json={"question": first_q},
    )
    assert resp1.status_code == 201
    body1 = resp1.json()
    assert body1["role"] == "assistant"
    assert body1["content"] == "Answer from context."
    assert len(body1["sources"]) == 1
    assert body1["sources"][0]["page_number"] == 1

    # Title auto-set from first 60 chars of first trimmed question.
    conv_list = client.get(
        f"/api/v1/documents/{doc.id}/conversations",
        headers=alice_headers,
    ).json()
    assert conv_list[0]["title"] == first_q.strip()[:60]

    # Follow-up question keeps existing title and appends history.
    resp2 = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=alice_headers,
        json={"question": "Anything else?"},
    )
    assert resp2.status_code == 201

    history = client.get(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=alice_headers,
    )
    assert history.status_code == 200
    roles_and_text = [(m["role"], m["content"]) for m in history.json()]
    assert roles_and_text == [
        ("user", first_q.strip()),
        ("assistant", "Answer from context."),
        ("user", "Anything else?"),
        ("assistant", "Answer from context."),
    ]


def test_list_conversations_newest_first_and_delete_cascade(
    client: TestClient,
    db_session: Session,
) -> None:
    """GET /documents/{id}/conversations returns newest first and DELETE cascades messages."""
    alice_id, alice_headers = _register_and_login(client, "alice@example.com")
    doc = _seed_document_with_chunk(db_session, alice_id)

    c1 = client.post(
        f"/api/v1/documents/{doc.id}/conversations",
        headers=alice_headers,
        json={"title": "First"},
    ).json()["id"]
    c2 = client.post(
        f"/api/v1/documents/{doc.id}/conversations",
        headers=alice_headers,
        json={"title": "Second"},
    ).json()["id"]

    listed = client.get(
        f"/api/v1/documents/{doc.id}/conversations",
        headers=alice_headers,
    ).json()
    assert [c["id"] for c in listed] == [c2, c1]

    client.post(
        f"/api/v1/conversations/{c1}/messages",
        headers=alice_headers,
        json={"question": "Hello"},
    )
    assert client.delete(f"/api/v1/conversations/{c1}", headers=alice_headers).status_code == 204
    assert db_session.scalar(select(Conversation).where(Conversation.id == UUID(c1))) is None
    assert (
        list(db_session.scalars(select(Message).where(Message.conversation_id == UUID(c1))).all())
        == []
    )


def test_llm_failure_returns_502_and_saves_nothing(
    client: TestClient,
    db_session: Session,
) -> None:
    """LLM timeout/error returns 502 with safe detail and leaves DB unchanged."""
    failing_llm = _FakeLlm(fail=True)
    fastapi_app.dependency_overrides[get_llm_client] = lambda: failing_llm

    alice_id, alice_headers = _register_and_login(client, "alice@example.com")
    doc = _seed_document_with_chunk(db_session, alice_id)
    conv_id = client.post(
        f"/api/v1/documents/{doc.id}/conversations",
        headers=alice_headers,
    ).json()["id"]

    resp = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=alice_headers,
        json={"question": "Will this fail?"},
    )
    assert resp.status_code == 502
    assert resp.json()["detail"] == "The AI service is temporarily unavailable, please try again"

    assert (
        client.get(
            f"/api/v1/conversations/{conv_id}/messages",
            headers=alice_headers,
        ).json()
        == []
    )
    conv = db_session.scalar(select(Conversation).where(Conversation.id == UUID(conv_id)))
    assert conv is not None
    assert conv.title is None


def test_chat_rate_limit_returns_429(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Exceeding CHAT_RATE_LIMIT_PER_MINUTE returns HTTP 429."""
    monkeypatch.setattr(settings, "chat_rate_limit_per_minute", 2)
    alice_id, alice_headers = _register_and_login(client, "alice@example.com")
    doc = _seed_document_with_chunk(db_session, alice_id)
    conv_id = client.post(
        f"/api/v1/documents/{doc.id}/conversations",
        headers=alice_headers,
    ).json()["id"]

    for _ in range(2):
        ok = client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            headers=alice_headers,
            json={"question": "Ping"},
        )
        assert ok.status_code == 201

    limited = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=alice_headers,
        json={"question": "One too many"},
    )
    assert limited.status_code == 429
