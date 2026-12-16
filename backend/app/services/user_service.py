"""Profile update, password change, and permanent account deletion service."""

from datetime import UTC, datetime
import logging
from pathlib import Path
import shutil

from fastapi import HTTPException, status
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.models.refresh_token import RefreshToken
from app.models.user import User

logger = logging.getLogger(__name__)


def update_profile(db: Session, user: User, full_name: str) -> User:
    """Update the authenticated user's display name."""
    user.full_name = full_name
    db.commit()
    db.refresh(user)
    return user


def change_password(
    db: Session,
    user: User,
    current_password: str,
    new_password: str,
) -> None:
    """Verify current password, update hash, and revoke all active refresh tokens."""
    if not verify_password(current_password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    if new_password == current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from the current password",
        )

    user.hashed_password = hash_password(new_password)
    db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.user_id == user.id,
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=datetime.now(UTC))
    )
    db.commit()


def delete_account(db: Session, user: User, password: str) -> None:
    """Verify password, delete user + cascaded rows in one transaction, then remove files."""
    if not verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password is incorrect",
        )

    user_storage_dir = Path(settings.storage_dir) / str(user.id)

    db.delete(user)
    db.commit()

    try:
        if user_storage_dir.exists():
            shutil.rmtree(user_storage_dir)
    except OSError as exc:
        logger.warning(
            "Failed removing storage directory %s for deleted user %s: %s",
            user_storage_dir,
            user.id,
            exc,
        )
