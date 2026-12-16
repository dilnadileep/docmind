"""Tests for production config validation, registration invite code, and daily question limits."""

from collections.abc import Sequence

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings, settings
from app.core.security import create_access_token, hash_password
from app.main import app as fastapi_app
from app.models.conversation import Conversation
from app.models.document import Document, DocumentStatus
from app.models.user import User
from app.services.embedding_service import EmbeddingService, get_embedding_service
from app.services.llm_client import ChatMessage, LlmClient, get_llm_client


class _FakeEmbeddingService(EmbeddingService):
    """Deterministic in-memory embedding service for tests."""

    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        return [[0.1] * settings.embedding_dimension for _ in texts]

    def embed_query(self, query: str) -> list[float]:
        return [0.1] * settings.embedding_dimension


class _FakeLlmClient(LlmClient):
    """Deterministic LLM client for tests."""

    def generate(self, system_prompt: str, messages: Sequence[ChatMessage]) -> str:
        return "Test answer."


def test_validate_production_settings_allows_development_defaults() -> None:
    """Development mode should not reject default secrets or localhost CORS."""
    dev_settings = Settings(environment="development")
    dev_settings.validate_production_settings()


def test_validate_production_settings_rejects_invalid_configs() -> None:
    """Production mode must reject default/short JWT secret, unsafe CORS, and default DB pass."""
    base_kwargs = {
        "environment": "production",
        "jwt_secret_key": "a" * 32,
        "cors_origins": "https://docmind.example.com",
        "database_url": "postgresql+psycopg://docmind:strong-db-pass@postgres:5432/docmind",
    }

    # Valid config passes
    Settings(**base_kwargs).validate_production_settings()

    # Default or short JWT secret
    with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
        Settings(**{**base_kwargs, "jwt_secret_key": "short"}).validate_production_settings()
    with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
        Settings(
            **{**base_kwargs, "jwt_secret_key": "change-me-in-production-min-32-bytes"}
        ).validate_production_settings()

    # Unsafe CORS origins
    for bad_cors in ("", "*", "http://localhost:4200", "https://127.0.0.1"):
        with pytest.raises(ValueError, match="CORS_ORIGINS"):
            Settings(**{**base_kwargs, "cors_origins": bad_cors}).validate_production_settings()

    # Default or empty DB password
    for bad_db in (
        "postgresql+psycopg://docmind:docmind@postgres:5432/docmind",
        "postgresql+psycopg://docmind@postgres:5432/docmind",
    ):
        with pytest.raises(ValueError, match="DATABASE_URL"):
            Settings(**{**base_kwargs, "database_url": bad_db}).validate_production_settings()


def test_registration_info_and_invite_code(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Registration info reflects invite_required and /register enforces invite_code when set."""
    monkeypatch.setattr(settings, "registration_invite_code", "")
    info_res = client.get("/api/v1/auth/registration-info")
    assert info_res.status_code == 200
    assert info_res.json() == {"invite_required": False}

    monkeypatch.setattr(settings, "registration_invite_code", "secret-invite-42")
    info_res = client.get("/api/v1/auth/registration-info")
    assert info_res.status_code == 200
    assert info_res.json() == {"invite_required": True}

    # Missing invite code -> 403
    missing_res = client.post(
        "/api/v1/auth/register",
        json={"email": "invitee1@example.com", "password": "Password123!", "full_name": "Invitee"},
    )
    assert missing_res.status_code == 403

    # Wrong invite code -> 403
    wrong_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "invitee1@example.com",
            "password": "Password123!",
            "full_name": "Invitee",
            "invite_code": "wrong-code",
        },
    )
    assert wrong_res.status_code == 403

    # Matching invite code -> 201
    ok_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "invitee1@example.com",
            "password": "Password123!",
            "full_name": "Invitee",
            "invite_code": "secret-invite-42",
        },
    )
    assert ok_res.status_code == 201


def test_daily_question_limit_per_user(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Enforce DAILY_QUESTION_LIMIT_PER_USER per user per UTC day and allow 0 = unlimited."""
    user1 = User(
        email="limit1@example.com",
        hashed_password=hash_password("Password123!"),
        full_name="Limit One",
    )
    user2 = User(
        email="limit2@example.com",
        hashed_password=hash_password("Password123!"),
        full_name="Limit Two",
    )
    db_session.add_all([user1, user2])
    db_session.commit()
    db_session.refresh(user1)
    db_session.refresh(user2)

    doc1 = Document(
        user_id=user1.id,
        title="Doc 1",
        filename="doc1.pdf",
        storage_path="doc1.pdf",
        size_bytes=100,
        status=DocumentStatus.READY.value,
    )
    doc2 = Document(
        user_id=user2.id,
        title="Doc 2",
        filename="doc2.pdf",
        storage_path="doc2.pdf",
        size_bytes=100,
        status=DocumentStatus.READY.value,
    )
    db_session.add_all([doc1, doc2])
    db_session.commit()
    db_session.refresh(doc1)
    db_session.refresh(doc2)

    conv1 = Conversation(user_id=user1.id, document_id=doc1.id, title="Conv 1")
    conv2 = Conversation(user_id=user2.id, document_id=doc2.id, title="Conv 2")
    db_session.add_all([conv1, conv2])
    db_session.commit()
    db_session.refresh(conv1)
    db_session.refresh(conv2)

    fastapi_app.dependency_overrides[get_embedding_service] = lambda: _FakeEmbeddingService()
    fastapi_app.dependency_overrides[get_llm_client] = lambda: _FakeLlmClient()

    token1 = create_access_token(str(user1.id))
    token2 = create_access_token(str(user2.id))
    headers1 = {"Authorization": f"Bearer {token1}"}
    headers2 = {"Authorization": f"Bearer {token2}"}

    monkeypatch.setattr(settings, "daily_question_limit_per_user", 2)

    assert (
        client.post(
            f"/api/v1/conversations/{conv1.id}/messages",
            json={"question": "Q1"},
            headers=headers1,
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/conversations/{conv1.id}/messages",
            json={"question": "Q2"},
            headers=headers1,
        ).status_code
        == 201
    )

    blocked = client.post(
        f"/api/v1/conversations/{conv1.id}/messages",
        json={"question": "Q3"},
        headers=headers1,
    )
    assert blocked.status_code == 429
    assert "Daily question limit reached" in blocked.json()["detail"]

    # Another user still has their own daily allowance
    assert (
        client.post(
            f"/api/v1/conversations/{conv2.id}/messages",
            json={"question": "Other user Q1"},
            headers=headers2,
        ).status_code
        == 201
    )

    # Setting limit to 0 disables the daily limit
    monkeypatch.setattr(settings, "daily_question_limit_per_user", 0)
    assert (
        client.post(
            f"/api/v1/conversations/{conv1.id}/messages",
            json={"question": "Q4 unlimited"},
            headers=headers1,
        ).status_code
        == 201
    )


def test_security_headers_present(client: TestClient) -> None:
    """Responses include standard security headers."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
