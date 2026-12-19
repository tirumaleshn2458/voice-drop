import json
import time
from typing import Any

import redis.asyncio as redis


class SessionStore:
    def __init__(self, redis_url: str | None, logger) -> None:
        self.redis_url = redis_url
        self.logger = logger
        self.redis_client: redis.Redis | None = None
        self.memory_sessions: dict[str, tuple[dict[str, Any], float | None]] = {}
        self.memory_blacklist: dict[str, float] = {}
        self.memory_user_sessions: dict[str, set[str]] = {}
        self.is_redis_ready = False

    async def connect(self) -> None:
        if not self.redis_url:
            self.logger.info("session_store.mode=memory")
            self.is_redis_ready = False
            return
        try:
            self.redis_client = redis.from_url(self.redis_url, encoding="utf-8", decode_responses=True)
            await self.redis_client.ping()
            self.is_redis_ready = True
            self.logger.info("session_store.mode=redis")
        except Exception as exc:
            self.logger.warning(f"session_store.redis_unavailable: {exc}")
            self.redis_client = None
            self.is_redis_ready = False

    async def close(self) -> None:
        if self.redis_client is not None:
            try:
                await self.redis_client.close()
            except Exception:
                pass
        self.redis_client = None

    async def set_json(self, key: str, value: dict[str, Any], ttl_seconds: int | None = None) -> None:
        if self.is_redis_ready and self.redis_client is not None:
            await self.redis_client.set(key, json.dumps(value), ex=ttl_seconds)
            return

        expires_at = time.time() + ttl_seconds if ttl_seconds else None
        self.memory_sessions[key] = (value, expires_at)

    async def get_json(self, key: str) -> dict[str, Any] | None:
        if self.is_redis_ready and self.redis_client is not None:
            raw = await self.redis_client.get(key)
            if not raw:
                return None
            return json.loads(raw)

        payload = self.memory_sessions.get(key)
        if not payload:
            return None

        data, expires_at = payload
        if expires_at and expires_at < time.time():
            self.memory_sessions.pop(key, None)
            return None
        return data

    async def delete_key(self, key: str) -> None:
        if self.is_redis_ready and self.redis_client is not None:
            await self.redis_client.delete(key)
            return
        self.memory_sessions.pop(key, None)

    async def blacklist_token(self, jti: str, ttl_seconds: int) -> None:
        key = f"blacklist:{jti}"
        if self.is_redis_ready and self.redis_client is not None:
            await self.redis_client.set(key, "revoked", ex=ttl_seconds)
            return
        self.memory_blacklist[key] = time.time() + ttl_seconds

    async def is_blacklisted(self, jti: str | None) -> bool:
        if not jti:
            return True
        key = f"blacklist:{jti}"
        if self.is_redis_ready and self.redis_client is not None:
            return await self.redis_client.exists(key) == 1

        expiry = self.memory_blacklist.get(key)
        if expiry is None:
            return False
        if expiry < time.time():
            self.memory_blacklist.pop(key, None)
            return False
        return True

    async def add_user_session(self, username: str, session_id: str, ttl_seconds: int | None = None) -> None:
        username_key = (username or "").strip().lower()
        if not username_key or not session_id:
            return

        key = f"user-sessions:{username_key}"
        if self.is_redis_ready and self.redis_client is not None:
            await self.redis_client.sadd(key, session_id)
            if ttl_seconds:
                await self.redis_client.expire(key, ttl_seconds)
            return

        bucket = self.memory_user_sessions.setdefault(username_key, set())
        bucket.add(session_id)

    async def remove_user_session(self, username: str, session_id: str) -> None:
        username_key = (username or "").strip().lower()
        if not username_key or not session_id:
            return

        key = f"user-sessions:{username_key}"
        if self.is_redis_ready and self.redis_client is not None:
            await self.redis_client.srem(key, session_id)
            return

        bucket = self.memory_user_sessions.get(username_key)
        if bucket is None:
            return
        bucket.discard(session_id)
        if len(bucket) == 0:
            self.memory_user_sessions.pop(username_key, None)

    async def get_user_sessions(self, username: str) -> list[str]:
        username_key = (username or "").strip().lower()
        if not username_key:
            return []

        key = f"user-sessions:{username_key}"
        if self.is_redis_ready and self.redis_client is not None:
            values = await self.redis_client.smembers(key)
            return sorted([value for value in values if value])

        bucket = self.memory_user_sessions.get(username_key) or set()
        return sorted(list(bucket))

    async def clear_user_sessions(self, username: str) -> None:
        username_key = (username or "").strip().lower()
        if not username_key:
            return

        key = f"user-sessions:{username_key}"
        if self.is_redis_ready and self.redis_client is not None:
            await self.redis_client.delete(key)
            return

        self.memory_user_sessions.pop(username_key, None)
