import asyncio
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from motor.motor_asyncio import AsyncIOMotorCollection


class BaseUserRepository:
    async def get_by_username(self, username: str) -> dict[str, Any] | None:
        raise NotImplementedError

    async def get_by_email(self, email: str) -> dict[str, Any] | None:
        raise NotImplementedError

    async def get_by_identity(self, identity: str) -> dict[str, Any] | None:
        raise NotImplementedError

    async def get_by_provider_subject(self, provider: str, provider_user_id: str) -> dict[str, Any] | None:
        raise NotImplementedError

    async def create_user(self, user: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError

    async def update_user(self, username: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        raise NotImplementedError

    async def set_password(self, username: str, password_hash: str) -> bool:
        raise NotImplementedError

    async def delete_user(self, username: str) -> bool:
        raise NotImplementedError


class MongoUserRepository(BaseUserRepository):
    def __init__(self, collection: AsyncIOMotorCollection) -> None:
        self.collection = collection

    async def ensure_indexes(self) -> None:
        await self.collection.create_index("username", unique=True)
        await self.collection.create_index("email", unique=True)
        await self.collection.create_index(
            [("auth_provider", 1), ("auth_provider_user_id", 1)],
            unique=False,
            sparse=True,
        )

    async def get_by_username(self, username: str) -> dict[str, Any] | None:
        return await self.collection.find_one({"username": username.lower()})

    async def get_by_email(self, email: str) -> dict[str, Any] | None:
        return await self.collection.find_one({"email": email.lower()})

    async def get_by_identity(self, identity: str) -> dict[str, Any] | None:
        lookup = (identity or "").strip().lower()
        if not lookup:
            return None
        return await self.collection.find_one({"$or": [{"username": lookup}, {"email": lookup}]})

    async def get_by_provider_subject(self, provider: str, provider_user_id: str) -> dict[str, Any] | None:
        provider_key = (provider or "").strip().lower()
        subject_key = (provider_user_id or "").strip()
        if not provider_key or not subject_key:
            return None
        return await self.collection.find_one(
            {
                "auth_provider": provider_key,
                "auth_provider_user_id": subject_key,
            }
        )

    async def create_user(self, user: dict[str, Any]) -> dict[str, Any]:
        payload = dict(user)
        payload.setdefault("user_id", str(uuid4()))
        payload.setdefault("created_at", datetime.now(timezone.utc).isoformat())
        payload.setdefault("updated_at", datetime.now(timezone.utc).isoformat())
        await self.collection.insert_one(payload)
        return payload

    async def update_user(self, username: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        safe_updates = {**updates, "updated_at": datetime.now(timezone.utc).isoformat()}
        await self.collection.update_one({"username": username.lower()}, {"$set": safe_updates})
        return await self.get_by_username(username)

    async def set_password(self, username: str, password_hash: str) -> bool:
        result = await self.collection.update_one(
            {"username": username.lower()},
            {"$set": {"password_hash": password_hash, "updated_at": datetime.now(timezone.utc).isoformat()}},
        )
        return result.modified_count > 0

    async def delete_user(self, username: str) -> bool:
        result = await self.collection.delete_one({"username": username.lower()})
        return result.deleted_count > 0


class InMemoryUserRepository(BaseUserRepository):
    def __init__(self) -> None:
        self._users: dict[str, dict[str, Any]] = {}
        self._lock = asyncio.Lock()

    async def get_by_username(self, username: str) -> dict[str, Any] | None:
        if not username:
            return None
        async with self._lock:
            user = self._users.get(username.lower())
            return dict(user) if user else None

    async def get_by_email(self, email: str) -> dict[str, Any] | None:
        lookup = (email or "").lower()
        async with self._lock:
            for user in self._users.values():
                if user.get("email") == lookup:
                    return dict(user)
        return None

    async def get_by_identity(self, identity: str) -> dict[str, Any] | None:
        lookup = (identity or "").strip().lower()
        if not lookup:
            return None
        by_username = await self.get_by_username(lookup)
        if by_username:
            return by_username
        return await self.get_by_email(lookup)

    async def get_by_provider_subject(self, provider: str, provider_user_id: str) -> dict[str, Any] | None:
        provider_key = (provider or "").strip().lower()
        subject_key = (provider_user_id or "").strip()
        if not provider_key or not subject_key:
            return None

        async with self._lock:
            for user in self._users.values():
                if user.get("auth_provider") == provider_key and user.get("auth_provider_user_id") == subject_key:
                    return dict(user)
        return None

    async def create_user(self, user: dict[str, Any]) -> dict[str, Any]:
        payload = dict(user)
        now = datetime.now(timezone.utc).isoformat()
        payload.setdefault("user_id", str(uuid4()))
        payload.setdefault("created_at", now)
        payload.setdefault("updated_at", now)
        username = payload["username"].lower()
        async with self._lock:
            self._users[username] = payload
        return dict(payload)

    async def update_user(self, username: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        lookup = (username or "").lower()
        async with self._lock:
            user = self._users.get(lookup)
            if not user:
                return None
            user.update(updates)
            user["updated_at"] = datetime.now(timezone.utc).isoformat()
            return dict(user)

    async def set_password(self, username: str, password_hash: str) -> bool:
        updated = await self.update_user(username, {"password_hash": password_hash})
        return updated is not None

    async def delete_user(self, username: str) -> bool:
        lookup = (username or "").lower()
        async with self._lock:
            existed = lookup in self._users
            if existed:
                self._users.pop(lookup, None)
            return existed
