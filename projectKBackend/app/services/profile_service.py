from __future__ import annotations

from datetime import datetime, timezone
from math import atan2, cos, isfinite, radians, sin, sqrt
from typing import Any

from app.core.errors import AppError

try:
    from bson import ObjectId
except Exception:  # pragma: no cover
    ObjectId = None


PROFILE_EMOJI_POOL = ["😀", "😎", "🤘", "🔥", "🚀", "✨", "🎧", "🎤", "🦊", "🐺", "🐯", "🐼"]


class ProfileService:
    def __init__(
        self,
        user_repository,
        *,
        feed_collection=None,
        follows_collection=None,
        blocks_collection=None,
        mutes_collection=None,
        saved_collection=None,
        pinned_collection=None,
        likes_collection=None,
        reactions_collection=None,
        reports_collection=None,
        hidden_drops_collection=None,
        notification_service=None,
        logger=None,
        audio_url_resolver=None,
    ) -> None:
        self.user_repository = user_repository
        self.feed_collection = feed_collection
        self.follows_collection = follows_collection
        self.blocks_collection = blocks_collection
        self.mutes_collection = mutes_collection
        self.saved_collection = saved_collection
        self.pinned_collection = pinned_collection
        self.likes_collection = likes_collection
        self.reactions_collection = reactions_collection
        self.reports_collection = reports_collection
        self.hidden_drops_collection = hidden_drops_collection
        self.notification_service = notification_service
        self.logger = logger
        self.audio_url_resolver = audio_url_resolver

        self._memory_follows: set[tuple[str, str]] = set()
        self._memory_blocks: set[tuple[str, str]] = set()
        self._memory_mutes: set[tuple[str, str]] = set()
        self._memory_saved: dict[tuple[str, str], dict[str, Any]] = {}
        self._memory_pinned: dict[tuple[str, str], dict[str, Any]] = {}
        self._memory_likes: dict[tuple[str, str], dict[str, Any]] = {}
        self._memory_reactions: dict[tuple[str, str], dict[str, Any]] = {}
        self._memory_reports: list[dict[str, Any]] = []
        self._memory_hidden_drops: set[tuple[str, str]] = set()

    async def ensure_indexes(self) -> None:
        if self.feed_collection is not None:
            await self.feed_collection.create_index([("created_at", -1), ("_id", -1)])
            await self.feed_collection.create_index("username")
            await self.feed_collection.create_index("user.username")
            try:
                await self.feed_collection.create_index([("location", "2dsphere")])
            except Exception as exc:  # pragma: no cover - index failures should not block startup
                if self.logger:
                    self.logger.warning("profile.feed_location_index_failed", extra={"error": str(exc)})

        if self.follows_collection is not None:
            await self.follows_collection.create_index([("follower", 1), ("followee", 1)], unique=True)
            await self.follows_collection.create_index([("follower", 1), ("created_at", -1)])
            await self.follows_collection.create_index([("followee", 1), ("created_at", -1)])

        if self.blocks_collection is not None:
            await self.blocks_collection.create_index([("blocker", 1), ("blocked", 1)], unique=True)
            await self.blocks_collection.create_index([("blocker", 1), ("created_at", -1)])
            await self.blocks_collection.create_index([("blocked", 1), ("created_at", -1)])

        if self.mutes_collection is not None:
            await self.mutes_collection.create_index([("muter", 1), ("muted", 1)], unique=True)
            await self.mutes_collection.create_index([("muter", 1), ("created_at", -1)])

        if self.saved_collection is not None:
            await self.saved_collection.create_index([("username", 1), ("drop_id", 1)], unique=True)
            await self.saved_collection.create_index([("username", 1), ("saved_at", -1)])

        if self.pinned_collection is not None:
            await self.pinned_collection.create_index([("username", 1), ("drop_id", 1)], unique=True)
            await self.pinned_collection.create_index([("username", 1), ("created_at", -1)])

        if self.likes_collection is not None:
            await self.likes_collection.create_index([("username", 1), ("drop_id", 1)], unique=True)
            await self.likes_collection.create_index([("username", 1), ("created_at", -1)])

        if self.reactions_collection is not None:
            await self.reactions_collection.create_index([("username", 1), ("drop_id", 1)], unique=True)
            await self.reactions_collection.create_index([("drop_id", 1), ("updated_at", -1)])
            await self.reactions_collection.create_index([("drop_id", 1), ("emoji", 1)])

        if self.reports_collection is not None:
            await self.reports_collection.create_index([("reporter", 1), ("created_at", -1)])
            await self.reports_collection.create_index([("reported", 1), ("created_at", -1)])
            await self.reports_collection.create_index([("reporter", 1), ("reported", 1), ("status", 1)])
            await self.reports_collection.create_index([("reporter_user_id", 1), ("target_type", 1), ("created_at", -1)])
            await self.reports_collection.create_index([("target_type", 1), ("target_drop_id", 1), ("status", 1)])
            await self.reports_collection.create_index([("target_type", 1), ("target_user_id", 1), ("status", 1)])

        if self.hidden_drops_collection is not None:
            await self.hidden_drops_collection.create_index([("username", 1), ("drop_id", 1)], unique=True)
            await self.hidden_drops_collection.create_index([("username", 1), ("created_at", -1)])

    def _normalize_username(self, username: str) -> str:
        return (username or "").strip().lower()

    def _coerce_iso(self, value: Any) -> str | None:
        if isinstance(value, datetime):
            return value.astimezone(timezone.utc).isoformat()
        if isinstance(value, str) and value.strip():
            return value
        return None

    def _resolve_audio_url(self, audio_object_key: str | None, legacy_audio_url: str | None) -> str | None:
        object_key = (audio_object_key or "").strip().strip("/")
        if object_key and callable(self.audio_url_resolver):
            try:
                resolved = self.audio_url_resolver(object_key, fallback_url=legacy_audio_url)
                if isinstance(resolved, str) and resolved.strip():
                    return resolved
            except Exception as exc:
                if self.logger:
                    self.logger.warning(
                        "profile.audio_url.resolve_failed",
                        extra={"error": str(exc), "audio_object_key": object_key},
                    )

        if object_key and not legacy_audio_url:
            return f"/api/uploads/local/{object_key}"
        return legacy_audio_url

    def _default_emoji(self, username: str) -> str:
        normalized = self._normalize_username(username)
        if not normalized:
            return "🫧"
        hash_sum = sum(ord(ch) for ch in normalized)
        return PROFILE_EMOJI_POOL[hash_sum % len(PROFILE_EMOJI_POOL)]

    async def _get_user_or_error(self, username: str) -> dict:
        normalized = self._normalize_username(username)
        user = await self.user_repository.get_by_username(normalized)
        if not user:
            raise AppError("User not found", "user-not-found", 404)
        return user

    async def _count_follows(self, *, follower: str | None = None, followee: str | None = None) -> int:
        if follower is None and followee is None:
            return 0

        if self.follows_collection is not None:
            query = {}
            if follower is not None:
                query["follower"] = self._normalize_username(follower)
            if followee is not None:
                query["followee"] = self._normalize_username(followee)
            return int(await self.follows_collection.count_documents(query))

        if follower is not None:
            follower_key = self._normalize_username(follower)
            return len([1 for pair in self._memory_follows if pair[0] == follower_key])

        followee_key = self._normalize_username(followee or "")
        return len([1 for pair in self._memory_follows if pair[1] == followee_key])

    async def _is_following(self, follower: str, followee: str) -> bool:
        follower_key = self._normalize_username(follower)
        followee_key = self._normalize_username(followee)
        if not follower_key or not followee_key:
            return False

        if self.follows_collection is not None:
            doc = await self.follows_collection.find_one({"follower": follower_key, "followee": followee_key})
            return bool(doc)

        return (follower_key, followee_key) in self._memory_follows

    async def _is_blocking(self, blocker: str, blocked: str) -> bool:
        blocker_key = self._normalize_username(blocker)
        blocked_key = self._normalize_username(blocked)
        if not blocker_key or not blocked_key:
            return False

        if self.blocks_collection is not None:
            doc = await self.blocks_collection.find_one({"blocker": blocker_key, "blocked": blocked_key})
            return bool(doc)

        return (blocker_key, blocked_key) in self._memory_blocks

    async def _is_muting(self, muter: str, muted: str) -> bool:
        muter_key = self._normalize_username(muter)
        muted_key = self._normalize_username(muted)
        if not muter_key or not muted_key:
            return False

        if self.mutes_collection is not None:
            doc = await self.mutes_collection.find_one({"muter": muter_key, "muted": muted_key})
            return bool(doc)

        return (muter_key, muted_key) in self._memory_mutes

    @staticmethod
    def _distance_meters(latitude_a: float, longitude_a: float, latitude_b: float, longitude_b: float) -> float:
        radius_meters = 6371000.0
        lat1 = radians(float(latitude_a))
        lat2 = radians(float(latitude_b))
        delta_lat = radians(float(latitude_b) - float(latitude_a))
        delta_lng = radians(float(longitude_b) - float(longitude_a))
        haversine = sin(delta_lat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(delta_lng / 2) ** 2
        return radius_meters * (2 * atan2(sqrt(haversine), sqrt(max(0.0, 1 - haversine))))

    @staticmethod
    def _extract_drop_coordinates(drop: dict | None) -> tuple[float, float] | None:
        coordinates = (drop.get("location") or {}).get("coordinates") if isinstance(drop, dict) else None
        if not isinstance(coordinates, list) or len(coordinates) != 2:
            return None
        longitude = float(coordinates[0])
        latitude = float(coordinates[1])
        if not (isfinite(latitude) and isfinite(longitude)):
            return None
        return latitude, longitude

    def _resolve_drop_owner_username(self, drop: dict | None) -> str:
        if not isinstance(drop, dict):
            return ""
        return self._normalize_username(
            drop.get("username")
            or ((drop.get("user") or {}).get("username") if isinstance(drop.get("user"), dict) else "")
        )

    def _enforce_drop_within_viewer_radius(
        self,
        *,
        actor_username: str,
        drop: dict,
        viewer_latitude: float | None,
        viewer_longitude: float | None,
        viewer_radius_meters: int | None,
    ) -> None:
        actor_key = self._normalize_username(actor_username)
        owner_username = self._resolve_drop_owner_username(drop)
        if actor_key and owner_username and actor_key == owner_username:
            return

        if viewer_latitude is None or viewer_longitude is None or viewer_radius_meters is None:
            raise AppError("Viewer location is required for this action", "viewer-location-required", 400)

        coordinates = self._extract_drop_coordinates(drop)
        if coordinates is None:
            raise AppError("Drop is outside your interaction radius", "drop-outside-viewer-radius", 403)

        viewer_lat = float(viewer_latitude)
        viewer_lng = float(viewer_longitude)
        radius_meters = int(viewer_radius_meters)
        if not (isfinite(viewer_lat) and isfinite(viewer_lng)):
            raise AppError("Viewer location is required for this action", "viewer-location-required", 400)
        if radius_meters < 100 or radius_meters > 1000:
            raise AppError("Viewer location is required for this action", "viewer-location-required", 400)

        drop_lat, drop_lng = coordinates
        distance_meters = self._distance_meters(
            viewer_lat,
            viewer_lng,
            drop_lat,
            drop_lng,
        )
        if not isfinite(distance_meters) or distance_meters > float(radius_meters):
            raise AppError("Drop is outside your interaction radius", "drop-outside-viewer-radius", 403)

    async def _compute_drop_stats(self, username: str) -> dict[str, int]:
        username_key = self._normalize_username(username)
        if self.feed_collection is None:
            return {"total_likes": 0, "total_listens": 0, "total_drops": 0}

        pipeline = [
            {
                "$match": {
                    "$or": [
                        {"username": username_key},
                        {"user.username": username_key},
                    ]
                }
            },
            {
                "$group": {
                    "_id": None,
                    "total_drops": {"$sum": 1},
                    "likes_nested": {"$sum": {"$ifNull": ["$engagement.likes", 0]}},
                    "likes_flat": {"$sum": {"$ifNull": ["$likes", 0]}},
                    "listens_nested": {"$sum": {"$ifNull": ["$engagement.listens", 0]}},
                    "listens_flat": {"$sum": {"$ifNull": ["$listens_n", 0]}},
                }
            },
        ]
        rows = await self.feed_collection.aggregate(pipeline).to_list(length=1)
        if not rows:
            return {"total_likes": 0, "total_listens": 0, "total_drops": 0}

        row = rows[0]
        likes_nested = int(row.get("likes_nested") or 0)
        likes_flat = int(row.get("likes_flat") or 0)
        listens_nested = int(row.get("listens_nested") or 0)
        listens_flat = int(row.get("listens_flat") or 0)
        return {
            "total_likes": max(likes_nested, likes_flat),
            "total_listens": max(listens_nested, listens_flat),
            "total_drops": int(row.get("total_drops") or 0),
        }

    def _build_profile_payload(self, user: dict, *, viewer_context: dict | None = None, stats: dict | None = None) -> dict:
        username = self._normalize_username(user.get("username", ""))
        joined_at = self._coerce_iso(user.get("created_at")) or datetime.now(timezone.utc).isoformat()

        return {
            "username": username,
            "email": user.get("email"),
            "full_name": user.get("full_name") or None,
            "display_name": (user.get("full_name") or "").strip() or username,
            "bio": user.get("bio") or "",
            "avatar_url": user.get("avatar_url"),
            "emoji": user.get("emoji") or user.get("avatar_emoji") or self._default_emoji(username),
            "auth_provider": user.get("auth_provider", "local"),
            "joined_at": joined_at,
            "membership_label": user.get("membership_label") or "PREMIUM MEMBER",
            "is_private": bool(user.get("is_private", False)),
            "is_active": bool(user.get("is_active", True)),
            "stats": stats or {
                "followers": 0,
                "following": 0,
                "total_likes": 0,
                "total_listens": 0,
                "total_drops": 0,
            },
            "viewer_context": viewer_context
            or {
                "is_own_profile": True,
                "is_following": False,
                "is_followed_by": False,
                "is_blocked": False,
                "is_muted": False,
                "has_blocked_viewer": False,
                "can_view_content": True,
            },
        }

    async def _viewer_context(self, target_username: str, viewer_username: str | None) -> dict:
        target = self._normalize_username(target_username)
        viewer = self._normalize_username(viewer_username or "")

        is_own = bool(viewer) and viewer == target
        if not viewer:
            return {
                "is_own_profile": False,
                "is_following": False,
                "is_followed_by": False,
                "is_blocked": False,
                "is_muted": False,
                "has_blocked_viewer": False,
                "can_view_content": True,
            }

        is_following = await self._is_following(viewer, target)
        is_followed_by = await self._is_following(target, viewer)
        is_blocked = await self._is_blocking(viewer, target)
        has_blocked_viewer = await self._is_blocking(target, viewer)
        is_muted = await self._is_muting(viewer, target)

        return {
            "is_own_profile": is_own,
            "is_following": is_following,
            "is_followed_by": is_followed_by,
            "is_blocked": is_blocked,
            "is_muted": is_muted,
            "has_blocked_viewer": has_blocked_viewer,
            "can_view_content": True,
        }

    def _enforce_visibility(self, target_user: dict, viewer_context: dict) -> None:
        if viewer_context.get("is_blocked") or viewer_context.get("has_blocked_viewer"):
            raise AppError("User not found", "user-not-found", 404)

        if target_user.get("is_private") and not (
            viewer_context.get("is_own_profile") or viewer_context.get("is_following")
        ):
            viewer_context["can_view_content"] = False
        else:
            viewer_context["can_view_content"] = True

    async def _compute_profile_stats(self, username: str) -> dict[str, int]:
        followers_count, following_count, drop_stats = await self._parallel_stats(username)
        return {
            "followers": followers_count,
            "following": following_count,
            "total_likes": drop_stats["total_likes"],
            "total_listens": drop_stats["total_listens"],
            "total_drops": drop_stats["total_drops"],
        }

    async def _parallel_stats(self, username: str) -> tuple[int, int, dict[str, int]]:
        followers_count = await self._count_follows(followee=username)
        following_count = await self._count_follows(follower=username)
        drop_stats = await self._compute_drop_stats(username)
        return followers_count, following_count, drop_stats

    async def get_profile(self, username: str) -> dict:
        user = await self._get_user_or_error(username)
        stats = await self._compute_profile_stats(username)
        return self._build_profile_payload(user, stats=stats)

    async def get_profile_for_viewer(self, target_username: str, viewer_username: str | None) -> dict:
        user = await self._get_user_or_error(target_username)
        stats = await self._compute_profile_stats(target_username)
        viewer_context = await self._viewer_context(target_username, viewer_username)
        self._enforce_visibility(user, viewer_context)
        return self._build_profile_payload(user, viewer_context=viewer_context, stats=stats)

    async def update_profile(self, username: str, updates: dict) -> dict:
        allowed_updates = {}
        for key in ["full_name", "bio", "avatar_url", "emoji"]:
            value = updates.get(key)
            if value is not None:
                allowed_updates[key] = value

        if not allowed_updates:
            return await self.get_profile(username)

        updated = await self.user_repository.update_user(self._normalize_username(username), allowed_updates)
        if not updated:
            raise AppError("User not found", "user-not-found", 404)

        stats = await self._compute_profile_stats(username)
        return self._build_profile_payload(updated, stats=stats)

    async def set_follow_state(self, follower: str, followee: str, *, should_follow: bool) -> dict:
        follower_key = self._normalize_username(follower)
        followee_key = self._normalize_username(followee)

        if not follower_key or not followee_key:
            raise AppError("Invalid user", "invalid-user", 400)
        if follower_key == followee_key:
            raise AppError("You cannot follow yourself", "invalid-follow-target", 400)

        await self._get_user_or_error(followee_key)
        await self._get_user_or_error(follower_key)

        if await self._is_blocking(follower_key, followee_key) or await self._is_blocking(followee_key, follower_key):
            raise AppError("Unable to follow this user", "blocked-user", 403)

        now_iso = datetime.now(timezone.utc).isoformat()
        if should_follow:
            if self.follows_collection is not None:
                await self.follows_collection.update_one(
                    {"follower": follower_key, "followee": followee_key},
                    {"$setOnInsert": {"created_at": now_iso}},
                    upsert=True,
                )
            else:
                self._memory_follows.add((follower_key, followee_key))
        else:
            if self.follows_collection is not None:
                await self.follows_collection.delete_one({"follower": follower_key, "followee": followee_key})
            else:
                self._memory_follows.discard((follower_key, followee_key))

        if should_follow and self.notification_service is not None:
            try:
                await self.notification_service.emit_new_follower(
                    recipient_user_id=followee_key,
                    actor_user_id=follower_key,
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("notifications.new_follower_failed", extra={"error": str(exc)})

        return {
            "username": followee_key,
            "is_following": await self._is_following(follower_key, followee_key),
            "followers": await self._count_follows(followee=followee_key),
            "following": await self._count_follows(follower=followee_key),
        }

    async def set_mute_state(self, muter: str, muted: str, *, should_mute: bool) -> dict:
        muter_key = self._normalize_username(muter)
        muted_key = self._normalize_username(muted)

        if not muter_key or not muted_key:
            raise AppError("Invalid user", "invalid-user", 400)
        if muter_key == muted_key:
            raise AppError("You cannot mute yourself", "invalid-mute-target", 400)

        await self._get_user_or_error(muted_key)

        now_iso = datetime.now(timezone.utc).isoformat()
        if should_mute:
            if self.mutes_collection is not None:
                await self.mutes_collection.update_one(
                    {"muter": muter_key, "muted": muted_key},
                    {"$setOnInsert": {"created_at": now_iso}},
                    upsert=True,
                )
            else:
                self._memory_mutes.add((muter_key, muted_key))
        else:
            if self.mutes_collection is not None:
                await self.mutes_collection.delete_one({"muter": muter_key, "muted": muted_key})
            else:
                self._memory_mutes.discard((muter_key, muted_key))

        return {
            "username": muted_key,
            "is_muted": await self._is_muting(muter_key, muted_key),
        }

    async def set_block_state(self, blocker: str, blocked: str, *, should_block: bool) -> dict:
        blocker_key = self._normalize_username(blocker)
        blocked_key = self._normalize_username(blocked)

        if not blocker_key or not blocked_key:
            raise AppError("Invalid user", "invalid-user", 400)
        if blocker_key == blocked_key:
            raise AppError("You cannot block yourself", "invalid-block-target", 400)

        await self._get_user_or_error(blocked_key)

        now_iso = datetime.now(timezone.utc).isoformat()
        if should_block:
            if self.blocks_collection is not None:
                await self.blocks_collection.update_one(
                    {"blocker": blocker_key, "blocked": blocked_key},
                    {"$setOnInsert": {"created_at": now_iso}},
                    upsert=True,
                )

                await self.follows_collection.delete_many({"follower": blocker_key, "followee": blocked_key}) if self.follows_collection is not None else None
                await self.follows_collection.delete_many({"follower": blocked_key, "followee": blocker_key}) if self.follows_collection is not None else None
                await self.mutes_collection.delete_many({"muter": blocker_key, "muted": blocked_key}) if self.mutes_collection is not None else None
                await self.mutes_collection.delete_many({"muter": blocked_key, "muted": blocker_key}) if self.mutes_collection is not None else None
            else:
                self._memory_blocks.add((blocker_key, blocked_key))
                self._memory_follows.discard((blocker_key, blocked_key))
                self._memory_follows.discard((blocked_key, blocker_key))
                self._memory_mutes.discard((blocker_key, blocked_key))
                self._memory_mutes.discard((blocked_key, blocker_key))
        else:
            if self.blocks_collection is not None:
                await self.blocks_collection.delete_one({"blocker": blocker_key, "blocked": blocked_key})
            else:
                self._memory_blocks.discard((blocker_key, blocked_key))

        return {
            "username": blocked_key,
            "is_blocked": await self._is_blocking(blocker_key, blocked_key),
        }

    async def report_user(self, reporter: str, reported: str, payload: dict) -> dict:
        reporter_key = self._normalize_username(reporter)
        reported_key = self._normalize_username(reported)

        if reporter_key == reported_key:
            raise AppError("You cannot report yourself", "invalid-report-target", 400)

        await self._get_user_or_error(reported_key)

        category = (payload.get("category") or "other").strip().lower()
        note = (payload.get("note") or payload.get("notes") or "").strip()
        reason = (payload.get("reason") or "").strip()
        source = (payload.get("source") or "profile").strip().lower()

        now_iso = datetime.now(timezone.utc).isoformat()
        if self.reports_collection is not None:
            existing = await self.reports_collection.find_one(
                {"reporter_user_id": reporter_key, "target_type": "user", "target_user_id": reported_key, "status": "open"}
            )
            if existing:
                return {
                    "report_id": str(existing.get("_id") or ""),
                    "status": "open",
                    "created": False,
                }

            doc = {
                "reporter": reporter_key,
                "reported": reported_key,
                "category": category,
                "reason": reason,
                "note": note,
                "notes": note,
                "source": source,
                "status": "open",
                "target_type": "user",
                "target_user_id": reported_key,
                "target_drop_id": None,
                "reporter_user_id": reporter_key,
                "created_at": now_iso,
                "updated_at": now_iso,
            }
            result = await self.reports_collection.insert_one(doc)
            return {
                "report_id": str(result.inserted_id),
                "status": "open",
                "created": True,
            }

        for existing in self._memory_reports:
            if (
                existing.get("reporter_user_id") == reporter_key
                and existing.get("target_type") == "user"
                and existing.get("target_user_id") == reported_key
                and existing.get("status") == "open"
            ):
                return {
                    "report_id": existing.get("report_id"),
                    "status": "open",
                    "created": False,
                }

        report_id = f"report-{len(self._memory_reports) + 1}"
        self._memory_reports.append(
            {
                "report_id": report_id,
                "reporter": reporter_key,
                "reported": reported_key,
                "category": category,
                "reason": reason,
                "note": note,
                "notes": note,
                "source": source,
                "status": "open",
                "target_type": "user",
                "target_user_id": reported_key,
                "target_drop_id": None,
                "reporter_user_id": reporter_key,
                "created_at": now_iso,
                "updated_at": now_iso,
            }
        )
        return {
            "report_id": report_id,
            "status": "open",
            "created": True,
        }

    async def report_drop(
        self,
        reporter: str,
        drop_id: str,
        payload: dict,
        *,
        viewer_latitude: float | None = None,
        viewer_longitude: float | None = None,
        viewer_radius_meters: int | None = None,
    ) -> dict:
        reporter_key = self._normalize_username(reporter)
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)
        self._enforce_drop_within_viewer_radius(
            actor_username=reporter_key,
            drop=drop,
            viewer_latitude=viewer_latitude,
            viewer_longitude=viewer_longitude,
            viewer_radius_meters=viewer_radius_meters,
        )

        target_username = self._normalize_username(
            drop.get("username")
            or ((drop.get("user") or {}).get("username") if isinstance(drop.get("user"), dict) else "")
        )
        reason = (payload.get("reason") or "").strip()
        notes = (payload.get("notes") or payload.get("note") or "").strip()
        source = (payload.get("source") or "drop_overflow").strip().lower()

        now_iso = datetime.now(timezone.utc).isoformat()
        if self.reports_collection is not None:
            doc = {
                "reporter": reporter_key,
                "reported": target_username,
                "category": "drop",
                "reason": reason,
                "note": notes,
                "notes": notes,
                "source": source,
                "status": "open",
                "target_type": "drop",
                "target_drop_id": normalized_drop_id,
                "target_user_id": target_username or None,
                "reporter_user_id": reporter_key,
                "created_at": now_iso,
                "updated_at": now_iso,
            }
            result = await self.reports_collection.insert_one(doc)
            return {"report_id": str(result.inserted_id), "status": "open", "created": True}

        report_id = f"report-{len(self._memory_reports) + 1}"
        self._memory_reports.append(
            {
                "report_id": report_id,
                "reporter": reporter_key,
                "reported": target_username,
                "category": "drop",
                "reason": reason,
                "note": notes,
                "notes": notes,
                "source": source,
                "status": "open",
                "target_type": "drop",
                "target_drop_id": normalized_drop_id,
                "target_user_id": target_username or None,
                "reporter_user_id": reporter_key,
                "created_at": now_iso,
                "updated_at": now_iso,
            }
        )
        return {"report_id": report_id, "status": "open", "created": True}

    async def set_reaction_state(
        self,
        username: str,
        drop_id: str,
        *,
        emoji: str,
        viewer_latitude: float | None = None,
        viewer_longitude: float | None = None,
        viewer_radius_meters: int | None = None,
    ) -> dict:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        normalized_emoji = str(emoji or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)
        if not normalized_emoji:
            raise AppError("Invalid emoji", "invalid-reaction-emoji", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)
        self._enforce_drop_within_viewer_radius(
            actor_username=username_key,
            drop=drop,
            viewer_latitude=viewer_latitude,
            viewer_longitude=viewer_longitude,
            viewer_radius_meters=viewer_radius_meters,
        )

        owner_username = self._normalize_username(
            drop.get("username")
            or ((drop.get("user") or {}).get("username") if isinstance(drop.get("user"), dict) else "")
        )
        if await self._is_blocking(username_key, owner_username) or await self._is_blocking(owner_username, username_key):
            raise AppError("Unable to react to this drop", "blocked-user", 403)

        now_iso = datetime.now(timezone.utc).isoformat()
        if self.reactions_collection is not None:
            await self.reactions_collection.update_one(
                {"username": username_key, "drop_id": normalized_drop_id},
                {
                    "$set": {"emoji": normalized_emoji, "updated_at": now_iso},
                    "$setOnInsert": {"created_at": now_iso},
                },
                upsert=True,
            )
        else:
            self._memory_reactions[(username_key, normalized_drop_id)] = {
                "username": username_key,
                "drop_id": normalized_drop_id,
                "emoji": normalized_emoji,
                "created_at": now_iso,
                "updated_at": now_iso,
            }

        if self.notification_service is not None:
            try:
                await self.notification_service.emit_drop_reaction(
                    recipient_user_id=owner_username,
                    actor_user_id=username_key,
                    drop_id=normalized_drop_id,
                    emoji=normalized_emoji,
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("notifications.drop_reaction_failed", extra={"error": str(exc)})

        return await self._build_drop_interaction_payload(username_key, normalized_drop_id, drop_doc=drop)

    async def remove_reaction_state(
        self,
        username: str,
        drop_id: str,
        *,
        viewer_latitude: float | None = None,
        viewer_longitude: float | None = None,
        viewer_radius_meters: int | None = None,
    ) -> dict:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)
        self._enforce_drop_within_viewer_radius(
            actor_username=username_key,
            drop=drop,
            viewer_latitude=viewer_latitude,
            viewer_longitude=viewer_longitude,
            viewer_radius_meters=viewer_radius_meters,
        )

        if self.reactions_collection is not None:
            await self.reactions_collection.delete_one({"username": username_key, "drop_id": normalized_drop_id})
        else:
            self._memory_reactions.pop((username_key, normalized_drop_id), None)

        return await self._build_drop_interaction_payload(username_key, normalized_drop_id, drop_doc=drop)

    async def set_hidden_drop_state(
        self,
        username: str,
        drop_id: str,
        *,
        should_hide: bool,
        viewer_latitude: float | None = None,
        viewer_longitude: float | None = None,
        viewer_radius_meters: int | None = None,
    ) -> dict:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)
        self._enforce_drop_within_viewer_radius(
            actor_username=username_key,
            drop=drop,
            viewer_latitude=viewer_latitude,
            viewer_longitude=viewer_longitude,
            viewer_radius_meters=viewer_radius_meters,
        )

        now_iso = datetime.now(timezone.utc).isoformat()
        if should_hide:
            if self.hidden_drops_collection is not None:
                await self.hidden_drops_collection.update_one(
                    {"username": username_key, "drop_id": normalized_drop_id},
                    {"$setOnInsert": {"created_at": now_iso}},
                    upsert=True,
                )
            else:
                self._memory_hidden_drops.add((username_key, normalized_drop_id))
        else:
            if self.hidden_drops_collection is not None:
                await self.hidden_drops_collection.delete_one({"username": username_key, "drop_id": normalized_drop_id})
            else:
                self._memory_hidden_drops.discard((username_key, normalized_drop_id))

        is_hidden = normalized_drop_id in await self.get_hidden_drop_ids_for_viewer(username_key, [normalized_drop_id])
        return {"drop_id": normalized_drop_id, "is_hidden": is_hidden}

    async def delete_own_drop(self, username: str, drop_id: str) -> dict:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)

        owner_username = self._normalize_username(
            drop.get("username")
            or ((drop.get("user") or {}).get("username") if isinstance(drop.get("user"), dict) else "")
        )
        if owner_username != username_key:
            raise AppError("You can only delete your own drops", "not-drop-owner", 403)

        await self.feed_collection.delete_one(self._drop_id_match(normalized_drop_id))

        if self.likes_collection is not None:
            await self.likes_collection.delete_many({"drop_id": normalized_drop_id})
        else:
            self._memory_likes = {
                key: value
                for key, value in self._memory_likes.items()
                if key[1] != normalized_drop_id
            }

        if self.saved_collection is not None:
            await self.saved_collection.delete_many({"drop_id": normalized_drop_id})
        else:
            self._memory_saved = {
                key: value
                for key, value in self._memory_saved.items()
                if key[1] != normalized_drop_id
            }

        if self.reactions_collection is not None:
            await self.reactions_collection.delete_many({"drop_id": normalized_drop_id})
        else:
            self._memory_reactions = {
                key: value
                for key, value in self._memory_reactions.items()
                if key[1] != normalized_drop_id
            }

        if self.hidden_drops_collection is not None:
            await self.hidden_drops_collection.delete_many({"drop_id": normalized_drop_id})
        else:
            self._memory_hidden_drops = {
                pair
                for pair in self._memory_hidden_drops
                if pair[1] != normalized_drop_id
            }

        if self.pinned_collection is not None:
            await self.pinned_collection.delete_many({"drop_id": normalized_drop_id})
        else:
            self._memory_pinned = {
                key: value
                for key, value in self._memory_pinned.items()
                if key[1] != normalized_drop_id
            }

        if self.reports_collection is not None:
            await self.reports_collection.delete_many(
                {
                    "$or": [
                        {"target_drop_id": normalized_drop_id},
                        {"drop_id": normalized_drop_id},
                    ]
                }
            )
        else:
            self._memory_reports = [
                report
                for report in self._memory_reports
                if str(report.get("target_drop_id") or "").strip() != normalized_drop_id
                and str(report.get("drop_id") or "").strip() != normalized_drop_id
            ]

        return {"drop_id": normalized_drop_id, "deleted": True}

    def _normalize_drop_doc(
        self,
        doc: dict,
        *,
        liked_drop_ids: set[str] | None = None,
        saved_drop_ids: set[str] | None = None,
        reaction_by_drop_id: dict[str, str] | None = None,
        top_reactions_by_drop_id: dict[str, list[dict]] | None = None,
        reaction_count_by_drop_id: dict[str, int] | None = None,
    ) -> dict:
        location = doc.get("location") if isinstance(doc.get("location"), dict) else None
        if not location:
            location = {"type": "Point", "coordinates": [0, 0]}

        created_at = self._coerce_iso(doc.get("created_at"))
        engagement = doc.get("engagement") if isinstance(doc.get("engagement"), dict) else {}
        likes = max(0, int(engagement.get("likes") or doc.get("likes") or 0))
        listens = max(0, int(engagement.get("listens") or doc.get("listens_n") or 0))
        normalized_drop_id = str(doc.get("_id"))
        user_reaction = ((reaction_by_drop_id or {}).get(normalized_drop_id) or None)
        top_reactions = (top_reactions_by_drop_id or {}).get(normalized_drop_id) or []
        reaction_count = int((reaction_count_by_drop_id or {}).get(normalized_drop_id) or 0)
        is_liked = normalized_drop_id in (liked_drop_ids or set())
        is_saved = normalized_drop_id in (saved_drop_ids or set())
        audio_object_key = (doc.get("audio_object_key") or "").strip() or None
        audio_url = self._resolve_audio_url(audio_object_key, doc.get("audio_url"))

        return {
            "_id": normalized_drop_id,
            "title": doc.get("title") or doc.get("note_title") or "",
            "note_title": doc.get("note_title") or doc.get("title") or "",
            "text": {"caption": ((doc.get("text") or {}).get("caption") if isinstance(doc.get("text"), dict) else "")},
            "user": {
                "username": ((doc.get("user") or {}).get("username") if isinstance(doc.get("user"), dict) else "")
                or doc.get("username")
                or "",
                "avatar_emoji": ((doc.get("user") or {}).get("avatar_emoji") if isinstance(doc.get("user"), dict) else "")
                or doc.get("avatar_emoji")
                or "🎙️",
            },
            "username": doc.get("username") or ((doc.get("user") or {}).get("username") if isinstance(doc.get("user"), dict) else "") or "",
            "avatar_emoji": doc.get("avatar_emoji")
            or ((doc.get("user") or {}).get("avatar_emoji") if isinstance(doc.get("user"), dict) else "🎙️"),
            "engagement": {
                "listens": listens,
                "likes": likes,
            },
            "likes": likes,
            "like_count": likes,
            "listens_n": listens,
            "location": location,
            "audio_object_key": audio_object_key,
            "audio_url": audio_url,
            "duration_seconds": doc.get("duration_seconds"),
            "waveform_peaks": doc.get("waveform_peaks") if isinstance(doc.get("waveform_peaks"), list) else [],
            "created_at": created_at,
            "is_liked": is_liked,
            "user_liked": is_liked,
            "is_saved": is_saved,
            "user_saved": is_saved,
            "user_reaction": user_reaction,
            "top_reactions": top_reactions[:5],
            "reaction_count": max(0, reaction_count),
        }

    def _feed_projection(self) -> dict:
        return {
            "_id": 1,
            "title": 1,
            "note_title": 1,
            "text.caption": 1,
            "user.username": 1,
            "user.avatar_emoji": 1,
            "username": 1,
            "avatar_emoji": 1,
            "engagement.listens": 1,
            "engagement.likes": 1,
            "likes": 1,
            "listens_n": 1,
            "location": 1,
            "audio_object_key": 1,
            "audio_url": 1,
            "duration_seconds": 1,
            "waveform_peaks": 1,
            "created_at": 1,
        }

    def _build_engagement_payload(self, *, drop_id: str, likes: int, listens: int, is_liked: bool | None = None) -> dict:
        normalized_likes = max(0, int(likes or 0))
        normalized_listens = max(0, int(listens or 0))
        payload = {
            "drop_id": drop_id,
            "likes": normalized_likes,
            "like_count": normalized_likes,
            "listens_n": normalized_listens,
            "engagement": {
                "likes": normalized_likes,
                "listens": normalized_listens,
            },
        }
        if isinstance(is_liked, bool):
            payload["is_liked"] = is_liked
            payload["user_liked"] = is_liked
        return payload

    def _resolve_cursor_limit(self, cursor: str | None, limit: int, *, max_limit: int = 50) -> tuple[int, int]:
        offset = 0
        if cursor:
            try:
                offset = max(0, int(cursor))
            except ValueError:
                offset = 0

        resolved_limit = max(1, min(int(limit), max_limit))
        return offset, resolved_limit

    async def _ensure_can_view_content(self, target_username: str, viewer_username: str | None) -> dict:
        profile = await self.get_profile_for_viewer(target_username, viewer_username)
        if not profile.get("viewer_context", {}).get("can_view_content"):
            raise AppError("This profile is private", "profile-private", 403)
        return profile

    async def list_drops(self, target_username: str, viewer_username: str | None, *, cursor: str | None, limit: int) -> dict:
        await self._ensure_can_view_content(target_username, viewer_username)
        if self.feed_collection is None:
            return {"items": [], "next_cursor": None}

        offset, resolved_limit = self._resolve_cursor_limit(cursor, limit)
        username_key = self._normalize_username(target_username)
        query = {
            "$or": [
                {"username": username_key},
                {"user.username": username_key},
            ]
        }
        hidden_drop_ids = await self.get_hidden_drop_ids_for_viewer(viewer_username)
        if hidden_drop_ids:
            query = {"$and": [query, self._drop_ids_exclusion(list(hidden_drop_ids))]}

        pinned_drop_id = await self._get_active_pinned_drop_id(username_key)
        pinned_doc: dict | None = None
        if pinned_drop_id:
            pinned_doc = await self._find_drop_by_id(pinned_drop_id)
            if pinned_doc:
                pinned_owner = self._normalize_username(
                    pinned_doc.get("username")
                    or ((pinned_doc.get("user") or {}).get("username") if isinstance(pinned_doc.get("user"), dict) else "")
                )
                if pinned_owner != username_key:
                    pinned_doc = None
                elif str(pinned_doc.get("_id") or "").strip() in hidden_drop_ids:
                    pinned_doc = None

        has_pinned = pinned_doc is not None
        include_pinned = has_pinned and offset == 0
        non_pinned_offset = max(0, offset - (1 if has_pinned else 0))
        non_pinned_limit = resolved_limit - (1 if include_pinned else 0)
        non_pinned_query = dict(query)
        if has_pinned:
            non_pinned_query.update(self._drop_id_exclusion(str(pinned_doc.get("_id"))))

        docs: list[dict] = []
        if non_pinned_limit > 0:
            docs = (
                await self.feed_collection.find(non_pinned_query, projection=self._feed_projection())
                .sort([("created_at", -1), ("_id", -1)])
                .skip(non_pinned_offset)
                .limit(non_pinned_limit)
                .to_list(length=non_pinned_limit)
            )

        candidate_drop_ids: list[str] = [str(doc.get("_id") or "") for doc in docs]
        if include_pinned and pinned_doc is not None:
            candidate_drop_ids.append(str(pinned_doc.get("_id") or ""))
        liked_drop_ids = await self.get_liked_drop_ids_for_viewer(viewer_username, candidate_drop_ids)
        saved_drop_ids = await self.get_saved_drop_ids_for_viewer(viewer_username, candidate_drop_ids)
        reaction_by_drop_id = await self.get_reaction_map_for_viewer(viewer_username, candidate_drop_ids)
        top_reactions_by_drop_id, reaction_count_by_drop_id = await self.get_top_reactions_for_drop_ids(candidate_drop_ids)

        items: list[dict] = []
        if include_pinned:
            pinned_payload = self._normalize_drop_doc(
                pinned_doc,
                liked_drop_ids=liked_drop_ids,
                saved_drop_ids=saved_drop_ids,
                reaction_by_drop_id=reaction_by_drop_id,
                top_reactions_by_drop_id=top_reactions_by_drop_id,
                reaction_count_by_drop_id=reaction_count_by_drop_id,
            )
            pinned_payload["is_pinned"] = True
            items.append(pinned_payload)

        for doc in docs:
            payload = self._normalize_drop_doc(
                doc,
                liked_drop_ids=liked_drop_ids,
                saved_drop_ids=saved_drop_ids,
                reaction_by_drop_id=reaction_by_drop_id,
                top_reactions_by_drop_id=top_reactions_by_drop_id,
                reaction_count_by_drop_id=reaction_count_by_drop_id,
            )
            payload["is_pinned"] = False
            items.append(payload)

        total_non_pinned = await self.feed_collection.count_documents(
            non_pinned_query if has_pinned else query,
        )
        total_items = int(total_non_pinned) + (1 if has_pinned else 0)
        next_offset = offset + len(items)
        next_cursor = str(next_offset) if next_offset < total_items else None
        return {"items": items, "next_cursor": next_cursor}

    async def _list_pinned_drop_ids(self, username: str) -> list[str]:
        username_key = self._normalize_username(username)
        if self.pinned_collection is not None:
            rows = (
                await self.pinned_collection.find({"username": username_key})
                .sort([("created_at", -1)])
                .to_list(length=300)
            )
            return [str(row.get("drop_id")) for row in rows if row.get("drop_id")]

        rows = [
            entry
            for entry in self._memory_pinned.values()
            if entry.get("username") == username_key
        ]
        rows.sort(key=lambda row: row.get("created_at", ""), reverse=True)
        return [str(row.get("drop_id")) for row in rows if row.get("drop_id")]

    async def _get_active_pinned_drop_id(self, username: str) -> str | None:
        pinned_ids = await self._list_pinned_drop_ids(username)
        return pinned_ids[0] if pinned_ids else None

    def _highlight_score(self, drop: dict) -> int:
        engagement = drop.get("engagement") if isinstance(drop.get("engagement"), dict) else {}
        likes = int(engagement.get("likes") or drop.get("likes") or 0)
        listens = int(engagement.get("listens") or drop.get("listens_n") or 0)
        return likes * 3 + listens

    async def list_highlights(self, target_username: str, viewer_username: str | None, *, cursor: str | None, limit: int) -> dict:
        await self._ensure_can_view_content(target_username, viewer_username)
        if self.feed_collection is None:
            return {"items": [], "next_cursor": None}

        offset, resolved_limit = self._resolve_cursor_limit(cursor, limit)
        username_key = self._normalize_username(target_username)
        query = {
            "$or": [
                {"username": username_key},
                {"user.username": username_key},
            ]
        }
        hidden_drop_ids = await self.get_hidden_drop_ids_for_viewer(viewer_username)
        if hidden_drop_ids:
            query = {"$and": [query, self._drop_ids_exclusion(list(hidden_drop_ids))]}

        docs = (
            await self.feed_collection.find(query, projection=self._feed_projection())
            .sort([("created_at", -1), ("_id", -1)])
            .limit(300)
            .to_list(length=300)
        )
        candidate_drop_ids = [str(doc.get("_id") or "") for doc in docs]
        liked_drop_ids = await self.get_liked_drop_ids_for_viewer(
            viewer_username,
            candidate_drop_ids,
        )
        saved_drop_ids = await self.get_saved_drop_ids_for_viewer(viewer_username, candidate_drop_ids)
        reaction_by_drop_id = await self.get_reaction_map_for_viewer(viewer_username, candidate_drop_ids)
        top_reactions_by_drop_id, reaction_count_by_drop_id = await self.get_top_reactions_for_drop_ids(candidate_drop_ids)

        normalized = []
        for doc in docs:
            payload = self._normalize_drop_doc(
                doc,
                liked_drop_ids=liked_drop_ids,
                saved_drop_ids=saved_drop_ids,
                reaction_by_drop_id=reaction_by_drop_id,
                top_reactions_by_drop_id=top_reactions_by_drop_id,
                reaction_count_by_drop_id=reaction_count_by_drop_id,
            )
            payload["is_pinned"] = False
            payload["highlight_score"] = self._highlight_score(payload)
            normalized.append(payload)

        normalized.sort(
            key=lambda item: (
                int(item.get("highlight_score") or 0),
                item.get("created_at") or "",
                item.get("_id") or "",
            ),
            reverse=True,
        )

        top_ranked = normalized[:3]
        sliced = top_ranked[offset : offset + resolved_limit]
        next_cursor = str(offset + len(sliced)) if offset + len(sliced) < len(top_ranked) else None
        return {
            "items": sliced,
            "next_cursor": next_cursor,
        }

    async def get_drop_for_viewer(self, drop_id: str, viewer_username: str | None) -> dict:
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)

        owner_username = self._resolve_drop_owner_username(drop)
        if not owner_username:
            raise AppError("Drop not found", "drop-not-found", 404)

        await self._ensure_can_view_content(owner_username, viewer_username)

        viewer_key = self._normalize_username(viewer_username or "")
        if await self._is_blocking(viewer_key, owner_username) or await self._is_blocking(owner_username, viewer_key):
            raise AppError("Drop unavailable", "drop-unavailable", 403)

        hidden_drop_ids = await self.get_hidden_drop_ids_for_viewer(viewer_key, [normalized_drop_id])
        if normalized_drop_id in hidden_drop_ids:
            raise AppError("Drop not found", "drop-not-found", 404)

        liked_drop_ids = await self.get_liked_drop_ids_for_viewer(viewer_key, [normalized_drop_id])
        saved_drop_ids = await self.get_saved_drop_ids_for_viewer(viewer_key, [normalized_drop_id])
        reaction_by_drop_id = await self.get_reaction_map_for_viewer(viewer_key, [normalized_drop_id])
        top_reactions_by_drop_id, reaction_count_by_drop_id = await self.get_top_reactions_for_drop_ids([normalized_drop_id])

        payload = self._normalize_drop_doc(
            drop,
            liked_drop_ids=liked_drop_ids,
            saved_drop_ids=saved_drop_ids,
            reaction_by_drop_id=reaction_by_drop_id,
            top_reactions_by_drop_id=top_reactions_by_drop_id,
            reaction_count_by_drop_id=reaction_count_by_drop_id,
        )
        payload["is_pinned"] = (await self._get_active_pinned_drop_id(owner_username)) == normalized_drop_id
        return payload

    def _drop_id_match(self, drop_id: str) -> dict:
        candidates = [{"_id": drop_id}]
        if ObjectId is not None:
            try:
                if ObjectId.is_valid(drop_id):
                    candidates.append({"_id": ObjectId(drop_id)})
            except Exception:
                pass
        return {"$or": candidates}

    def _drop_ids_match(self, drop_ids: list[str]) -> dict:
        normalized = [str(drop_id or "").strip() for drop_id in drop_ids if str(drop_id or "").strip()]
        if not normalized:
            return {}

        clauses = [{"_id": {"$in": normalized}}]
        if ObjectId is not None:
            object_ids = []
            for drop_id in normalized:
                try:
                    if ObjectId.is_valid(drop_id):
                        object_ids.append(ObjectId(drop_id))
                except Exception:
                    continue
            if object_ids:
                clauses.append({"_id": {"$in": object_ids}})

        if len(clauses) == 1:
            return clauses[0]
        return {"$or": clauses}

    def _drop_id_exclusion(self, drop_id: str) -> dict:
        clauses = [{"_id": {"$ne": drop_id}}]
        if ObjectId is not None:
            try:
                if ObjectId.is_valid(drop_id):
                    clauses.append({"_id": {"$ne": ObjectId(drop_id)}})
            except Exception:
                pass
        return {"$and": clauses}

    def _drop_ids_exclusion(self, drop_ids: list[str]) -> dict:
        normalized = [str(drop_id or "").strip() for drop_id in drop_ids if str(drop_id or "").strip()]
        if not normalized:
            return {}

        clauses = [{"_id": {"$nin": normalized}}]
        if ObjectId is not None:
            object_ids = []
            for drop_id in normalized:
                try:
                    if ObjectId.is_valid(drop_id):
                        object_ids.append(ObjectId(drop_id))
                except Exception:
                    continue
            if object_ids:
                clauses.append({"_id": {"$nin": object_ids}})

        if len(clauses) == 1:
            return clauses[0]
        return {"$and": clauses}

    async def _find_drop_by_id(self, drop_id: str) -> dict | None:
        if self.feed_collection is None:
            return None
        return await self.feed_collection.find_one(self._drop_id_match(drop_id))

    async def _get_liked_rows_for_user(self, username: str) -> list[dict]:
        username_key = self._normalize_username(username)
        if not username_key:
            return []

        if self.likes_collection is not None:
            return await self.likes_collection.find({"username": username_key}).to_list(length=4000)

        return [
            row
            for row in self._memory_likes.values()
            if row.get("username") == username_key
        ]

    async def get_liked_drop_ids_for_viewer(self, viewer_username: str | None, drop_ids: list[str] | None) -> set[str]:
        viewer_key = self._normalize_username(viewer_username or "")
        if not viewer_key:
            return set()

        candidate_ids = {str(drop_id or "").strip() for drop_id in (drop_ids or []) if str(drop_id or "").strip()}
        if not candidate_ids:
            return set()

        if self.likes_collection is not None:
            rows = (
                await self.likes_collection.find(
                    {
                        "username": viewer_key,
                        "drop_id": {"$in": list(candidate_ids)},
                    },
                    projection={"drop_id": 1},
                ).to_list(length=len(candidate_ids))
            )
            return {
                str(row.get("drop_id") or "").strip()
                for row in rows
                if str(row.get("drop_id") or "").strip()
            }

        rows = await self._get_liked_rows_for_user(viewer_key)
        liked: set[str] = set()
        for row in rows:
            liked_drop_id = str(row.get("drop_id") or "").strip()
            if liked_drop_id and liked_drop_id in candidate_ids:
                liked.add(liked_drop_id)
        return liked

    async def get_saved_drop_ids_for_viewer(self, viewer_username: str | None, drop_ids: list[str] | None) -> set[str]:
        viewer_key = self._normalize_username(viewer_username or "")
        if not viewer_key:
            return set()

        candidate_ids = {str(drop_id or "").strip() for drop_id in (drop_ids or []) if str(drop_id or "").strip()}
        if not candidate_ids:
            return set()

        if self.saved_collection is not None:
            rows = (
                await self.saved_collection.find(
                    {
                        "username": viewer_key,
                        "drop_id": {"$in": list(candidate_ids)},
                    },
                    projection={"drop_id": 1},
                ).to_list(length=len(candidate_ids))
            )
            return {
                str(row.get("drop_id") or "").strip()
                for row in rows
                if str(row.get("drop_id") or "").strip()
            }

        saved: set[str] = set()
        for (username_key, drop_id), _row in self._memory_saved.items():
            if username_key == viewer_key and drop_id in candidate_ids:
                saved.add(drop_id)
        return saved

    async def get_reaction_map_for_viewer(self, viewer_username: str | None, drop_ids: list[str] | None) -> dict[str, str]:
        viewer_key = self._normalize_username(viewer_username or "")
        if not viewer_key:
            return {}

        candidate_ids = {str(drop_id or "").strip() for drop_id in (drop_ids or []) if str(drop_id or "").strip()}
        if not candidate_ids:
            return {}

        if self.reactions_collection is not None:
            rows = (
                await self.reactions_collection.find(
                    {
                        "username": viewer_key,
                        "drop_id": {"$in": list(candidate_ids)},
                    },
                    projection={"drop_id": 1, "emoji": 1},
                ).to_list(length=len(candidate_ids))
            )
            return {
                str(row.get("drop_id") or "").strip(): str(row.get("emoji") or "")
                for row in rows
                if str(row.get("drop_id") or "").strip() and str(row.get("emoji") or "").strip()
            }

        mapping: dict[str, str] = {}
        for (username_key, drop_id), row in self._memory_reactions.items():
            if username_key != viewer_key or drop_id not in candidate_ids:
                continue
            emoji = str(row.get("emoji") or "").strip()
            if emoji:
                mapping[drop_id] = emoji
        return mapping

    async def get_top_reactions_for_drop_ids(
        self,
        drop_ids: list[str] | None,
        *,
        limit: int = 5,
    ) -> tuple[dict[str, list[dict]], dict[str, int]]:
        candidate_ids = [str(drop_id or "").strip() for drop_id in (drop_ids or []) if str(drop_id or "").strip()]
        if not candidate_ids:
            return {}, {}

        counts_by_drop_emoji: dict[str, dict[str, int]] = {}

        if self.reactions_collection is not None:
            rows = (
                await self.reactions_collection.find(
                    {"drop_id": {"$in": candidate_ids}},
                    projection={"drop_id": 1, "emoji": 1},
                ).to_list(length=max(1, len(candidate_ids) * 500))
            )
            for row in rows:
                drop_id = str(row.get("drop_id") or "").strip()
                emoji = str(row.get("emoji") or "").strip()
                if not drop_id or not emoji:
                    continue
                per_drop = counts_by_drop_emoji.setdefault(drop_id, {})
                per_drop[emoji] = int(per_drop.get(emoji) or 0) + 1
        else:
            candidate_set = set(candidate_ids)
            for (_username_key, drop_id), row in self._memory_reactions.items():
                if drop_id not in candidate_set:
                    continue
                emoji = str(row.get("emoji") or "").strip()
                if not emoji:
                    continue
                per_drop = counts_by_drop_emoji.setdefault(drop_id, {})
                per_drop[emoji] = int(per_drop.get(emoji) or 0) + 1

        top_reactions_by_drop: dict[str, list[dict]] = {}
        reaction_count_by_drop: dict[str, int] = {}
        for drop_id in candidate_ids:
            per_drop = counts_by_drop_emoji.get(drop_id) or {}
            total = sum(int(value) for value in per_drop.values())
            reaction_count_by_drop[drop_id] = max(0, int(total))
            sorted_entries = sorted(per_drop.items(), key=lambda item: (-int(item[1]), item[0]))
            top_reactions_by_drop[drop_id] = [
                {"emoji": emoji, "count": int(count)}
                for emoji, count in sorted_entries[: max(1, int(limit))]
            ]

        return top_reactions_by_drop, reaction_count_by_drop

    async def get_drop_reaction_for_user(self, username: str | None, drop_id: str) -> str | None:
        username_key = self._normalize_username(username or "")
        normalized_drop_id = str(drop_id or "").strip()
        if not username_key or not normalized_drop_id:
            return None

        if self.reactions_collection is not None:
            row = await self.reactions_collection.find_one(
                {"username": username_key, "drop_id": normalized_drop_id},
                projection={"emoji": 1},
            )
            emoji = str((row or {}).get("emoji") or "").strip()
            return emoji or None

        row = self._memory_reactions.get((username_key, normalized_drop_id)) or {}
        emoji = str(row.get("emoji") or "").strip()
        return emoji or None

    async def get_hidden_drop_ids_for_viewer(
        self,
        viewer_username: str | None,
        drop_ids: list[str] | None = None,
    ) -> set[str]:
        viewer_key = self._normalize_username(viewer_username or "")
        if not viewer_key:
            return set()

        candidate_ids = {
            str(drop_id or "").strip()
            for drop_id in (drop_ids or [])
            if str(drop_id or "").strip()
        }

        if self.hidden_drops_collection is not None:
            query: dict[str, Any] = {"username": viewer_key}
            if candidate_ids:
                query["drop_id"] = {"$in": list(candidate_ids)}
            rows = await self.hidden_drops_collection.find(query, projection={"drop_id": 1}).to_list(
                length=max(1, len(candidate_ids) if candidate_ids else 4000)
            )
            return {
                str(row.get("drop_id") or "").strip()
                for row in rows
                if str(row.get("drop_id") or "").strip()
            }

        hidden: set[str] = set()
        for username_key, drop_id in self._memory_hidden_drops:
            if username_key != viewer_key:
                continue
            if candidate_ids and drop_id not in candidate_ids:
                continue
            hidden.add(drop_id)
        return hidden

    async def get_drop_reaction_summary(self, viewer_username: str | None, drop_id: str) -> dict:
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)

        top_reactions_by_drop_id, reaction_count_by_drop_id = await self.get_top_reactions_for_drop_ids(
            [normalized_drop_id]
        )
        user_reaction = await self.get_drop_reaction_for_user(viewer_username, normalized_drop_id)
        return {
            "drop_id": normalized_drop_id,
            "top_reactions": (top_reactions_by_drop_id.get(normalized_drop_id) or [])[:5],
            "reaction_count": int(reaction_count_by_drop_id.get(normalized_drop_id) or 0),
            "user_reaction": user_reaction,
        }

    async def _build_drop_interaction_payload(self, username: str, drop_id: str, *, drop_doc: dict | None = None) -> dict:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = drop_doc or await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)

        normalized_drop = self._normalize_drop_doc(drop)
        reaction_summary = await self.get_drop_reaction_summary(username_key, normalized_drop_id)
        is_liked = await self.is_drop_liked(username_key, normalized_drop_id)
        is_saved = await self.is_drop_saved(username_key, normalized_drop_id)

        return {
            "drop_id": normalized_drop_id,
            "likes": int(normalized_drop.get("likes") or 0),
            "like_count": int(normalized_drop.get("likes") or 0),
            "listens_n": int(normalized_drop.get("listens_n") or 0),
            "engagement": {
                "likes": int(normalized_drop.get("likes") or 0),
                "listens": int(normalized_drop.get("listens_n") or 0),
            },
            "is_liked": is_liked,
            "user_liked": is_liked,
            "is_saved": is_saved,
            "user_saved": is_saved,
            "top_reactions": reaction_summary.get("top_reactions") or [],
            "reaction_count": int(reaction_summary.get("reaction_count") or 0),
            "user_reaction": reaction_summary.get("user_reaction"),
        }

    async def is_drop_liked(self, username: str, drop_id: str) -> bool:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if not username_key or not normalized_drop_id:
            return False

        if self.likes_collection is not None:
            row = await self.likes_collection.find_one({"username": username_key, "drop_id": normalized_drop_id})
            return bool(row)
        return (username_key, normalized_drop_id) in self._memory_likes

    async def set_like_state(
        self,
        username: str,
        drop_id: str,
        *,
        should_like: bool,
        viewer_latitude: float | None = None,
        viewer_longitude: float | None = None,
        viewer_radius_meters: int | None = None,
    ) -> dict:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.feed_collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)
        self._enforce_drop_within_viewer_radius(
            actor_username=username_key,
            drop=drop,
            viewer_latitude=viewer_latitude,
            viewer_longitude=viewer_longitude,
            viewer_radius_meters=viewer_radius_meters,
        )

        owner_username = self._normalize_username(
            drop.get("username")
            or ((drop.get("user") or {}).get("username") if isinstance(drop.get("user"), dict) else "")
        )
        if await self._is_blocking(username_key, owner_username) or await self._is_blocking(owner_username, username_key):
            raise AppError("Unable to like this drop", "blocked-user", 403)

        existing_like = await self.is_drop_liked(username_key, normalized_drop_id)
        if should_like == existing_like:
            return await self._build_drop_interaction_payload(
                username_key,
                normalized_drop_id,
                drop_doc=drop,
            )

        now_iso = datetime.now(timezone.utc).isoformat()
        memory_key = (username_key, normalized_drop_id)
        likes_delta = 1 if should_like else -1

        if should_like:
            if self.likes_collection is not None:
                await self.likes_collection.update_one(
                    {"username": username_key, "drop_id": normalized_drop_id},
                    {"$set": {"created_at": now_iso}},
                    upsert=True,
                )
            else:
                self._memory_likes[memory_key] = {
                    "username": username_key,
                    "drop_id": normalized_drop_id,
                    "created_at": now_iso,
                }
        else:
            if self.likes_collection is not None:
                await self.likes_collection.delete_one({"username": username_key, "drop_id": normalized_drop_id})
            else:
                self._memory_likes.pop(memory_key, None)

        await self.feed_collection.update_one(
            self._drop_id_match(normalized_drop_id),
            {
                "$inc": {
                    "likes": likes_delta,
                    "engagement.likes": likes_delta,
                }
            },
        )

        updated = await self._find_drop_by_id(normalized_drop_id)
        return await self._build_drop_interaction_payload(
            username_key,
            normalized_drop_id,
            drop_doc=updated or drop,
        )

    async def set_saved_state(
        self,
        username: str,
        drop_id: str,
        *,
        should_save: bool,
        viewer_latitude: float | None = None,
        viewer_longitude: float | None = None,
        viewer_radius_meters: int | None = None,
    ) -> dict:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)
        self._enforce_drop_within_viewer_radius(
            actor_username=username_key,
            drop=drop,
            viewer_latitude=viewer_latitude,
            viewer_longitude=viewer_longitude,
            viewer_radius_meters=viewer_radius_meters,
        )

        owner_username = self._normalize_username(
            drop.get("username")
            or ((drop.get("user") or {}).get("username") if isinstance(drop.get("user"), dict) else "")
        )
        if await self._is_blocking(username_key, owner_username) or await self._is_blocking(owner_username, username_key):
            raise AppError("Unable to save this drop", "blocked-user", 403)

        now_iso = datetime.now(timezone.utc).isoformat()
        memory_key = (username_key, normalized_drop_id)

        if should_save:
            if self.saved_collection is not None:
                await self.saved_collection.update_one(
                    {"username": username_key, "drop_id": normalized_drop_id},
                    {"$set": {"saved_at": now_iso}},
                    upsert=True,
                )
            else:
                self._memory_saved[memory_key] = {
                    "username": username_key,
                    "drop_id": normalized_drop_id,
                    "saved_at": now_iso,
                }
        else:
            if self.saved_collection is not None:
                await self.saved_collection.delete_one({"username": username_key, "drop_id": normalized_drop_id})
            else:
                self._memory_saved.pop(memory_key, None)

        if should_save and self.notification_service is not None:
            try:
                await self.notification_service.emit_drop_saved(
                    recipient_user_id=owner_username,
                    actor_user_id=username_key,
                    drop_id=normalized_drop_id,
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("notifications.drop_saved_failed", extra={"error": str(exc)})

        return await self._build_drop_interaction_payload(
            username_key,
            normalized_drop_id,
            drop_doc=drop,
        )

    async def is_drop_saved(self, username: str, drop_id: str) -> bool:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if self.saved_collection is not None:
            row = await self.saved_collection.find_one({"username": username_key, "drop_id": normalized_drop_id})
            return bool(row)
        return (username_key, normalized_drop_id) in self._memory_saved

    async def list_saved_drops(self, username: str, *, cursor: str | None, limit: int) -> dict:
        username_key = self._normalize_username(username)
        offset, resolved_limit = self._resolve_cursor_limit(cursor, limit)
        hidden_drop_ids = await self.get_hidden_drop_ids_for_viewer(username_key)

        saved_rows: list[dict]
        if self.saved_collection is not None:
            saved_rows = (
                await self.saved_collection.find({"username": username_key})
                .sort([("saved_at", -1)])
                .skip(offset)
                .limit(resolved_limit)
                .to_list(length=resolved_limit)
            )
        else:
            values = [
                row
                for row in self._memory_saved.values()
                if row.get("username") == username_key
            ]
            values.sort(key=lambda row: row.get("saved_at", ""), reverse=True)
            saved_rows = values[offset : offset + resolved_limit]

        liked_drop_ids = await self.get_liked_drop_ids_for_viewer(
            username_key,
            [str(row.get("drop_id") or "") for row in saved_rows],
        )
        saved_drop_ids = [
            str(row.get("drop_id") or "").strip()
            for row in saved_rows
            if str(row.get("drop_id") or "").strip()
        ]
        saved_drop_ids = [drop_id for drop_id in saved_drop_ids if drop_id not in hidden_drop_ids]
        saved_drop_ids = list(dict.fromkeys(saved_drop_ids))
        saved_drop_id_set = set(saved_drop_ids)
        saved_drop_ids_for_viewer = await self.get_saved_drop_ids_for_viewer(username_key, saved_drop_ids)
        reaction_by_drop_id = await self.get_reaction_map_for_viewer(username_key, saved_drop_ids)
        top_reactions_by_drop_id, reaction_count_by_drop_id = await self.get_top_reactions_for_drop_ids(saved_drop_ids)
        saved_drop_docs_by_id: dict[str, dict] = {}
        if self.feed_collection is not None and saved_drop_ids:
            saved_query = self._drop_ids_match(saved_drop_ids)
            if saved_query:
                saved_docs = await self.feed_collection.find(
                    saved_query,
                    projection=self._feed_projection(),
                ).to_list(length=max(len(saved_drop_ids), 1) * 2)
                for doc in saved_docs:
                    normalized_doc_id = str(doc.get("_id") or "").strip()
                    if normalized_doc_id and normalized_doc_id not in saved_drop_docs_by_id:
                        saved_drop_docs_by_id[normalized_doc_id] = doc

        items: list[dict] = []
        for row in saved_rows:
            drop_id = str(row.get("drop_id") or "").strip()
            if not drop_id or drop_id not in saved_drop_id_set:
                continue
            drop = saved_drop_docs_by_id.get(drop_id) if saved_drop_docs_by_id else await self._find_drop_by_id(drop_id)
            if not drop:
                continue
            payload = self._normalize_drop_doc(
                drop,
                liked_drop_ids=liked_drop_ids,
                saved_drop_ids=saved_drop_ids_for_viewer,
                reaction_by_drop_id=reaction_by_drop_id,
                top_reactions_by_drop_id=top_reactions_by_drop_id,
                reaction_count_by_drop_id=reaction_count_by_drop_id,
            )
            payload["saved_at"] = row.get("saved_at")
            payload["is_saved"] = True
            payload["user_saved"] = True
            items.append(payload)

        next_cursor = str(offset + len(saved_rows)) if len(saved_rows) == resolved_limit else None
        return {
            "items": items,
            "next_cursor": next_cursor,
        }

    async def set_pinned_state(self, username: str, drop_id: str, *, should_pin: bool) -> dict:
        username_key = self._normalize_username(username)
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        drop = await self._find_drop_by_id(normalized_drop_id)
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)

        owner_username = self._normalize_username(
            drop.get("username")
            or ((drop.get("user") or {}).get("username") if isinstance(drop.get("user"), dict) else "")
        )
        if owner_username != username_key:
            raise AppError("You can only pin your own drops", "not-drop-owner", 403)

        now_iso = datetime.now(timezone.utc).isoformat()
        memory_key = (username_key, normalized_drop_id)

        if should_pin:
            if self.pinned_collection is not None:
                await self.pinned_collection.delete_many(
                    {
                        "username": username_key,
                        "drop_id": {"$ne": normalized_drop_id},
                    }
                )
                await self.pinned_collection.update_one(
                    {"username": username_key, "drop_id": normalized_drop_id},
                    {"$set": {"created_at": now_iso}},
                    upsert=True,
                )
            else:
                self._memory_pinned = {
                    key: value
                    for key, value in self._memory_pinned.items()
                    if key[0] != username_key or key[1] == normalized_drop_id
                }
                self._memory_pinned[memory_key] = {
                    "username": username_key,
                    "drop_id": normalized_drop_id,
                    "created_at": now_iso,
                }
        else:
            if self.pinned_collection is not None:
                await self.pinned_collection.delete_many({"username": username_key})
            else:
                self._memory_pinned = {
                    key: value
                    for key, value in self._memory_pinned.items()
                    if key[0] != username_key
                }

        is_pinned = False
        if self.pinned_collection is not None:
            is_pinned = bool(await self.pinned_collection.find_one({"username": username_key, "drop_id": normalized_drop_id}))
        else:
            is_pinned = memory_key in self._memory_pinned

        return {
            "drop_id": normalized_drop_id,
            "is_pinned": is_pinned,
        }

    async def activity_map(self, target_username: str, viewer_username: str | None) -> dict:
        await self._ensure_can_view_content(target_username, viewer_username)
        if self.feed_collection is None:
            return {"hotspots": []}

        username_key = self._normalize_username(target_username)
        query = {
            "$or": [
                {"username": username_key},
                {"user.username": username_key},
            ]
        }
        docs = await self.feed_collection.find(query, projection={"location.coordinates": 1}).limit(1200).to_list(length=1200)

        clusters: dict[str, dict[str, float | int]] = {}
        for doc in docs:
            coordinates = (doc.get("location") or {}).get("coordinates") if isinstance(doc, dict) else None
            if not isinstance(coordinates, list) or len(coordinates) != 2:
                continue
            lng = coordinates[0]
            lat = coordinates[1]
            if not (isfinite(lat) and isfinite(lng)):
                continue

            lat_bucket = round(float(lat), 3)
            lng_bucket = round(float(lng), 3)
            key = f"{lat_bucket}:{lng_bucket}"

            cluster = clusters.get(key)
            if cluster is None:
                clusters[key] = {
                    "lat_sum": float(lat),
                    "lng_sum": float(lng),
                    "count": 1,
                }
            else:
                cluster["lat_sum"] = float(cluster["lat_sum"]) + float(lat)
                cluster["lng_sum"] = float(cluster["lng_sum"]) + float(lng)
                cluster["count"] = int(cluster["count"]) + 1

        hotspots = []
        sorted_clusters = sorted(clusters.items(), key=lambda item: int(item[1]["count"]), reverse=True)[:80]
        for key, cluster in sorted_clusters:
            count = int(cluster["count"])
            latitude = float(cluster["lat_sum"]) / count
            longitude = float(cluster["lng_sum"]) / count
            radius = min(320, max(70, 48 + (count * 14)))
            hotspots.append(
                {
                    "id": key,
                    "latitude": latitude,
                    "longitude": longitude,
                    "radius": radius,
                    "count": count,
                }
            )

        return {
            "hotspots": hotspots,
        }

    async def _list_relation_rows(self, collection, memory_set: set[tuple[str, str]], *, first_field: str, first_value: str, second_field: str, cursor: str | None, limit: int) -> tuple[list[dict], str | None]:
        first_key = self._normalize_username(first_value)
        offset, resolved_limit = self._resolve_cursor_limit(cursor, limit)

        if collection is not None:
            rows = (
                await collection.find({first_field: first_key})
                .sort([("created_at", -1)])
                .skip(offset)
                .limit(resolved_limit)
                .to_list(length=resolved_limit)
            )
            next_cursor = str(offset + len(rows)) if len(rows) == resolved_limit else None
            return rows, next_cursor

        values = [
            {
                first_field: pair[0],
                second_field: pair[1],
                "created_at": "",
            }
            for pair in memory_set
            if pair[0] == first_key
        ]
        values.sort(key=lambda row: row.get("created_at", ""), reverse=True)
        rows = values[offset : offset + resolved_limit]
        next_cursor = str(offset + len(rows)) if len(rows) == resolved_limit else None
        return rows, next_cursor

    async def list_blocked_users(self, username: str, *, cursor: str | None, limit: int) -> dict:
        rows, next_cursor = await self._list_relation_rows(
            self.blocks_collection,
            self._memory_blocks,
            first_field="blocker",
            first_value=username,
            second_field="blocked",
            cursor=cursor,
            limit=limit,
        )

        items = []
        for row in rows:
            target_username = self._normalize_username(row.get("blocked") or "")
            if not target_username:
                continue
            user = await self.user_repository.get_by_username(target_username)
            if not user:
                continue
            items.append(
                {
                    "username": target_username,
                    "display_name": (user.get("full_name") or "").strip() or target_username,
                    "emoji": user.get("emoji") or user.get("avatar_emoji") or self._default_emoji(target_username),
                    "avatar_url": user.get("avatar_url"),
                    "blocked_at": self._coerce_iso(row.get("created_at")),
                }
            )

        return {
            "items": items,
            "next_cursor": next_cursor,
        }

    async def list_muted_users(self, username: str, *, cursor: str | None, limit: int) -> dict:
        rows, next_cursor = await self._list_relation_rows(
            self.mutes_collection,
            self._memory_mutes,
            first_field="muter",
            first_value=username,
            second_field="muted",
            cursor=cursor,
            limit=limit,
        )

        items = []
        for row in rows:
            target_username = self._normalize_username(row.get("muted") or "")
            if not target_username:
                continue
            user = await self.user_repository.get_by_username(target_username)
            if not user:
                continue
            items.append(
                {
                    "username": target_username,
                    "display_name": (user.get("full_name") or "").strip() or target_username,
                    "emoji": user.get("emoji") or user.get("avatar_emoji") or self._default_emoji(target_username),
                    "avatar_url": user.get("avatar_url"),
                    "muted_at": self._coerce_iso(row.get("created_at")),
                }
            )

        return {
            "items": items,
            "next_cursor": next_cursor,
        }

    async def get_hidden_usernames_for_viewer(self, viewer_username: str) -> set[str]:
        viewer_key = self._normalize_username(viewer_username)
        if not viewer_key:
            return set()

        hidden: set[str] = set()

        if self.blocks_collection is not None:
            blocked_rows = await self.blocks_collection.find({"blocker": viewer_key}, projection={"blocked": 1}).to_list(length=1000)
            hidden.update(
                [self._normalize_username(row.get("blocked") or "") for row in blocked_rows if row.get("blocked")]
            )

            blockers = await self.blocks_collection.find({"blocked": viewer_key}, projection={"blocker": 1}).to_list(length=1000)
            hidden.update(
                [self._normalize_username(row.get("blocker") or "") for row in blockers if row.get("blocker")]
            )
        else:
            for blocker, blocked in self._memory_blocks:
                if blocker == viewer_key:
                    hidden.add(blocked)
                if blocked == viewer_key:
                    hidden.add(blocker)

        if self.mutes_collection is not None:
            muted_rows = await self.mutes_collection.find({"muter": viewer_key}, projection={"muted": 1}).to_list(length=1000)
            hidden.update([self._normalize_username(row.get("muted") or "") for row in muted_rows if row.get("muted")])
        else:
            for muter, muted in self._memory_mutes:
                if muter == viewer_key:
                    hidden.add(muted)

        hidden.discard(viewer_key)
        return {value for value in hidden if value}

    async def cleanup_user_data(self, username: str) -> None:
        username_key = self._normalize_username(username)

        if self.follows_collection is not None:
            await self.follows_collection.delete_many({"$or": [{"follower": username_key}, {"followee": username_key}]})
        else:
            self._memory_follows = {
                pair
                for pair in self._memory_follows
                if pair[0] != username_key and pair[1] != username_key
            }

        if self.blocks_collection is not None:
            await self.blocks_collection.delete_many({"$or": [{"blocker": username_key}, {"blocked": username_key}]})
        else:
            self._memory_blocks = {
                pair
                for pair in self._memory_blocks
                if pair[0] != username_key and pair[1] != username_key
            }

        if self.mutes_collection is not None:
            await self.mutes_collection.delete_many({"$or": [{"muter": username_key}, {"muted": username_key}]})
        else:
            self._memory_mutes = {
                pair
                for pair in self._memory_mutes
                if pair[0] != username_key and pair[1] != username_key
            }

        if self.saved_collection is not None:
            await self.saved_collection.delete_many({"username": username_key})
        else:
            self._memory_saved = {
                key: value
                for key, value in self._memory_saved.items()
                if key[0] != username_key
            }

        if self.pinned_collection is not None:
            await self.pinned_collection.delete_many({"username": username_key})
        else:
            self._memory_pinned = {
                key: value
                for key, value in self._memory_pinned.items()
                if key[0] != username_key
            }

        if self.likes_collection is not None:
            await self.likes_collection.delete_many({"username": username_key})
        else:
            self._memory_likes = {
                key: value
                for key, value in self._memory_likes.items()
                if key[0] != username_key
            }

        if self.reactions_collection is not None:
            await self.reactions_collection.delete_many({"username": username_key})
        else:
            self._memory_reactions = {
                key: value
                for key, value in self._memory_reactions.items()
                if key[0] != username_key
            }

        if self.hidden_drops_collection is not None:
            await self.hidden_drops_collection.delete_many({"username": username_key})
        else:
            self._memory_hidden_drops = {
                pair
                for pair in self._memory_hidden_drops
                if pair[0] != username_key
            }

        if self.reports_collection is not None:
            await self.reports_collection.delete_many(
                {
                    "$or": [
                        {"reporter": username_key},
                        {"reported": username_key},
                        {"reporter_user_id": username_key},
                        {"target_user_id": username_key},
                    ]
                }
            )
        else:
            self._memory_reports = [
                report
                for report in self._memory_reports
                if report.get("reporter") != username_key
                and report.get("reported") != username_key
                and report.get("reporter_user_id") != username_key
                and report.get("target_user_id") != username_key
            ]

        if self.feed_collection is not None:
            await self.feed_collection.delete_many(
                {
                    "$or": [
                        {"username": username_key},
                        {"user.username": username_key},
                    ]
                }
            )
