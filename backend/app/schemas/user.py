"""Pydantic schemas for user resources and account management."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserResponse(BaseModel):
    """Public representation of an authenticated user."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    full_name: str | None
    is_active: bool
    created_at: datetime


class UpdateProfileRequest(BaseModel):
    """Request body for updating the authenticated user's display name."""

    full_name: str

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        """Trim whitespace and require 1..100 characters."""
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Display name must not be empty")
        if len(trimmed) > 100:
            raise ValueError("Display name must be at most 100 characters")
        return trimmed


class ChangePasswordRequest(BaseModel):
    """Request body for changing the authenticated user's password."""

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=72)


class DeleteAccountRequest(BaseModel):
    """Request body for confirming permanent account deletion."""

    password: str = Field(min_length=1, max_length=128)
