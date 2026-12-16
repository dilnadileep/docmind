"""Tests for dashboard summary, profile management, account deletion, and auth rate limits."""

from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.chunk import Chunk
from app.models.conversation import Conversation
from app.models.document import Document, DocumentStatus
from app.models.message import Message, MessageRole
from app.models.refresh_token import RefreshToken
from app.models.user import User


def _register_and_login(
    client: TestClient,
    email: str,
    password: str = "StrongPass123!",
    full_name: str = "Test User",
) -> tuple[UUID, dict[str, str], str]:
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert reg.status_code == 201
    user_id = UUID(reg.json()["id"])

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    body = login.json()
    return user_id, {"Authorization": f"Bearer {body['access_token']}"}, body["refresh_token"]


def test_dashboard_summary_counts_ordering_limits_and_user_scoping(
    client: TestClient,
    db_session: Session,
) -> None:
    """Dashboard summary returns accurate counts, top-5 recent lists, and excludes other users."""
    alice_id, alice_headers, _ = _register_and_login(client, "alice@example.com")
    bob_id, _, _ = _register_and_login(client, "bob@example.com")

    base_time = datetime(2026, 12, 15, 10, 0, tzinfo=UTC)
    statuses = [
        DocumentStatus.READY.value,
        DocumentStatus.READY.value,
        DocumentStatus.PROCESSING.value,
        DocumentStatus.FAILED.value,
        DocumentStatus.READY.value,
        DocumentStatus.READY.value,
    ]
    alice_docs: list[Document] = []
    for idx, doc_status in enumerate(statuses):
        doc = Document(
            user_id=alice_id,
            title=f"Alice Doc {idx}",
            filename=f"doc{idx}.pdf",
            storage_path=f"/tmp/doc{idx}.pdf",
            size_bytes=100,
            page_count=1,
            chunk_count=1 if doc_status == DocumentStatus.READY.value else 0,
            status=doc_status,
            created_at=base_time + timedelta(minutes=idx),
        )
        db_session.add(doc)
        alice_docs.append(doc)

    # Bob's document and conversation must never appear in Alice's dashboard.
    bob_doc = Document(
        user_id=bob_id,
        title="Bob Secret Doc",
        filename="bob.pdf",
        storage_path="/tmp/bob.pdf",
        size_bytes=100,
        status=DocumentStatus.READY.value,
        created_at=base_time + timedelta(hours=2),
    )
    db_session.add(bob_doc)
    db_session.flush()

    for idx in range(6):
        conv = Conversation(
            user_id=alice_id,
            document_id=alice_docs[0].id,
            title=f"Alice Conv {idx}",
            created_at=base_time + timedelta(minutes=20 + idx),
        )
        db_session.add(conv)
        db_session.flush()
        db_session.add(
            Message(
                conversation_id=conv.id,
                role=MessageRole.USER.value,
                content=f"Question {idx}",
            )
        )
        db_session.add(
            Message(
                conversation_id=conv.id,
                role=MessageRole.ASSISTANT.value,
                content=f"Answer {idx}",
            )
        )

    bob_conv = Conversation(
        user_id=bob_id,
        document_id=bob_doc.id,
        title="Bob Conv",
        created_at=base_time + timedelta(hours=2),
    )
    db_session.add(bob_conv)
    db_session.flush()
    db_session.add(
        Message(
            conversation_id=bob_conv.id,
            role=MessageRole.USER.value,
            content="Bob Question",
        )
    )
    db_session.commit()

    resp = client.get("/api/v1/dashboard/summary", headers=alice_headers)
    assert resp.status_code == 200
    data = resp.json()

    assert data["total_documents"] == 6
    assert data["ready_documents"] == 4
    assert data["processing_documents"] == 1
    assert data["failed_documents"] == 1
    assert data["total_conversations"] == 6
    assert data["total_questions"] == 6
    assert data["last_upload_at"] is not None

    assert len(data["recent_documents"]) == 5
    assert [d["title"] for d in data["recent_documents"]] == [
        "Alice Doc 5",
        "Alice Doc 4",
        "Alice Doc 3",
        "Alice Doc 2",
        "Alice Doc 1",
    ]
    assert len(data["recent_conversations"]) == 5
    assert [c["title"] for c in data["recent_conversations"]] == [
        "Alice Conv 5",
        "Alice Conv 4",
        "Alice Conv 3",
        "Alice Conv 2",
        "Alice Conv 1",
    ]
    assert all(c["document_title"] == "Alice Doc 0" for c in data["recent_conversations"])


def test_update_profile_name_validation_and_success(client: TestClient) -> None:
    """PATCH /users/me trims and validates display name."""
    _, headers, _ = _register_and_login(client, "alice@example.com", full_name="Old Name")

    assert client.patch("/api/v1/users/me", headers=headers, json={"full_name": "   "}).status_code == 422
    assert client.patch("/api/v1/users/me", headers=headers, json={"full_name": "a" * 101}).status_code == 422

    ok = client.patch("/api/v1/users/me", headers=headers, json={"full_name": "  Alice Updated  "})
    assert ok.status_code == 200
    assert ok.json()["full_name"] == "Alice Updated"


