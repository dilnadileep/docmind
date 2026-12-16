"""Simple in-memory sliding-window rate limiters for chat and auth endpoints."""

from collections import defaultdict, deque
import threading
import time
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status

from app.api.deps import get_current_user
from app.core.config import settings
from app.models.user import User

# NOTE: This in-memory limiter works per-process only. If deploying multiple
# worker processes or servers behind a load balancer, replace this with a
# shared store such as Redis.
_WINDOW_SECONDS = 60.0
_lock = threading.Lock()
_user_requests: dict[UUID, deque[float]] = defaultdict(deque)
_register_requests: dict[str, deque[float]] = defaultdict(deque)
_login_failures: dict[str, deque[float]] = defaultdict(deque)


def reset_rate_limiter() -> None:
    """Clear all tracked request timestamps (used by tests)."""
    with _lock:
        _user_requests.clear()
        _register_requests.clear()
        _login_failures.clear()


def _prune_old(timestamps: deque[float], now: float) -> None:
    cutoff = now - _WINDOW_SECONDS
    while timestamps and timestamps[0] <= cutoff:
        timestamps.popleft()


def get_client_ip(request: Request) -> str:
    """Extract client IP; honor X-Forwarded-For only when TRUST_PROXY_HEADERS is true."""
    # Only trust X-Forwarded-For when deployed behind a trusted reverse proxy;
    # otherwise clients could spoof the header to bypass rate limits.
    if settings.trust_proxy_headers:
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            first_ip = forwarded_for.split(",")[0].strip()
            if first_ip:
                return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def check_chat_rate_limit(current_user: User = Depends(get_current_user)) -> None:
    """Enforce per-user requests-per-minute limit on the chat messages endpoint."""
    limit = settings.chat_rate_limit_per_minute
    if limit <= 0:
        return

    now = time.monotonic()
    with _lock:
        timestamps = _user_requests[current_user.id]
        _prune_old(timestamps, now)
        if len(timestamps) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait before sending another question.",
            )
        timestamps.append(now)


def check_register_rate_limit(request: Request) -> None:
    """Enforce per-IP requests-per-minute limit on POST /auth/register."""
    limit = settings.auth_rate_limit_per_minute
    if limit <= 0:
        return

    client_ip = get_client_ip(request)
    now = time.monotonic()
    with _lock:
        timestamps = _register_requests[client_ip]
        _prune_old(timestamps, now)
        if len(timestamps) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many registration attempts. Please wait a minute and try again.",
            )
        timestamps.append(now)


def _login_key(client_ip: str, email: str) -> str:
    return f"{client_ip}:{email.strip().lower()}"


def check_login_rate_limit(client_ip: str, email: str) -> None:
    """Reject login if failed attempts for (client_ip, email) exceed the limit."""
    limit = settings.auth_rate_limit_per_minute
    if limit <= 0:
        return

    key = _login_key(client_ip, email)
    now = time.monotonic()
    with _lock:
        timestamps = _login_failures[key]
        _prune_old(timestamps, now)
        if len(timestamps) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts. Please wait a minute and try again.",
            )


def record_login_failure(client_ip: str, email: str) -> None:
    """Record a failed login attempt for (client_ip, email)."""
    limit = settings.auth_rate_limit_per_minute
    if limit <= 0:
        return

    key = _login_key(client_ip, email)
    now = time.monotonic()
    with _lock:
        timestamps = _login_failures[key]
        _prune_old(timestamps, now)
        timestamps.append(now)
