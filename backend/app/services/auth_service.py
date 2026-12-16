"""Authentication and token lifecycle business logic."""

import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.schemas.auth import RegisterRequest, TokenResponse


def _normalize_email(email: str) -> str:
    """Normalize email addresses for case-insensitive uniqueness and lookup."""
    return email.strip().lower()


def _ensure_utc(dt: datetime) -> datetime:
    """Attach UTC tzinfo when a database backend returns naive datetimes."""
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt


def register_user(db: Session, payload: RegisterRequest) -> User:
    """Create a new user with a bcrypt-hashed password."""
    required_invite = settings.registration_invite_code.strip()
    if required_invite:
        provided_invite = (payload.invite_code or "").strip()
        if not secrets.compare_digest(provided_invite, required_invite):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid or missing invite code",
            )

    normalized_email = _normalize_email(payload.email)
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists",
        )

    user = User(
        email=normalized_email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name.strip() if payload.full_name else None,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists",
        ) from exc
    db.refresh(user)
    return user


def authenticate_user(db: Session, email: str, password: str) -> User:
    """Validate credentials and ensure the user account is active."""
    normalized_email = _normalize_email(email)
    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def create_token_pair(db: Session, user: User) -> TokenResponse:
    """Issue a JWT access token and persist a hashed refresh token."""
    raw_refresh_token = generate_refresh_token()
    refresh_record = RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(raw_refresh_token),
        expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(refresh_record)
    db.commit()

    access_token = create_access_token(subject=str(user.id))
    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh_token,
    )


def _get_active_refresh_record(db: Session, raw_refresh_token: str) -> RefreshToken:
    """Look up a refresh token by hash and ensure it is neither revoked nor expired."""
    token_hash = hash_refresh_token(raw_refresh_token)
    record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    if record is None or record.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or revoked refresh token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if _ensure_utc(record.expires_at) <= datetime.now(UTC):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return record


def refresh_access_token(db: Session, raw_refresh_token: str) -> TokenResponse:
    """Rotate a valid refresh token and return a fresh access and refresh token pair."""
    record = _get_active_refresh_record(db, raw_refresh_token)
    user = db.get(User, record.user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is unavailable",
            headers={"WWW-Authenticate": "Bearer"},
        )

    record.revoked_at = datetime.now(UTC)
    return create_token_pair(db, user)


def revoke_refresh_token(db: Session, raw_refresh_token: str) -> None:
    """Revoke an active refresh token on logout."""
    record = _get_active_refresh_record(db, raw_refresh_token)
    record.revoked_at = datetime.now(UTC)
    db.commit()
