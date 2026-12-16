"""Authentication API endpoints (register, login, refresh, logout)."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import (
    check_login_rate_limit,
    check_register_rate_limit,
    get_client_ip,
    record_login_failure,
)
from app.db.session import get_db
from app.schemas.auth import (
    LoginRequest,
    LogoutRequest,
    MessageResponse,
    RefreshRequest,
    RegisterRequest,
    RegistrationInfoResponse,
    TokenResponse,
)
from app.schemas.user import UserResponse
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get(
    "/registration-info",
    response_model=RegistrationInfoResponse,
    status_code=status.HTTP_200_OK,
)
def registration_info() -> RegistrationInfoResponse:
    """Return whether an invite code is required to register."""
    return RegistrationInfoResponse(
        invite_required=bool(settings.registration_invite_code.strip())
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(check_register_rate_limit)],
)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> UserResponse:
    """Register a new user account."""
    user = auth_service.register_user(db, payload)
    return UserResponse.model_validate(user)


@router.post("/login", response_model=TokenResponse, status_code=status.HTTP_200_OK)
def login(
    request: Request,
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Authenticate with email and password and return access and refresh tokens."""
    client_ip = get_client_ip(request)
    check_login_rate_limit(client_ip, payload.email)
    try:
        user = auth_service.authenticate_user(db, payload.email, payload.password)
    except HTTPException as exc:
        if exc.status_code == status.HTTP_401_UNAUTHORIZED:
            record_login_failure(client_ip, payload.email)
        raise
    return auth_service.create_token_pair(db, user)


@router.post("/refresh", response_model=TokenResponse, status_code=status.HTTP_200_OK)
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Rotate a valid refresh token and issue a new token pair."""
    return auth_service.refresh_access_token(db, payload.refresh_token)


@router.post("/logout", response_model=MessageResponse, status_code=status.HTTP_200_OK)
def logout(payload: LogoutRequest, db: Session = Depends(get_db)) -> MessageResponse:
    """Revoke the provided refresh token."""
    auth_service.revoke_refresh_token(db, payload.refresh_token)
    return MessageResponse(message="Logged out successfully")
