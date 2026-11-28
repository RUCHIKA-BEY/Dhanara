"""A small in-memory sliding-window rate limiter.

Good enough for one process. On Vercel each function instance keeps its own
counters, so the limit is per instance, not global: it still slows down brute
force, but a determined attacker spread across instances gets more attempts.
A shared store such as Redis (e.g. Upstash) fixes that; see
docs/DEVELOPMENT_ROADMAP.md.
"""

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request, status

from app.core.client_ip import client_ip
from app.core.config import get_settings

_hits: dict[str, deque[float]] = defaultdict(deque)
_lock = Lock()


def reset_rate_limits() -> None:
    with _lock:
        _hits.clear()


def rate_limit(name: str, max_requests: int, window_seconds: int):
    """Build a FastAPI dependency limiting `name` to N requests per window per client IP."""

    def dependency(request: Request) -> None:
        if not get_settings().rate_limit_enabled:
            return
        key = f"{name}:{client_ip(request) or 'unknown'}"
        now = time.monotonic()
        with _lock:
            window = _hits[key]
            while window and now - window[0] > window_seconds:
                window.popleft()
            if len(window) >= max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={"code": "rate_limited", "message": "Too many requests. Please wait."},
                    headers={"Retry-After": str(window_seconds)},
                )
            window.append(now)

    return dependency
