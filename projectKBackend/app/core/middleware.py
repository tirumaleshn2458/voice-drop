import asyncio
import ipaddress
from collections import deque
import math
import time
import uuid

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        request.state.request_id = request_id

        response = await call_next(request)

        response.headers["X-Request-ID"] = request_id
        return response


class SimpleRateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, settings) -> None:
        super().__init__(app)
        self.enabled = bool(getattr(settings, "rate_limit_enabled", True))
        self.window_seconds = max(5, int(getattr(settings, "rate_limit_window_seconds", 60) or 60))
        self.auth_limit = max(10, int(getattr(settings, "rate_limit_auth_max_requests", 120) or 120))
        self.upload_limit = max(10, int(getattr(settings, "rate_limit_upload_max_requests", 80) or 80))
        self._buckets: dict[str, deque[float]] = {}
        self._lock = asyncio.Lock()
        self._calls_since_purge = 0
        self._trusted_networks = []
        for item in getattr(settings, "trusted_proxy_ips", None) or []:
            try:
                self._trusted_networks.append(ipaddress.ip_network(str(item).strip(), strict=False))
            except ValueError:
                continue

    def _resolve_client_id(self, request: Request) -> str:
        """Identify the caller.

        Forwarded headers are caller-controlled, so they are used only when the direct peer is a
        configured trusted proxy. Walking the chain from the right, the first address that is not
        itself a trusted proxy is the client.
        """
        peer = request.client.host if request.client else ""
        if not peer or not self._is_trusted(peer):
            return peer or "unknown-client"

        chain = [
            item.strip()
            for item in (request.headers.get("x-forwarded-for") or "").split(",")
            if item.strip()
        ]
        for address in reversed(chain):
            if not self._is_trusted(address):
                return address
        real_ip = (request.headers.get("x-real-ip") or "").strip()
        return real_ip or peer

    def _is_trusted(self, address: str) -> bool:
        try:
            ip = ipaddress.ip_address(address)
        except ValueError:
            return False
        return any(ip in network for network in self._trusted_networks)

    def _resolve_policy(self, request: Request) -> tuple[str, int] | None:
        method = (request.method or "").upper()
        path = request.url.path
        if method == "OPTIONS" or not path:
            return None

        auth_paths = (
            "/api/auth/login",
            "/api/auth/register",
            "/api/auth/refresh-token",
            "/api/auth/check-username",
            "/api/auth/register/email/request-code",
            "/api/auth/register/email/verify-code",
            "/api/auth/forgot-password",
            "/api/auth/forgot-password/verify",
            "/api/auth/forgot-password/confirm",
            "/api/settings/account/email/request-code",
            "/api/settings/account/email/verify-code",
        )
        if path in auth_paths or path.startswith("/api/auth/social/"):
            return ("auth", self.auth_limit)

        if path == "/api/aws/upload-url" or path.startswith("/api/uploads/local/"):
            return ("upload", self.upload_limit)

        return None

    async def _consume_slot(self, bucket_key: str, limit: int) -> tuple[bool, int]:
        now = time.monotonic()
        window_start = now - self.window_seconds

        async with self._lock:
            self._calls_since_purge += 1
            if self._calls_since_purge >= 500:
                self._calls_since_purge = 0
                stale = [key for key, items in self._buckets.items() if not items or items[-1] < window_start]
                for key in stale:
                    del self._buckets[key]
            entries = self._buckets.get(bucket_key)
            if entries is None:
                entries = deque()
                self._buckets[bucket_key] = entries

            while entries and entries[0] < window_start:
                entries.popleft()

            if len(entries) >= limit:
                retry_after = max(1, math.ceil(self.window_seconds - (now - entries[0])))
                return (False, retry_after)

            entries.append(now)
            return (True, 0)

    async def dispatch(self, request: Request, call_next):
        if not self.enabled:
            return await call_next(request)

        policy = self._resolve_policy(request)
        if policy is None:
            return await call_next(request)

        policy_name, limit = policy
        client_id = self._resolve_client_id(request)
        bucket_key = f"{policy_name}:{client_id}"
        allowed, retry_after_seconds = await self._consume_slot(bucket_key, limit)

        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "status": "failed",
                    "message": "Too many requests. Please try again shortly.",
                    "reason": "rate-limit-exceeded",
                    "data": {
                        "policy": policy_name,
                        "retry_after_seconds": retry_after_seconds,
                    },
                },
                headers={"Retry-After": str(retry_after_seconds)},
            )

        response = await call_next(request)
        response.headers["X-RateLimit-Window"] = str(self.window_seconds)
        response.headers["X-RateLimit-Policy"] = policy_name
        response.headers["X-RateLimit-Limit"] = str(limit)
        return response
