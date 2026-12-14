"""Tests for registration, login, refresh, logout, and GET /api/v1/users/me."""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token, hash_refresh_token, verify_password
from app.models.refresh_token import RefreshToken
from app.models.user import User


def _register_payload(
    email: str = "alice@example.com",
    password: str = "StrongPass123!",
    full_name: str | None = "Alice Example",
) -> dict[str, object]:
    payload: dict[str, object] = {"email": email, "password": password}
    if full_name is not None:
        payload["full_name"] = full_name
    return payload


def test_register_success_hashes_password_with_bcrypt(
    client: TestClient,
    db_session: Session,
) -> None:
    """Registering creates an active user with a bcrypt password hash and hides the secret."""
    response = client.post(
        "/api/v1/auth/register",
        json=_register_payload(email="  Alice@Example.COM "),
    )
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "alice@example.com"
    assert data["full_name"] == "Alice Example"
    assert data["is_active"] is True
    assert "password" not in data
    assert "hashed_password" not in data

    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    assert user is not None
    assert user.hashed_password != "StrongPass123!"
    assert user.hashed_password.startswith("$2")
    assert verify_password("StrongPass123!", user.hashed_password)


def test_register_duplicate_email_returns_conflict(client: TestClient) -> None:
    """Registering twice with the same email (case-insensitive) fails with 409."""
    first = client.post("/api/v1/auth/register", json=_register_payload())
    assert first.status_code == 201

    duplicate = client.post(
        "/api/v1/auth/register",
        json=_register_payload(email="ALICE@example.com"),
    )
    assert duplicate.status_code == 409


def test_register_invalid_payload_returns_422(client: TestClient) -> None:
    """Short passwords and invalid emails fail request validation."""
    short_pw = client.post(
        "/api/v1/auth/register",
        json=_register_payload(password="short"),
    )
    assert short_pw.status_code == 422

    bad_email = client.post(
        "/api/v1/auth/register",
        json=_register_payload(email="not-an-email"),
    )
    assert bad_email.status_code == 422


def test_login_success_issues_15min_access_and_hashed_refresh_token(
    client: TestClient,
    db_session: Session,
) -> None:
    """Login returns a 15-minute JWT access token and stores the refresh token hashed in DB."""
    client.post("/api/v1/auth/register", json=_register_payload())

    response = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["refresh_token"]

    claims = decode_access_token(body["access_token"])
    assert int((claims.exp - claims.iat).total_seconds()) == 15 * 60

    stored = db_session.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(body["refresh_token"])
        )
    )
    assert stored is not None
    assert stored.token_hash != body["refresh_token"]
    assert stored.revoked_at is None


def test_login_wrong_password_or_unknown_email_returns_401(client: TestClient) -> None:
    """Invalid credentials return 401 Unauthorized."""
    client.post("/api/v1/auth/register", json=_register_payload())

    wrong_pw = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "WrongPassword!"},
    )
    assert wrong_pw.status_code == 401

    unknown = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "StrongPass123!"},
    )
    assert unknown.status_code == 401


def test_login_inactive_user_returns_401(
    client: TestClient,
    db_session: Session,
) -> None:
    """Inactive users cannot log in."""
    client.post("/api/v1/auth/register", json=_register_payload())
    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    assert user is not None
    user.is_active = False
    db_session.commit()

    response = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    assert response.status_code == 401


def test_refresh_rotates_token_and_rejects_reuse(
    client: TestClient,
    db_session: Session,
) -> None:
    """Refreshing issues a new pair, revokes the old refresh token, and blocks reuse."""
    client.post("/api/v1/auth/register", json=_register_payload())
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    old_refresh = login_resp.json()["refresh_token"]

    refresh_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert refresh_resp.status_code == 200
    new_tokens = refresh_resp.json()
    assert new_tokens["access_token"]
    assert new_tokens["refresh_token"] != old_refresh

    old_record = db_session.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(old_refresh))
    )
    assert old_record is not None
    assert old_record.revoked_at is not None

    reuse_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert reuse_resp.status_code == 401


def test_refresh_invalid_or_expired_token_returns_401(
    client: TestClient,
    db_session: Session,
) -> None:
    """Unknown or expired refresh tokens are rejected with 401."""
    unknown_resp = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": "completely-invalid-token"},
    )
    assert unknown_resp.status_code == 401

    client.post("/api/v1/auth/register", json=_register_payload())
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    refresh_token = login_resp.json()["refresh_token"]
    record = db_session.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(refresh_token))
    )
    assert record is not None
    record.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db_session.commit()

    expired_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert expired_resp.status_code == 401


def test_logout_revokes_refresh_token_and_prevents_reuse(client: TestClient) -> None:
    """Logout revokes the refresh token; subsequent refresh or logout fails with 401."""
    client.post("/api/v1/auth/register", json=_register_payload())
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    refresh_token = login_resp.json()["refresh_token"]

    logout_resp = client.post("/api/v1/auth/logout", json={"refresh_token": refresh_token})
    assert logout_resp.status_code == 200
    assert logout_resp.json() == {"message": "Logged out successfully"}

    refresh_after = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert refresh_after.status_code == 401

    double_logout = client.post("/api/v1/auth/logout", json={"refresh_token": refresh_token})
    assert double_logout.status_code == 401


def test_logout_invalid_token_returns_401(client: TestClient) -> None:
    """Logging out with an unknown refresh token returns 401."""
    resp = client.post("/api/v1/auth/logout", json={"refresh_token": "nonexistent-token"})
    assert resp.status_code == 401


def test_get_users_me_success(client: TestClient) -> None:
    """GET /api/v1/users/me returns the authenticated user's profile."""
    client.post("/api/v1/auth/register", json=_register_payload())
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    access_token = login_resp.json()["access_token"]

    me_resp = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert me_resp.status_code == 200
    data = me_resp.json()
    assert data["email"] == "alice@example.com"
    assert data["full_name"] == "Alice Example"
    assert data["is_active"] is True


def test_get_users_me_failures(client: TestClient, db_session: Session) -> None:
    """Missing, invalid, expired, non-access, or deactivated-user tokens return 401."""
    assert client.get("/api/v1/users/me").status_code == 401
    assert (
        client.get("/api/v1/users/me", headers={"Authorization": "Bearer not-a-jwt"}).status_code
        == 401
    )

    expired_token = create_access_token(
        subject=str(uuid4()),
        expires_delta=timedelta(minutes=-5),
    )
    assert (
        client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {expired_token}"},
        ).status_code
        == 401
    )

    wrong_type_token = jwt.encode(
        {
            "sub": str(uuid4()),
            "type": "refresh",
            "iat": int(datetime.now(UTC).timestamp()),
            "exp": int((datetime.now(UTC) + timedelta(minutes=15)).timestamp()),
        },
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    assert (
        client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {wrong_type_token}"},
        ).status_code
        == 401
    )

    client.post("/api/v1/auth/register", json=_register_payload())
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    access_token = login_resp.json()["access_token"]
    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    assert user is not None
    user.is_active = False
    db_session.commit()

    assert (
        client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {access_token}"},
        ).status_code
        == 401
    )
