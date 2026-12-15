"""Simple per-user in-memory sliding-window rate limiter for chat endpoints."""

from collections import defaultdict, deque
import threading
import time
from uuid import UUID

from fastapi import Depends, HTTPException, status

from app.api.deps import get_current_user
from app.core.config import settings
from app.models.user import User

# NOTE: This in-memory limiter works per-process only. If deploying multiple
# worker processes or servers behind a load balancer, replace this with a
# shared store such as Redis.
_WINDOW_SECONDS = 60.0
_lock = threading.Lock()
_user_requests: dict[UUID, deque[float]] = defaultdict(deque)


def reset_rate_limiter() -> None:
    """Clear tracked request timestamps (used by tests)."""
    with _lock:
        _user_requests.clear()


def check_chat_rate_limit(current_user: User = Depends(get_current_user)) -> None:
    """Enforce per-user requests-per-minute limit on the chat messages endpoint."""
    limit = settings.chat_rate_limit_per_minute
    if limit <= 0:
        return

    now = time.monotonic()
    cutoff = now - _WINDOW_SECONDS

    with _lock:
        timestamps = _user_requests[current_user.id]
        while timestamps and timestamps[0] <= cutoff:
            timestamps.popleft()

        if len(timestamps) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait before sending another question.",
            )

        timestamps.append(now)
