"""Pydantic request and response schemas."""

from app.schemas.auth import (
    LoginRequest,
    LogoutRequest,
    MessageResponse,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
)
from app.schemas.document import (
    DocumentListResponse,
    DocumentPageResponse,
    DocumentResponse,
)
from app.schemas.user import UserResponse

__all__ = [
    "DocumentListResponse",
    "DocumentPageResponse",
    "DocumentResponse",
    "LoginRequest",
    "LogoutRequest",
    "MessageResponse",
    "RefreshRequest",
    "RegisterRequest",
    "TokenResponse",
    "UserResponse",
]
