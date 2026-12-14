"""Password hashing, JWT access tokens, and refresh token utilities."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
import hashlib
import secrets

import bcrypt
import jwt

from app.core.config import settings


class TokenValidationError(Exception):
    """Raised when an access token is invalid, expired, or malformed."""


@dataclass(frozen=True)
class AccessTokenPayload:
    """Validated claims extracted from a JWT access token."""

    sub: str
    token_type: str
    exp: datetime
    iat: datetime


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against a bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except ValueError:
        return False


def create_access_token(
    subject: str,
    expires_delta: timedelta | None = None,
) -> str:
    """Create a signed JWT access token with a 15-minute default lifetime."""
    now = datetime.now(UTC)
    expire = now + (
        expires_delta
        if expires_delta is not None
        else timedelta(minutes=settings.access_token_expire_minutes)
    )
    payload: dict[str, object] = {
        "sub": subject,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> AccessTokenPayload:
    """Decode and validate a JWT access token."""
    try:
        raw_payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "type", "exp", "iat"]},
        )
    except jwt.PyJWTError as exc:
        raise TokenValidationError("Invalid or expired access token") from exc

    sub = raw_payload.get("sub")
    token_type = raw_payload.get("type")
    exp_raw = raw_payload.get("exp")
    iat_raw = raw_payload.get("iat")

    if (
        not isinstance(sub, str)
        or token_type != "access"
        or not isinstance(exp_raw, int)
        or not isinstance(iat_raw, int)
    ):
        raise TokenValidationError("Invalid access token claims")

    return AccessTokenPayload(
        sub=sub,
        token_type=token_type,
        exp=datetime.fromtimestamp(exp_raw, tz=UTC),
        iat=datetime.fromtimestamp(iat_raw, tz=UTC),
    )


def generate_refresh_token() -> str:
    """Generate a cryptographically secure random refresh token."""
    return secrets.token_urlsafe(48)


def hash_refresh_token(token: str) -> str:
    """Compute a deterministic SHA-256 hex digest of a refresh token for DB storage."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
