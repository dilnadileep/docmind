"""Pydantic request and response schemas."""

from app.schemas.auth import (
    LoginRequest,
    LogoutRequest,
    MessageResponse as AuthMessageResponse,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
)
from app.schemas.conversation import (
    ConversationCreateRequest,
    ConversationResponse,
    MessageCreateRequest,
    MessageResponse,
    MessageSource,
)
from app.schemas.dashboard import (
    DashboardSummaryResponse,
    RecentConversationSummary,
    RecentDocumentSummary,
)
from app.schemas.document import (
    DocumentListResponse,
    DocumentPageResponse,
    DocumentResponse,
)
from app.schemas.user import (
    ChangePasswordRequest,
    DeleteAccountRequest,
    UpdateProfileRequest,
    UserResponse,
)

__all__ = [
    "AuthMessageResponse",
    "ChangePasswordRequest",
    "ConversationCreateRequest",
    "ConversationResponse",
    "DashboardSummaryResponse",
    "DeleteAccountRequest",
    "DocumentListResponse",
    "DocumentPageResponse",
    "DocumentResponse",
    "LoginRequest",
    "LogoutRequest",
    "MessageCreateRequest",
    "MessageResponse",
    "MessageSource",
    "RecentConversationSummary",
    "RecentDocumentSummary",
    "RefreshRequest",
    "RegisterRequest",
    "TokenResponse",
    "UpdateProfileRequest",
    "UserResponse",
]
