from collections import defaultdict, deque
import time
from threading import Lock
from starlette.responses import JSONResponse

from app.core.config import get_settings

settings = get_settings()


class RuntimeMetrics:
    """Thread-safe in-memory API performance metrics collector."""

    def __init__(self) -> None:
        self._lock = Lock()
        self.total_requests = 0
        self.error_requests = 0
        self.latencies_ms: deque[float] = deque(maxlen=500)

    def record(self, duration_ms: float, status_code: int) -> None:
        with self._lock:
            self.total_requests += 1
            if status_code >= 500:
                self.error_requests += 1
            self.latencies_ms.append(duration_ms)

    def snapshot(self) -> dict:
        with self._lock:
            samples = list(self.latencies_ms)
            avg_ms = round(sum(samples) / len(samples), 2) if samples else 0.0
            p95_ms = round(sorted(samples)[int(0.95 * (len(samples) - 1))], 2) if samples else 0.0
            return {
                "total_requests": self.total_requests,
                "error_requests": self.error_requests,
                "avg_response_time_ms": avg_ms,
                "p95_response_time_ms": p95_ms,
            }


runtime_metrics = RuntimeMetrics()


class GatewayMiddleware:
    """Pure ASGI API Gateway middleware: rate limiting + latency headers + runtime metrics."""

    def __init__(self, app):
        self.app = app
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        client = scope.get("client")
        client_ip = client[0] if client else "unknown"
        now = time.monotonic()
        window = settings.RATE_LIMIT_WINDOW_SECONDS
        limit = settings.RATE_LIMIT_REQUESTS

        with self._lock:
            bucket = self._buckets[client_ip]
            while bucket and now - bucket[0] > window:
                bucket.popleft()
            if len(bucket) >= limit:
                resp = JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. Please retry shortly."},
                )
                await resp(scope, receive, send)
                return
            bucket.append(now)

        start = time.perf_counter()
        status_code = 200

        async def send_wrapper(message):
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message.get("status", 200)
                duration_ms = round((time.perf_counter() - start) * 1000, 2)
                headers = list(message.get("headers", []))
                headers.append((b"x-process-time-ms", str(duration_ms).encode("ascii")))
                headers.append((b"x-content-type-options", b"nosniff"))
                message["headers"] = headers
                runtime_metrics.record(duration_ms, status_code)
            await send(message)

        await self.app(scope, receive, send_wrapper)
