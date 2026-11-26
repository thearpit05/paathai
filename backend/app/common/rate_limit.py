import time
from collections import defaultdict, deque
from functools import wraps
from threading import Lock
from flask import g, request
from app.common.responses import api_error


class InMemoryRateLimiter:
    """Sliding-window rate limiter keyed by user_id or remote IP."""

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def allow(self, key: str, max_requests: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                retry_after = max(1, int(window_seconds - (now - bucket[0])))
                return False, retry_after
            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = InMemoryRateLimiter()


def rate_limit(scope: str, max_requests: int, window_seconds: int):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            identity = getattr(g, "user_id", None) or request.remote_addr or "unknown"
            key = f"{scope}:{identity}"
            allowed, retry_after = rate_limiter.allow(key, max_requests, window_seconds)
            if not allowed:
                return api_error(
                    f"Rate limit exceeded for {scope}. Try again in {retry_after}s.",
                    status_code=429,
                    code="rate_limit_exceeded",
                    details={"retry_after_seconds": retry_after},
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator
