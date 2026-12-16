"""Pydantic schemas for authentication endpoints."""

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    """Request body for registering a new user account."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str | None = Field(default=None, max_length=255)
    invite_code: str | None = Field(default=None, max_length=128)


class LoginRequest(BaseModel):
    """Request body for authenticating with email and password."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    """Request body for rotating a refresh token and issuing a new access token."""

    refresh_token: str = Field(min_length=1)


class LogoutRequest(BaseModel):
    """Request body for revoking a refresh token on logout."""

    refresh_token: str = Field(min_length=1)


class TokenResponse(BaseModel):
    """Access and refresh token pair returned upon authentication or refresh."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class MessageResponse(BaseModel):
    """Generic status message response."""

    message: str


class RegistrationInfoResponse(BaseModel):
    """Public registration configuration flags."""

    invite_required: bool