def test_change_password_validation_and_revokes_refresh_tokens(
    client: TestClient,
    db_session: Session,
) -> None:
    """Changing password checks current password, rejects identical password, and revokes tokens."""
    user_id, headers, refresh_token = _register_and_login(client, "alice@example.com")

    wrong = client.post(
        "/api/v1/users/me/change-password",
        headers=headers,
        json={"current_password": "WrongPassword!", "new_password": "NewStrongPassword1!"},
    )
    assert wrong.status_code == 400

    same = client.post(
        "/api/v1/users/me/change-password",
        headers=headers,
        json={"current_password": "StrongPass123!", "new_password": "StrongPass123!"},
    )
    assert same.status_code == 400

    ok = client.post(
        "/api/v1/users/me/change-password",
        headers=headers,
        json={"current_password": "StrongPass123!", "new_password": "NewStrongPassword1!"},
    )
    assert ok.status_code == 200
    assert "log in again" in ok.json()["message"].lower()

    # All existing refresh tokens are revoked.
    assert (
        client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token}).status_code
        == 401
    )
    tokens = list(
        db_session.scalars(select(RefreshToken).where(RefreshToken.user_id == user_id)).all()
    )
    assert all(t.revoked_at is not None for t in tokens)

    # New password works for login.
    new_login = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "NewStrongPassword1!"},
    )
    assert new_login.status_code == 200


def test_delete_account_removes_db_rows_and_files_and_requires_password(
    client: TestClient,
    db_session: Session,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """DELETE /users/me verifies password, cascades DB rows, and deletes user storage folder."""
    monkeypatch.setattr(settings, "storage_dir", str(tmp_path))
    user_id, headers, _ = _register_and_login(client, "alice@example.com")

    user_dir = tmp_path / str(user_id)
    user_dir.mkdir(parents=True, exist_ok=True)
    pdf_file = user_dir / "abc.pdf"
    pdf_file.write_bytes(b"%PDF-1.4\n")

    doc = Document(
        user_id=user_id,
        title="My Doc",
        filename="my.pdf",
        storage_path=str(pdf_file),
        size_bytes=9,
        page_count=1,
        chunk_count=1,
        status=DocumentStatus.READY.value,
    )
    db_session.add(doc)
    db_session.flush()
    db_session.add(
        Chunk(
            document_id=doc.id,
            page_number=1,
            chunk_index=0,
            content="content",
            embedding=[1.0] + [0.0] * (settings.embedding_dimension - 1),
        )
    )
    conv = Conversation(user_id=user_id, document_id=doc.id, title="Chat")
    db_session.add(conv)
    db_session.flush()
    db_session.add(Message(conversation_id=conv.id, role=MessageRole.USER.value, content="Hi"))
    db_session.commit()

    wrong_pw = client.request(
        "DELETE",
        "/api/v1/users/me",
        headers=headers,
        json={"password": "WrongPassword!"},
    )
    assert wrong_pw.status_code == 400
    assert pdf_file.exists()

    ok = client.request(
        "DELETE",
        "/api/v1/users/me",
        headers=headers,
        json={"password": "StrongPass123!"},
    )
    assert ok.status_code == 204
    assert not user_dir.exists()
    assert db_session.get(User, user_id) is None
    assert db_session.scalars(select(Document).where(Document.user_id == user_id)).all() == []
    assert db_session.scalars(select(Conversation).where(Conversation.user_id == user_id)).all() == []


def test_login_and_register_rate_limiting(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Failed logins per (IP, email) and registrations per IP return 429; successful login is not counted."""
    monkeypatch.setattr(settings, "auth_rate_limit_per_minute", 2)

    assert (
        client.post(
            "/api/v1/auth/register",
            json={"email": "u1@example.com", "password": "StrongPass123!"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/auth/register",
            json={"email": "u2@example.com", "password": "StrongPass123!"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/auth/register",
            json={"email": "u3@example.com", "password": "StrongPass123!"},
        ).status_code
        == 429
    )

    # Successful logins do not consume the failed-login allowance.
    for _ in range(3):
        assert (
            client.post(
                "/api/v1/auth/login",
                json={"email": "u1@example.com", "password": "StrongPass123!"},
            ).status_code
            == 200
        )

    # Failed logins for (IP, u1@example.com) trigger 429 after 2 failures.
    for _ in range(2):
        assert (
            client.post(
                "/api/v1/auth/login",
                json={"email": "u1@example.com", "password": "WrongPassword!"},
            ).status_code
            == 401
        )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "u1@example.com", "password": "WrongPassword!"},
        ).status_code
        == 429
    )

    # Another email (u2@example.com) from the same IP is not blocked.
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "u2@example.com", "password": "StrongPass123!"},
        ).status_code
        == 200
    )
