from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from app.schemas.notifications import ALLOWED_NOTIFICATION_TYPES

try:
    from bson import ObjectId
except Exception:  # pragma: no cover
    ObjectId = None


class NotificationService:
    LISTEN_MILESTONES = (100, 500, 1000, 5000, 10000)

    DEFAULT_PREFERENCES = {
        "push_new_follower": True,
        "push_report_status": True,
        "push_content_status": True,
        "push_nearby_activity_digest": True,
        "inapp_new_follower": True,
        "inapp_drop_reaction": True,
        "inapp_drop_saved": True,
        "inapp_report_status": True,
        "inapp_content_status": True,
        "inapp_listen_milestone": True,
        "inapp_nearby_activity_digest": True,
    }

    TYPE_TO_CHANNEL_KEYS = {
        "new_follower": ("push_new_follower", "inapp_new_follower"),
        "drop_reaction": (None, "inapp_drop_reaction"),
        "drop_saved": (None, "inapp_drop_saved"),
        "report_status": ("push_report_status", "inapp_report_status"),
        "content_status": ("push_content_status", "inapp_content_status"),
        "listen_milestone": (None, "inapp_listen_milestone"),
        "nearby_activity_digest": ("push_nearby_activity_digest", "inapp_nearby_activity_digest"),
    }

    def __init__(
        self,
        *,
        user_repository,
        notification_collection=None,
        device_collection=None,
        preference_collection=None,
        milestone_collection=None,
        digest_state_collection=None,
        push_service=None,
        logger=None,
        settings=None,
    ) -> None:
        self.user_repository = user_repository
        self.notification_collection = notification_collection
        self.device_collection = device_collection
        self.preference_collection = preference_collection
        self.milestone_collection = milestone_collection
        self.digest_state_collection = digest_state_collection
        self.push_service = push_service
        self.logger = logger
        self.settings = settings

        self._memory_notifications: list[dict[str, Any]] = []
        self._memory_devices: list[dict[str, Any]] = []
        self._memory_preferences: dict[str, dict[str, bool]] = {}
        self._memory_milestones: set[tuple[str, str, int]] = set()
        self._memory_digest_state: set[str] = set()

    async def ensure_indexes(self) -> None:
        if self.notification_collection is not None:
            await self.notification_collection.create_index([("recipient_user_id", 1), ("created_at", -1)])
            await self.notification_collection.create_index([("recipient_user_id", 1), ("read_at", 1)])
            await self.notification_collection.create_index([("recipient_user_id", 1), ("grouped_key", 1), ("type", 1)])

        if self.device_collection is not None:
            await self.device_collection.create_index([("user_id", 1), ("onesignal_subscription_id", 1)], unique=True)
            await self.device_collection.create_index([("user_id", 1), ("is_active", 1), ("updated_at", -1)])

        if self.preference_collection is not None:
            await self.preference_collection.create_index("user_id", unique=True)

        if self.milestone_collection is not None:
            await self.milestone_collection.create_index(
                [("recipient_user_id", 1), ("target_id", 1), ("milestone", 1)],
                unique=True,
            )

        if self.digest_state_collection is not None:
            await self.digest_state_collection.create_index("digest_key", unique=True)
            await self.digest_state_collection.create_index("updated_at")

    def _now_iso(self) -> str:
        return datetime.now(timezone.utc).isoformat()

    def _normalize_username(self, value: str | None) -> str:
        return str(value or "").strip().lower()

    def _normalize_doc(self, row: dict[str, Any]) -> dict[str, Any]:
        normalized = dict(row or {})
        row_id = normalized.get("_id") or normalized.get("id")
        normalized["id"] = str(row_id or "")
        normalized.pop("_id", None)
        return normalized

    async def get_preferences(self, user_id: str) -> dict[str, bool]:
        user_key = self._normalize_username(user_id)
        if not user_key:
            return dict(self.DEFAULT_PREFERENCES)

        if self.preference_collection is not None:
            row = await self.preference_collection.find_one({"user_id": user_key})
            payload = row.get("preferences") if isinstance(row, dict) else None
        else:
            payload = self._memory_preferences.get(user_key)

        merged = dict(self.DEFAULT_PREFERENCES)
        if isinstance(payload, dict):
            for key, value in payload.items():
                if key in merged:
                    merged[key] = bool(value)
        return merged

    async def update_preferences(self, user_id: str, patch: dict[str, Any]) -> dict[str, bool]:
        user_key = self._normalize_username(user_id)
        current = await self.get_preferences(user_key)

        next_payload = dict(current)
        for key, value in (patch or {}).items():
            if key in next_payload and value is not None:
                next_payload[key] = bool(value)

        now_iso = self._now_iso()
        if self.preference_collection is not None:
            await self.preference_collection.update_one(
                {"user_id": user_key},
                {
                    "$set": {
                        "preferences": next_payload,
                        "updated_at": now_iso,
                    },
                    "$setOnInsert": {"created_at": now_iso},
                },
                upsert=True,
            )
        else:
            self._memory_preferences[user_key] = dict(next_payload)

        return next_payload

    async def update_preferences_from_legacy(self, user_id: str, notifications_patch: dict[str, Any]) -> dict[str, bool]:
        legacy = notifications_patch or {}
        mapped: dict[str, bool] = {}

        if "followers" in legacy:
            enabled = bool(legacy.get("followers"))
            mapped["push_new_follower"] = enabled
            mapped["inapp_new_follower"] = enabled

        if "nearby_activity" in legacy:
            enabled = bool(legacy.get("nearby_activity"))
            mapped["push_nearby_activity_digest"] = enabled
            mapped["inapp_nearby_activity_digest"] = enabled

        if "safety_alerts" in legacy:
            enabled = bool(legacy.get("safety_alerts"))
            mapped["push_report_status"] = enabled
            mapped["inapp_report_status"] = enabled
            mapped["push_content_status"] = enabled
            mapped["inapp_content_status"] = enabled

        if "likes" in legacy:
            enabled = bool(legacy.get("likes"))
            mapped["inapp_drop_reaction"] = enabled
            mapped["inapp_drop_saved"] = enabled
            mapped["inapp_listen_milestone"] = enabled

        if not mapped:
            return await self.get_preferences(user_id)

        return await self.update_preferences(user_id, mapped)

    def _resolve_channel(self, notification_type: str, preferences: dict[str, bool]) -> str | None:
        push_key, inapp_key = self.TYPE_TO_CHANNEL_KEYS.get(notification_type, (None, None))

        push_enabled = bool(push_key and preferences.get(push_key))
        inapp_enabled = bool(inapp_key and preferences.get(inapp_key))

        if push_enabled and inapp_enabled:
            return "both"
        if push_enabled:
            return "push"
        if inapp_enabled:
            return "in_app"
        return None

    async def register_device_token(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        user_key = self._normalize_username(user_id)
        now_iso = self._now_iso()

        subscription_id = str(payload.get("onesignal_subscription_id") or payload.get("player_id") or "").strip()
        external_user_id = str(payload.get("external_user_id") or user_key).strip().lower()
        platform = str(payload.get("platform") or "unknown").strip().lower()
        push_token = str(payload.get("push_token") or "").strip() or None
        is_active = bool(payload.get("is_active", True))

        if self.device_collection is not None:
            if not subscription_id and not is_active:
                await self.device_collection.update_many(
                    {"user_id": user_key},
                    {"$set": {"is_active": False, "updated_at": now_iso}},
                )
                return {"updated": True, "is_active": False}

            if not subscription_id:
                return {"updated": False, "reason": "missing-subscription-id"}

            await self.device_collection.update_one(
                {"user_id": user_key, "onesignal_subscription_id": subscription_id},
                {
                    "$set": {
                        "external_user_id": external_user_id,
                        "platform": platform,
                        "push_token": push_token,
                        "is_active": is_active,
                        "updated_at": now_iso,
                    },
                    "$setOnInsert": {
                        "created_at": now_iso,
                        "player_id": payload.get("player_id") or None,
                    },
                },
                upsert=True,
            )
            return {
                "updated": True,
                "onesignal_subscription_id": subscription_id,
                "external_user_id": external_user_id,
                "is_active": is_active,
            }

        if not subscription_id and not is_active:
            for row in self._memory_devices:
                if row.get("user_id") == user_key:
                    row["is_active"] = False
                    row["updated_at"] = now_iso
            return {"updated": True, "is_active": False}

        if not subscription_id:
            return {"updated": False, "reason": "missing-subscription-id"}

        existing = None
        for row in self._memory_devices:
            if row.get("user_id") == user_key and row.get("onesignal_subscription_id") == subscription_id:
                existing = row
                break

        if existing is None:
            existing = {
                "user_id": user_key,
                "onesignal_subscription_id": subscription_id,
                "player_id": payload.get("player_id") or None,
                "created_at": now_iso,
            }
            self._memory_devices.append(existing)

        existing.update(
            {
                "external_user_id": external_user_id,
                "platform": platform,
                "push_token": push_token,
                "is_active": is_active,
                "updated_at": now_iso,
            }
        )
        return {
            "updated": True,
            "onesignal_subscription_id": subscription_id,
            "external_user_id": external_user_id,
            "is_active": is_active,
        }

    async def get_active_subscription_ids(self, user_id: str) -> list[str]:
        user_key = self._normalize_username(user_id)
        if self.device_collection is not None:
            rows = await self.device_collection.find(
                {"user_id": user_key, "is_active": True},
                projection={"onesignal_subscription_id": 1},
            ).to_list(length=200)
            return [
                str(row.get("onesignal_subscription_id") or "").strip()
                for row in rows
                if str(row.get("onesignal_subscription_id") or "").strip()
            ]

        return [
            str(row.get("onesignal_subscription_id") or "").strip()
            for row in self._memory_devices
            if row.get("user_id") == user_key and bool(row.get("is_active"))
        ]

    async def list_notifications(self, user_id: str, *, cursor: str | None, limit: int) -> dict[str, Any]:
        user_key = self._normalize_username(user_id)
        offset = 0
        try:
            offset = max(0, int(str(cursor or "0")))
        except ValueError:
            offset = 0

        if self.notification_collection is not None:
            rows = (
                await self.notification_collection.find({"recipient_user_id": user_key})
                .sort([("created_at", -1)])
                .skip(offset)
                .limit(limit)
                .to_list(length=limit)
            )
            items = [self._normalize_doc(row) for row in rows]
            next_cursor = str(offset + len(items)) if len(items) == limit else None
            return {"items": items, "next_cursor": next_cursor}

        values = [
            self._normalize_doc(row)
            for row in self._memory_notifications
            if row.get("recipient_user_id") == user_key
        ]
        values.sort(key=lambda row: str(row.get("created_at") or ""), reverse=True)
        items = values[offset : offset + limit]
        next_cursor = str(offset + len(items)) if len(items) == limit else None
        return {"items": items, "next_cursor": next_cursor}

    async def unread_count(self, user_id: str) -> int:
        user_key = self._normalize_username(user_id)
        if self.notification_collection is not None:
            return int(
                await self.notification_collection.count_documents(
                    {"recipient_user_id": user_key, "read_at": None}
                )
            )

        return len(
            [1 for row in self._memory_notifications if row.get("recipient_user_id") == user_key and row.get("read_at") is None]
        )

    def _match_object_id_or_string(self, value: str) -> dict[str, Any]:
        candidates: list[Any] = [value]
        if ObjectId is not None:
            try:
                if ObjectId.is_valid(value):
                    candidates.append(ObjectId(value))
            except Exception:
                pass
        return {"$in": candidates}

    async def mark_read(self, user_id: str, *, notification_ids: list[str], mark_all: bool) -> dict[str, Any]:
        user_key = self._normalize_username(user_id)
        now_iso = self._now_iso()

        if self.notification_collection is not None:
            query: dict[str, Any] = {"recipient_user_id": user_key, "read_at": None}
            if not mark_all:
                if not notification_ids:
                    return {"updated": 0}
                id_or_clauses = []
                for item in notification_ids:
                    id_or_clauses.append({"_id": self._match_object_id_or_string(item)})
                query["$or"] = id_or_clauses

            result = await self.notification_collection.update_many(
                query,
                {"$set": {"read_at": now_iso, "updated_at": now_iso}},
            )
            return {"updated": int(result.modified_count)}

        updated = 0
        ids = set(notification_ids)
        for row in self._memory_notifications:
            if row.get("recipient_user_id") != user_key:
                continue
            if row.get("read_at") is not None:
                continue
            if not mark_all and str(row.get("id") or "") not in ids:
                continue
            row["read_at"] = now_iso
            row["updated_at"] = now_iso
            updated += 1

        return {"updated": updated}

    async def _get_existing_grouped_notification(
        self,
        *,
        recipient_user_id: str,
        notification_type: str,
        grouped_key: str,
        window_seconds: int | None,
    ) -> dict[str, Any] | None:
        if not grouped_key:
            return None

        cutoff = None
        if isinstance(window_seconds, int) and window_seconds > 0:
            cutoff = (datetime.now(timezone.utc) - timedelta(seconds=window_seconds)).isoformat()

        if self.notification_collection is not None:
            query: dict[str, Any] = {
                "recipient_user_id": recipient_user_id,
                "type": notification_type,
                "grouped_key": grouped_key,
                "read_at": None,
            }
            if cutoff:
                query["created_at"] = {"$gte": cutoff}

            row = await self.notification_collection.find_one(query, sort=[("created_at", -1)])
            return row

        values = [
            row
            for row in self._memory_notifications
            if row.get("recipient_user_id") == recipient_user_id
            and row.get("type") == notification_type
            and row.get("grouped_key") == grouped_key
            and row.get("read_at") is None
        ]
        if cutoff:
            values = [row for row in values if str(row.get("created_at") or "") >= cutoff]

        values.sort(key=lambda row: str(row.get("created_at") or ""), reverse=True)
        return values[0] if values else None

    def _build_title_and_body(
        self,
        *,
        notification_type: str,
        actor_user_id: str | None,
        metadata: dict[str, Any],
        group_count: int,
    ) -> tuple[str, str]:
        actor = self._normalize_username(actor_user_id) or "Someone"
        drop_label = str(metadata.get("drop_title") or "your drop").strip() or "your drop"

        if notification_type == "new_follower":
            if group_count > 1:
                return ("New followers", f"{group_count} people started following you.")
            return ("New follower", f"{actor} started following you.")

        if notification_type == "drop_reaction":
            if group_count > 1:
                return ("New reactions", f"{group_count} reactions on {drop_label}.")
            return ("New reaction", f"{actor} reacted to {drop_label}.")

        if notification_type == "drop_saved":
            if group_count > 1:
                return ("Drop saved", f"{group_count} people saved {drop_label}.")
            return ("Drop saved", f"{actor} saved {drop_label}.")

        if notification_type == "report_status":
            status = str(metadata.get("status") or "updated").replace("_", " ")
            return ("Report update", f"Your report status is now {status}.")

        if notification_type == "content_status":
            status = str(metadata.get("status") or "updated").replace("_", " ")
            return ("Content update", f"Your content status is now {status}.")

        if notification_type == "listen_milestone":
            milestone = int(metadata.get("milestone") or 0)
            return ("Listen milestone", f"Your drop reached {milestone} listens.")

        if notification_type == "nearby_activity_digest":
            count = int(metadata.get("drop_count") or 0)
            if count <= 0:
                return ("Nearby activity", "There is new nearby activity in your area.")
            return ("Nearby activity", f"{count} new drops were active near you.")

        return ("Notification", "You have a new notification.")

    async def _upsert_notification(
        self,
        *,
        recipient_user_id: str,
        actor_user_id: str | None,
        notification_type: str,
        target_type: str,
        target_id: str | None,
        metadata: dict[str, Any],
        channel: str,
        grouped_key: str | None,
        group_window_seconds: int | None,
    ) -> tuple[dict[str, Any], bool]:
        now_iso = self._now_iso()
        group_key = str(grouped_key or "").strip() or None

        existing = await self._get_existing_grouped_notification(
            recipient_user_id=recipient_user_id,
            notification_type=notification_type,
            grouped_key=group_key or "",
            window_seconds=group_window_seconds,
        ) if group_key else None

        current_group_count = int((existing or {}).get("group_count") or 1)
        next_group_count = current_group_count + 1 if existing else 1

        title, body = self._build_title_and_body(
            notification_type=notification_type,
            actor_user_id=actor_user_id,
            metadata=metadata,
            group_count=next_group_count,
        )

        merged_metadata = dict((existing or {}).get("metadata") or {})
        merged_metadata.update(metadata or {})
        merged_metadata["group_count"] = next_group_count

        if existing:
            if self.notification_collection is not None:
                await self.notification_collection.update_one(
                    {"_id": existing.get("_id")},
                    {
                        "$set": {
                            "actor_user_id": actor_user_id,
                            "title": title,
                            "body": body,
                            "metadata": merged_metadata,
                            "group_count": next_group_count,
                            "channel": channel,
                            "updated_at": now_iso,
                        }
                    },
                )
                row = await self.notification_collection.find_one({"_id": existing.get("_id")})
                return (row or existing, False)

            existing.update(
                {
                    "actor_user_id": actor_user_id,
                    "title": title,
                    "body": body,
                    "metadata": merged_metadata,
                    "group_count": next_group_count,
                    "channel": channel,
                    "updated_at": now_iso,
                }
            )
            return (existing, False)

        payload = {
            "recipient_user_id": recipient_user_id,
            "actor_user_id": actor_user_id,
            "type": notification_type,
            "title": title,
            "body": body,
            "target_type": target_type,
            "target_id": target_id,
            "metadata": merged_metadata,
            "channel": channel,
            "grouped_key": group_key,
            "group_count": next_group_count,
            "read_at": None,
            "created_at": now_iso,
            "updated_at": now_iso,
        }

        if self.notification_collection is not None:
            result = await self.notification_collection.insert_one(payload)
            payload["_id"] = result.inserted_id
            return payload, True

        payload["id"] = f"notification-{uuid4()}"
        self._memory_notifications.append(payload)
        return payload, True

    async def emit(
        self,
        *,
        recipient_user_id: str,
        actor_user_id: str | None,
        notification_type: str,
        target_type: str,
        target_id: str | None,
        metadata: dict[str, Any] | None = None,
        grouped_key: str | None = None,
        group_window_seconds: int | None = None,
    ) -> dict[str, Any] | None:
        try:
            if notification_type not in ALLOWED_NOTIFICATION_TYPES:
                return None

            recipient_key = self._normalize_username(recipient_user_id)
            actor_key = self._normalize_username(actor_user_id)
            if not recipient_key:
                return None

            if actor_key and actor_key == recipient_key:
                return None

            recipient = await self.user_repository.get_by_username(recipient_key)
            if not recipient:
                return None

            preferences = await self.get_preferences(recipient_key)
            channel = self._resolve_channel(notification_type, preferences)
            if not channel:
                return None

            row, created = await self._upsert_notification(
                recipient_user_id=recipient_key,
                actor_user_id=actor_key or None,
                notification_type=notification_type,
                target_type=str(target_type or "unknown").strip() or "unknown",
                target_id=str(target_id or "").strip() or None,
                metadata=dict(metadata or {}),
                channel=channel,
                grouped_key=grouped_key,
                group_window_seconds=group_window_seconds,
            )

            if channel in {"push", "both"} and self.push_service is not None and self.push_service.is_configured():
                subscriptions = await self.get_active_subscription_ids(recipient_key)
                push_payload = {
                    "notification_type": notification_type,
                    "target_type": row.get("target_type"),
                    "target_id": row.get("target_id"),
                    "grouped_key": row.get("grouped_key"),
                    "metadata": row.get("metadata") or {},
                }

                # For grouped flows, send push only on creation to avoid push spam.
                if created or notification_type in {"report_status", "content_status", "nearby_activity_digest"}:
                    await self.push_service.send_push(
                        external_user_id=recipient_key,
                        subscription_ids=subscriptions,
                        title=str(row.get("title") or "Notification"),
                        body=str(row.get("body") or ""),
                        data=push_payload,
                    )

            return self._normalize_doc(row)
        except Exception as exc:
            if self.logger is not None:
                self.logger.warning("notifications.emit.failed", extra={"error": str(exc), "type": notification_type})
            return None

    async def emit_new_follower(self, *, recipient_user_id: str, actor_user_id: str) -> dict[str, Any] | None:
        window = int(getattr(self.settings, "notification_follower_group_window_seconds", 900) or 900)
        grouped_key = f"new_follower:{self._normalize_username(recipient_user_id)}"
        return await self.emit(
            recipient_user_id=recipient_user_id,
            actor_user_id=actor_user_id,
            notification_type="new_follower",
            target_type="user",
            target_id=actor_user_id,
            metadata={"actor_username": self._normalize_username(actor_user_id)},
            grouped_key=grouped_key,
            group_window_seconds=window,
        )

    async def emit_drop_reaction(
        self,
        *,
        recipient_user_id: str,
        actor_user_id: str,
        drop_id: str,
        emoji: str,
    ) -> dict[str, Any] | None:
        recipient_key = self._normalize_username(recipient_user_id)
        grouped_key = f"drop_reaction:{recipient_key}:{drop_id}"
        return await self.emit(
            recipient_user_id=recipient_key,
            actor_user_id=actor_user_id,
            notification_type="drop_reaction",
            target_type="drop",
            target_id=drop_id,
            metadata={
                "drop_id": drop_id,
                "emoji": str(emoji or "").strip() or None,
                "owner_username": recipient_key,
            },
            grouped_key=grouped_key,
            group_window_seconds=None,
        )

    async def emit_drop_saved(
        self,
        *,
        recipient_user_id: str,
        actor_user_id: str,
        drop_id: str,
    ) -> dict[str, Any] | None:
        recipient_key = self._normalize_username(recipient_user_id)
        grouped_key = f"drop_saved:{recipient_key}:{drop_id}"
        return await self.emit(
            recipient_user_id=recipient_key,
            actor_user_id=actor_user_id,
            notification_type="drop_saved",
            target_type="drop",
            target_id=drop_id,
            metadata={"drop_id": drop_id, "owner_username": recipient_key},
            grouped_key=grouped_key,
            group_window_seconds=None,
        )

    async def emit_report_status(
        self,
        *,
        recipient_user_id: str,
        report_id: str,
        status: str,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        payload = dict(metadata or {})
        payload["status"] = str(status or "").strip().lower()
        payload["report_id"] = str(report_id or "").strip()
        return await self.emit(
            recipient_user_id=recipient_user_id,
            actor_user_id=None,
            notification_type="report_status",
            target_type="report",
            target_id=report_id,
            metadata=payload,
        )

    async def emit_content_status(
        self,
        *,
        recipient_user_id: str,
        drop_id: str,
        status: str,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        recipient_key = self._normalize_username(recipient_user_id)
        payload = dict(metadata or {})
        payload["status"] = str(status or "").strip().lower()
        payload["drop_id"] = str(drop_id or "").strip()
        payload["owner_username"] = recipient_key
        return await self.emit(
            recipient_user_id=recipient_key,
            actor_user_id=None,
            notification_type="content_status",
            target_type="drop",
            target_id=drop_id,
            metadata=payload,
        )

    async def _is_milestone_already_recorded(self, *, recipient_user_id: str, drop_id: str, milestone: int) -> bool:
        key = (recipient_user_id, drop_id, int(milestone))
        if self.milestone_collection is not None:
            row = await self.milestone_collection.find_one(
                {
                    "recipient_user_id": recipient_user_id,
                    "target_id": drop_id,
                    "milestone": int(milestone),
                }
            )
            return bool(row)

        return key in self._memory_milestones

    async def _record_milestone(self, *, recipient_user_id: str, drop_id: str, milestone: int) -> bool:
        key = (recipient_user_id, drop_id, int(milestone))
        now_iso = self._now_iso()

        if self.milestone_collection is not None:
            if await self._is_milestone_already_recorded(
                recipient_user_id=recipient_user_id,
                drop_id=drop_id,
                milestone=milestone,
            ):
                return False

            try:
                await self.milestone_collection.insert_one(
                    {
                        "recipient_user_id": recipient_user_id,
                        "target_id": drop_id,
                        "milestone": int(milestone),
                        "created_at": now_iso,
                    }
                )
                return True
            except Exception:
                return False

        if key in self._memory_milestones:
            return False

        self._memory_milestones.add(key)
        return True

    async def emit_listen_milestones(
        self,
        *,
        recipient_user_id: str,
        drop_id: str,
        listen_count: int,
    ) -> list[dict[str, Any]]:
        recipient_key = self._normalize_username(recipient_user_id)
        normalized_drop_id = str(drop_id or "").strip()
        count = int(listen_count or 0)

        emitted: list[dict[str, Any]] = []
        for milestone in self.LISTEN_MILESTONES:
            if count < milestone:
                continue

            recorded = await self._record_milestone(
                recipient_user_id=recipient_key,
                drop_id=normalized_drop_id,
                milestone=milestone,
            )
            if not recorded:
                continue

            result = await self.emit(
                recipient_user_id=recipient_key,
                actor_user_id=None,
                notification_type="listen_milestone",
                target_type="drop",
                target_id=normalized_drop_id,
                metadata={
                    "drop_id": normalized_drop_id,
                    "milestone": milestone,
                    "listen_count": count,
                    "owner_username": recipient_key,
                },
            )
            if result:
                emitted.append(result)

        return emitted

    async def was_digest_sent(self, digest_key: str) -> bool:
        key = str(digest_key or "").strip()
        if not key:
            return True

        if self.digest_state_collection is not None:
            row = await self.digest_state_collection.find_one({"digest_key": key})
            return bool(row)

        return key in self._memory_digest_state

    async def mark_digest_sent(self, digest_key: str) -> None:
        key = str(digest_key or "").strip()
        if not key:
            return

        now_iso = self._now_iso()
        if self.digest_state_collection is not None:
            await self.digest_state_collection.update_one(
                {"digest_key": key},
                {
                    "$set": {
                        "updated_at": now_iso,
                    },
                    "$setOnInsert": {
                        "created_at": now_iso,
                    },
                },
                upsert=True,
            )
            return

        self._memory_digest_state.add(key)

    async def emit_nearby_activity_digest(
        self,
        *,
        recipient_user_id: str,
        digest_key: str,
        drop_count: int,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        payload = dict(metadata or {})
        payload["drop_count"] = int(drop_count or 0)
        return await self.emit(
            recipient_user_id=recipient_user_id,
            actor_user_id=None,
            notification_type="nearby_activity_digest",
            target_type="feed",
            target_id=None,
            metadata=payload,
            grouped_key=digest_key,
            group_window_seconds=None,
        )
