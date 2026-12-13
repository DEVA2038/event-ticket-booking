"""Small in-memory sliding-window rate limiter for the auth endpoints.

Limitation: state is per process. With several app instances use a shared store (e.g. Redis)
or put the limit at the reverse proxy.
"""

import threading
import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import Request

from app.config import get_settings
from app.errors import RateLimited


class RateLimiter:
    def __init__(self, max_calls: int, window_seconds: float, clock: Callable[[], float] = time.monotonic):
        self.max_calls = max_calls
        self.window_seconds = window_seconds
        self._clock = clock
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str) -> None:
        with self._lock:
            now = self._clock()
            if len(self._hits) > 10_000:  # drop buckets that have gone quiet
                self._hits = defaultdict(
                    deque, {k: v for k, v in self._hits.items() if v and v[-1] > now - self.window_seconds}
                )
            hits = self._hits[key]
            while hits and hits[0] <= now - self.window_seconds:
                hits.popleft()
            if len(hits) >= self.max_calls:
                raise RateLimited("Too many attempts. Please wait a minute and try again.")
            hits.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


_settings = get_settings()
auth_limiter = RateLimiter(_settings.auth_rate_limit, _settings.auth_rate_window_seconds)


def rate_limit_auth(request: Request) -> None:
    host = request.client.host if request.client else "unknown"
    auth_limiter.check(f"{request.url.path}|{host}")  # one bucket per endpoint and client
