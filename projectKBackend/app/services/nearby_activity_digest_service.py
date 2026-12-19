from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


class NearbyActivityDigestService:
    def __init__(self, *, settings, logger, notification_service) -> None:
        self.settings = settings
        self.logger = logger
        self.notification_service = notification_service

    def _normalize_username(self, value: str | None) -> str:
        return str(value or "").strip().lower()

    def _extract_drop_owner(self, drop: dict[str, Any]) -> str:
        if not isinstance(drop, dict):
            return ""

        owner = drop.get("username")
        if not owner and isinstance(drop.get("user"), dict):
            owner = drop.get("user", {}).get("username")
        return self._normalize_username(str(owner or ""))

    def _digest_key(self, *, username: str, latitude: float, longitude: float, now_utc: datetime) -> str:
        window_seconds = int(getattr(self.settings, "notification_nearby_digest_window_seconds", 1800) or 1800)
        safe_window = max(60, window_seconds)
        bucket = int(now_utc.timestamp()) // safe_window
        lat_bucket = round(float(latitude), 2)
        lng_bucket = round(float(longitude), 2)
        return f"nearby_activity_digest:{username}:{lat_bucket}:{lng_bucket}:{bucket}"

    async def notify_from_nearby_fetch(
        self,
        *,
        username: str | None,
        latitude: float,
        longitude: float,
        drops: list[dict[str, Any]] | None,
    ) -> dict[str, Any] | None:
        user_key = self._normalize_username(username)
        if not user_key:
            return None

        values = drops if isinstance(drops, list) else []
        if not values:
            return None

        nearby_count = 0
        for row in values:
            owner = self._extract_drop_owner(row)
            if owner and owner == user_key:
                continue
            nearby_count += 1

        if nearby_count <= 0:
            return None

        now_utc = datetime.now(timezone.utc)
        digest_key = self._digest_key(
            username=user_key,
            latitude=latitude,
            longitude=longitude,
            now_utc=now_utc,
        )

        already_sent = await self.notification_service.was_digest_sent(digest_key)
        if already_sent:
            return None

        result = await self.notification_service.emit_nearby_activity_digest(
            recipient_user_id=user_key,
            digest_key=digest_key,
            drop_count=nearby_count,
            metadata={
                "latitude": latitude,
                "longitude": longitude,
                "generated_at": now_utc.isoformat(),
            },
        )
        if result:
            await self.notification_service.mark_digest_sent(digest_key)

        return result
