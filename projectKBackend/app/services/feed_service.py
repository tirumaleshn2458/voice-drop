from __future__ import annotations

import base64
import json
from datetime import datetime, timezone
from math import atan2, cos, isfinite, radians, sin, sqrt
from typing import Any

from motor.motor_asyncio import AsyncIOMotorCollection
from pymongo import ReturnDocument

from app.core.errors import AppError
from app.schemas.feed import CreateVoiceDropRequest, HotspotBoundsRequest, NearbyDropsRequest

try:
    from bson import ObjectId
except Exception:  # pragma: no cover
    ObjectId = None


class FeedService:
    def __init__(
        self,
        collection: AsyncIOMotorCollection | None = None,
        logger: Any = None,
        profile_service: Any = None,
        notification_service: Any = None,
        nearby_activity_digest_service: Any = None,
        audio_url_resolver: Any = None,
    ) -> None:
        self.collection = collection
        self.logger = logger
        self.profile_service = profile_service
        self.notification_service = notification_service
        self.nearby_activity_digest_service = nearby_activity_digest_service
        self.audio_url_resolver = audio_url_resolver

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
                        "feed.audio_url.resolve_failed",
                        extra={"error": str(exc), "audio_object_key": object_key},
                    )

        if object_key and not legacy_audio_url:
            return f"/api/uploads/local/{object_key}"
        return legacy_audio_url

    def _normalize_waveform_peaks(self, value: Any, *, max_points: int = 256) -> list[int]:
        if not isinstance(value, list):
            return []

        normalized: list[int] = []
        safe_max_points = max(0, int(max_points))
        for peak in value[:safe_max_points]:
            try:
                parsed = int(peak)
            except (TypeError, ValueError):
                continue

            if parsed < 0:
                parsed = 0
            if parsed > 100:
                parsed = 100
            normalized.append(parsed)

        return normalized

    def _normalize_drop_doc(
        self,
        doc: dict,
        fallback_latitude: float,
        fallback_longitude: float,
        *,
        liked_drop_ids: set[str] | None = None,
        saved_drop_ids: set[str] | None = None,
        reaction_by_drop_id: dict[str, str] | None = None,
        top_reactions_by_drop_id: dict[str, list[dict]] | None = None,
        reaction_count_by_drop_id: dict[str, int] | None = None,
    ) -> dict:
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

        normalized = {
            "_id": normalized_drop_id,
            "title": doc.get("title", ""),
            "note_title": doc.get("note_title", ""),
            "text": {"caption": ((doc.get("text") or {}).get("caption") if isinstance(doc.get("text"), dict) else "")},
            "user": {
                "username": ((doc.get("user") or {}).get("username") if isinstance(doc.get("user"), dict) else ""),
                "avatar_emoji": (
                    (doc.get("user") or {}).get("avatar_emoji") if isinstance(doc.get("user"), dict) else ""
                ),
            },
            "username": doc.get("username", ""),
            "avatar_emoji": doc.get("avatar_emoji", ""),
            "engagement": {
                "listens": listens,
                "likes": likes,
            },
            "likes": likes,
            "like_count": likes,
            "listens_n": listens,
            "location": doc.get("location")
            or {"type": "Point", "coordinates": [fallback_longitude, fallback_latitude]},
            "audio_object_key": audio_object_key,
            "audio_url": audio_url,
            "duration_seconds": doc.get("duration_seconds"),
            "waveform_peaks": self._normalize_waveform_peaks(doc.get("waveform_peaks"), max_points=64),
            "is_liked": is_liked,
            "user_liked": is_liked,
            "is_saved": is_saved,
            "user_saved": is_saved,
            "user_reaction": user_reaction,
            "top_reactions": top_reactions[:5],
            "reaction_count": max(0, reaction_count),
        }

        created_at = doc.get("created_at")
        if isinstance(created_at, datetime):
            normalized["created_at"] = created_at.astimezone(timezone.utc).isoformat()
        elif isinstance(created_at, str):
            normalized["created_at"] = created_at

        if not normalized["username"] and normalized["user"]["username"]:
            normalized["username"] = normalized["user"]["username"]
        if not normalized["user"]["username"] and normalized["username"]:
            normalized["user"]["username"] = normalized["username"]
        if not normalized["avatar_emoji"] and normalized["user"]["avatar_emoji"]:
            normalized["avatar_emoji"] = normalized["user"]["avatar_emoji"]
        if not normalized["user"]["avatar_emoji"] and normalized["avatar_emoji"]:
            normalized["user"]["avatar_emoji"] = normalized["avatar_emoji"]

        return normalized

    def _drop_id_match(self, drop_id: str) -> dict:
        candidates = [{"_id": drop_id}]
        if ObjectId is not None:
            try:
                if ObjectId.is_valid(drop_id):
                    candidates.append({"_id": ObjectId(drop_id)})
            except Exception:
                pass
        return {"$or": candidates}

    def _drop_id_values(self, drop_ids: set[str] | list[str]) -> list[Any]:
        values: list[Any] = []
        seen: set[str] = set()
        normalized_drop_ids = sorted({
            str(raw_drop_id or "").strip()
            for raw_drop_id in (drop_ids or [])
            if str(raw_drop_id or "").strip()
        })
        for raw_drop_id in normalized_drop_ids:
            drop_id = str(raw_drop_id or "").strip()
            if not drop_id or drop_id in seen:
                continue
            seen.add(drop_id)
            values.append(drop_id)
            if ObjectId is not None:
                try:
                    if ObjectId.is_valid(drop_id):
                        values.append(ObjectId(drop_id))
                except Exception:
                    pass
        return values

    def _build_visible_nearby_query(
        self,
        base_query: dict,
        *,
        hidden_usernames: set[str] | None = None,
        hidden_drop_ids: set[str] | None = None,
    ) -> dict:
        clauses: list[dict] = [base_query]
        hidden_ids = self._drop_id_values(hidden_drop_ids or set())
        if hidden_ids:
            clauses.append({"_id": {"$nin": hidden_ids}})

        normalized_usernames = sorted({
            str(username or "").strip().lower()
            for username in (hidden_usernames or set())
            if str(username or "").strip()
        })
        if normalized_usernames:
            # Feed documents may contain the owner in either the legacy
            # top-level field or the normalized nested user object.
            clauses.extend([
                {"username": {"$nin": normalized_usernames}},
                {"user.username": {"$nin": normalized_usernames}},
            ])

        return base_query if len(clauses) == 1 else {"$and": clauses}

    def _build_engagement_payload(self, *, drop_id: str, likes: int, listens: int) -> dict:
        normalized_likes = max(0, int(likes or 0))
        normalized_listens = max(0, int(listens or 0))
        return {
            "drop_id": drop_id,
            "likes": normalized_likes,
            "like_count": normalized_likes,
            "listens_n": normalized_listens,
            "engagement": {
                "likes": normalized_likes,
                "listens": normalized_listens,
            },
        }

    def _normalize_cursor_datetime(self, value: Any) -> datetime | None:
        if isinstance(value, datetime):
            normalized = value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)
            return normalized.replace(tzinfo=None)

        if isinstance(value, str):
            candidate = value.strip()
            if not candidate:
                return None
            try:
                parsed = datetime.fromisoformat(candidate.replace("Z", "+00:00"))
            except ValueError:
                return None

            normalized = parsed.astimezone(timezone.utc) if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
            return normalized.replace(tzinfo=None)

        return None

    def _encode_nearby_cursor(self, created_at: Any, raw_id: Any) -> str | None:
        normalized_created_at = self._normalize_cursor_datetime(created_at)
        if normalized_created_at is None or raw_id is None:
            return None

        id_is_oid = bool(ObjectId is not None and isinstance(raw_id, ObjectId))
        payload = {
            "v": 2,
            "created_at": normalized_created_at.replace(tzinfo=timezone.utc).isoformat(),
            "id": str(raw_id),
            "id_is_oid": id_is_oid,
        }
        encoded = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("utf-8")
        return f"k2.{encoded.rstrip('=')}"

    def _decode_nearby_cursor(self, cursor: str | None) -> dict | None:
        cursor_text = str(cursor or "").strip()
        if not cursor_text:
            return None

        payload: dict[str, Any] | None = None
        if cursor_text.startswith("k2."):
            encoded = cursor_text[3:]
            if encoded:
                padding = "=" * (-len(encoded) % 4)
                try:
                    decoded = base64.urlsafe_b64decode(f"{encoded}{padding}".encode("utf-8")).decode("utf-8")
                    parsed = json.loads(decoded)
                    if isinstance(parsed, dict):
                        payload = parsed
                except Exception:
                    payload = None
        elif cursor_text.startswith("{"):
            try:
                parsed = json.loads(cursor_text)
                if isinstance(parsed, dict):
                    payload = parsed
            except Exception:
                payload = None

        if isinstance(payload, dict):
            normalized_created_at = self._normalize_cursor_datetime(payload.get("created_at"))
            raw_id = str(payload.get("id") or "").strip()
            if normalized_created_at is not None and raw_id:
                id_is_oid_value = payload.get("id_is_oid")
                id_is_oid = bool(id_is_oid_value) if id_is_oid_value is not None else None
                if id_is_oid and ObjectId is not None:
                    try:
                        if ObjectId.is_valid(raw_id):
                            return {
                                "mode": "keyset",
                                "created_at": normalized_created_at,
                                "raw_id": ObjectId(raw_id),
                            }
                    except Exception:
                        pass
                if id_is_oid is None and ObjectId is not None:
                    try:
                        if ObjectId.is_valid(raw_id):
                            return {
                                "mode": "keyset",
                                "created_at": normalized_created_at,
                                "raw_id": ObjectId(raw_id),
                            }
                    except Exception:
                        pass
                return {
                    "mode": "keyset",
                    "created_at": normalized_created_at,
                    "raw_id": raw_id,
                }

        try:
            offset = int(cursor_text)
            if offset >= 0:
                return {
                    "mode": "legacy-offset",
                    "offset": offset,
                }
        except ValueError:
            pass

        return None

    def _build_nearby_keyset_query(self, base_query: dict, created_at: datetime, raw_id: Any) -> dict:
        return {
            "$and": [
                base_query,
                {
                    "$or": [
                        {"created_at": {"$lt": created_at}},
                        {"created_at": created_at, "_id": {"$lt": raw_id}},
                    ]
                },
            ]
        }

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

    @staticmethod
    def _resolve_drop_owner_username(drop: dict | None) -> str:
        if not isinstance(drop, dict):
            return ""
        return (
            str(
                drop.get("username")
                or ((drop.get("user") or {}).get("username") if isinstance(drop.get("user"), dict) else "")
                or ""
            )
            .strip()
            .lower()
        )

    def _enforce_drop_within_viewer_radius(
        self,
        *,
        actor_username: str | None,
        drop: dict,
        viewer_latitude: float | None,
        viewer_longitude: float | None,
        viewer_radius_meters: int | None,
    ) -> None:
        actor_key = str(actor_username or "").strip().lower()
        owner_key = self._resolve_drop_owner_username(drop)
        if actor_key and owner_key and actor_key == owner_key:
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

    async def retrieve_drop_hotspots(self, request: HotspotBoundsRequest, actor_username: str | None = None) -> dict:
        if self.collection is None:
            return {
                "hotspots": [],
            }

        north = max(request.northEast.lat, request.southWest.lat)
        south = min(request.northEast.lat, request.southWest.lat)
        east = max(request.northEast.lng, request.southWest.lng)
        west = min(request.northEast.lng, request.southWest.lng)

        query = {
            "location": {
                "$geoWithin": {
                    "$box": [
                        [west, south],
                        [east, north],
                    ]
                }
            }
        }

        try:
            projection = {"_id": 1, "location.coordinates": 1, "username": 1, "user.username": 1}
            docs = await self.collection.find(query, projection=projection).limit(1500).to_list(length=1500)
        except Exception as exc:
            if self.logger:
                self.logger.warning("feed.hotspots.query_failed", extra={"error": str(exc)})
            return {
                "hotspots": [],
            }

        hidden_usernames: set[str] = set()
        hidden_drop_ids: set[str] = set()
        if actor_username and self.profile_service is not None:
            try:
                hidden_usernames = await self.profile_service.get_hidden_usernames_for_viewer(actor_username)
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.hotspots.hidden_users_failed", extra={"error": str(exc)})
            try:
                hidden_drop_ids = await self.profile_service.get_hidden_drop_ids_for_viewer(actor_username)
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.hotspots.hidden_drops_failed", extra={"error": str(exc)})

        clusters: dict[str, dict[str, float | int]] = {}
        for doc in docs:
            drop_id = str(doc.get("_id") or "").strip()
            if hidden_drop_ids and drop_id and drop_id in hidden_drop_ids:
                continue

            doc_username = (
                doc.get("username")
                or ((doc.get("user") or {}).get("username") if isinstance(doc.get("user"), dict) else "")
                or ""
            ).strip().lower()
            if hidden_usernames and doc_username in hidden_usernames:
                continue

            coordinates = (doc.get("location") or {}).get("coordinates") if isinstance(doc, dict) else None
            if not isinstance(coordinates, list) or len(coordinates) != 2:
                continue

            lng = coordinates[0]
            lat = coordinates[1]
            if not (isfinite(lat) and isfinite(lng)):
                continue

            lat_bucket = round(lat, 3)
            lng_bucket = round(lng, 3)
            key = f"{lat_bucket}:{lng_bucket}"

            cluster = clusters.get(key)
            if cluster is None:
                clusters[key] = {"lat_sum": lat, "lng_sum": lng, "count": 1}
            else:
                cluster["lat_sum"] = float(cluster["lat_sum"]) + lat
                cluster["lng_sum"] = float(cluster["lng_sum"]) + lng
                cluster["count"] = int(cluster["count"]) + 1

        hotspots = []
        sorted_clusters = sorted(clusters.items(), key=lambda item: int(item[1]["count"]), reverse=True)[:80]
        for key, cluster in sorted_clusters:
            count = int(cluster["count"])
            latitude = float(cluster["lat_sum"]) / count
            longitude = float(cluster["lng_sum"]) / count
            radius = min(350, max(60, 40 + (count * 12)))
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

    async def retrieve_nearby_drops(self, request: NearbyDropsRequest, actor_username: str | None = None) -> dict:
        request_mode = str(request.mode or "full_refresh").strip().lower() or "full_refresh"
        if self.collection is None:
            response = {
                "mode": request_mode,
                "drops": [],
                "next_cursor": None,
                "appended_count": 0,
                "has_new_drops": False,
                "fetched_regions": [],
            }
            if request_mode in {"full_refresh", "hard_refresh"} and not request.cursor:
                response["total_count"] = 0
            return response

        radius_radians = request.radius / 6378137.0
        base_query = {
            "location": {
                "$geoWithin": {
                    "$centerSphere": [
                        [request.longitude, request.latitude],
                        radius_radians,
                    ]
                }
            }
        }

        cursor_state = self._decode_nearby_cursor(request.cursor)
        keyset_created_at: datetime | None = None
        keyset_raw_id: Any = None
        legacy_offset_base: int | None = None
        if isinstance(cursor_state, dict) and cursor_state.get("mode") == "keyset":
            keyset_created_at = cursor_state.get("created_at")
            keyset_raw_id = cursor_state.get("raw_id")
        elif isinstance(cursor_state, dict) and cursor_state.get("mode") == "legacy-offset":
            legacy_offset_base = max(0, int(cursor_state.get("offset") or 0))
        excluded_drop_ids = set(request.exclude_ids or [])
        projection = {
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
            "created_at": 1,
            "audio_object_key": 1,
            "audio_url": 1,
            "duration_seconds": 1,
            "waveform_peaks": 1,
        }

        hidden_usernames: set[str] = set()
        hidden_drop_ids: set[str] = set()
        if actor_username and self.profile_service is not None:
            try:
                hidden_usernames = await self.profile_service.get_hidden_usernames_for_viewer(actor_username)
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.hidden_users_failed", extra={"error": str(exc)})
            try:
                hidden_drop_ids = await self.profile_service.get_hidden_drop_ids_for_viewer(actor_username)
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.hidden_drops_failed", extra={"error": str(exc)})

        total_nearby_count: int | None = None
        if request_mode in {"full_refresh", "hard_refresh"} and not request.cursor:
            try:
                visible_count_query = self._build_visible_nearby_query(
                    base_query,
                    hidden_usernames=hidden_usernames,
                    hidden_drop_ids=hidden_drop_ids,
                )
                total_nearby_count = int(
                    await self.collection.count_documents(visible_count_query)
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.radius_count_failed", extra={"error": str(exc)})

        if request_mode == "full_refresh" and not request.cursor:
            print(
                "[Feed][AppOpen] radius_count="
                f"{total_nearby_count if total_nearby_count is not None else 'unavailable'} "
                f"radius_m={int(request.radius)} "
                f"lat={request.latitude:.6f} lng={request.longitude:.6f} "
                f"actor={actor_username or 'anonymous'}"
            )

        if request_mode == "bounds_delta":
            previous_bounds = request.previous_bounds
            new_bounds = request.new_bounds
            if (
                previous_bounds is None
                or new_bounds is None
                or previous_bounds.northEast is None
                or previous_bounds.southWest is None
                or new_bounds.northEast is None
                or new_bounds.southWest is None
            ):
                return {
                    "mode": request_mode,
                    "drops": [],
                    "next_cursor": None,
                    "appended_count": 0,
                    "has_new_drops": False,
                    "fetched_regions": [],
                }

            prev_north = max(previous_bounds.northEast.lat, previous_bounds.southWest.lat)
            prev_south = min(previous_bounds.northEast.lat, previous_bounds.southWest.lat)
            prev_east = max(previous_bounds.northEast.lng, previous_bounds.southWest.lng)
            prev_west = min(previous_bounds.northEast.lng, previous_bounds.southWest.lng)

            new_north = max(new_bounds.northEast.lat, new_bounds.southWest.lat)
            new_south = min(new_bounds.northEast.lat, new_bounds.southWest.lat)
            new_east = max(new_bounds.northEast.lng, new_bounds.southWest.lng)
            new_west = min(new_bounds.northEast.lng, new_bounds.southWest.lng)

            fetched_regions: list[str] = []
            region_queries: list[dict] = []

            def append_region(name: str, west: float, south: float, east: float, north: float) -> None:
                if north <= south or east <= west:
                    return
                fetched_regions.append(name)
                region_queries.append(
                    {
                        "location": {
                            "$geoWithin": {
                                "$box": [
                                    [west, south],
                                    [east, north],
                                ]
                            }
                        }
                    }
                )

            if new_north > prev_north:
                append_region("north", new_west, prev_north, new_east, new_north)
            if new_south < prev_south:
                append_region("south", new_west, new_south, new_east, prev_south)

            overlap_south = max(new_south, prev_south)
            overlap_north = min(new_north, prev_north)
            if overlap_north > overlap_south:
                if new_east > prev_east:
                    append_region("east", prev_east, overlap_south, new_east, overlap_north)
                if new_west < prev_west:
                    append_region("west", new_west, overlap_south, prev_west, overlap_north)

            if not region_queries:
                return {
                    "mode": request_mode,
                    "drops": [],
                    "next_cursor": None,
                    "appended_count": 0,
                    "has_new_drops": False,
                    "fetched_regions": [],
                }

            bounds_delta_query = {
                "$and": [
                    {"$or": region_queries},
                    base_query,
                ]
            }

            try:
                docs = (
                    await self.collection.find(bounds_delta_query, projection=projection)
                    .sort([("created_at", -1), ("_id", -1)])
                    .limit(min(max(request.limit * 5, request.limit + 4), 240))
                    .to_list(length=min(max(request.limit * 5, request.limit + 4), 240))
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.bounds_delta_query_failed", extra={"error": str(exc)})
                return {
                    "mode": request_mode,
                    "drops": [],
                    "next_cursor": None,
                    "appended_count": 0,
                    "has_new_drops": False,
                    "fetched_regions": [],
                }

            page_docs: list[dict] = []
            seen_doc_ids: set[str] = set()
            for doc in docs:
                doc_id = str(doc.get("_id") or "").strip()
                if not doc_id or doc_id in seen_doc_ids:
                    continue
                seen_doc_ids.add(doc_id)
                if excluded_drop_ids and doc_id in excluded_drop_ids:
                    continue
                if hidden_drop_ids and doc_id in hidden_drop_ids:
                    continue
                doc_username = (
                    doc.get("username")
                    or ((doc.get("user") or {}).get("username") if isinstance(doc.get("user"), dict) else "")
                    or ""
                ).strip().lower()
                if hidden_usernames and doc_username in hidden_usernames:
                    continue

                coordinates = (doc.get("location") or {}).get("coordinates") if isinstance(doc, dict) else None
                if not isinstance(coordinates, list) or len(coordinates) != 2:
                    continue
                doc_lng = float(coordinates[0])
                doc_lat = float(coordinates[1])
                if not (isfinite(doc_lat) and isfinite(doc_lng)):
                    continue

                distance_meters = self._distance_meters(
                    request.latitude,
                    request.longitude,
                    doc_lat,
                    doc_lng,
                )
                if not isfinite(distance_meters) or distance_meters > request.radius:
                    continue

                page_docs.append(doc)
                if len(page_docs) >= request.limit:
                    break

            liked_drop_ids: set[str] = set()
            saved_drop_ids: set[str] = set()
            reaction_by_drop_id: dict[str, str] = {}
            top_reactions_by_drop_id: dict[str, list[dict]] = {}
            reaction_count_by_drop_id: dict[str, int] = {}
            if actor_username and self.profile_service is not None:
                page_drop_ids = [str(doc.get("_id") or "") for doc in page_docs]
                try:
                    liked_drop_ids = await self.profile_service.get_liked_drop_ids_for_viewer(
                        actor_username,
                        page_drop_ids,
                    )
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("feed.nearby.likes_resolution_failed", extra={"error": str(exc)})
                try:
                    saved_drop_ids = await self.profile_service.get_saved_drop_ids_for_viewer(actor_username, page_drop_ids)
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("feed.nearby.saved_resolution_failed", extra={"error": str(exc)})
                try:
                    reaction_by_drop_id = await self.profile_service.get_reaction_map_for_viewer(actor_username, page_drop_ids)
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("feed.nearby.reaction_resolution_failed", extra={"error": str(exc)})
                try:
                    top_reactions_by_drop_id, reaction_count_by_drop_id = await self.profile_service.get_top_reactions_for_drop_ids(
                        page_drop_ids
                    )
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("feed.nearby.top_reactions_failed", extra={"error": str(exc)})

            drops = [
                self._normalize_drop_doc(
                    doc,
                    fallback_latitude=request.latitude,
                    fallback_longitude=request.longitude,
                    liked_drop_ids=liked_drop_ids,
                    saved_drop_ids=saved_drop_ids,
                    reaction_by_drop_id=reaction_by_drop_id,
                    top_reactions_by_drop_id=top_reactions_by_drop_id,
                    reaction_count_by_drop_id=reaction_count_by_drop_id,
                )
                for doc in page_docs
            ]

            return {
                "mode": request_mode,
                "drops": drops,
                "next_cursor": None,
                "appended_count": len(drops),
                "has_new_drops": len(drops) > 0,
                "fetched_regions": fetched_regions,
            }

        if request_mode in {"incremental_refresh", "upload_incremental"}:
            incremental_query: dict = base_query
            latest_loaded_drop_time = self._normalize_cursor_datetime(request.latest_loaded_drop_time)
            if latest_loaded_drop_time is not None:
                incremental_query = {
                    "$and": [
                        base_query,
                        {"created_at": {"$gt": latest_loaded_drop_time}},
                    ]
                }

            try:
                docs = (
                    await self.collection.find(incremental_query, projection=projection)
                    .sort([("created_at", -1), ("_id", -1)])
                    .limit(min(max(request.limit * 2, request.limit), 120))
                    .to_list(length=min(max(request.limit * 2, request.limit), 120))
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.incremental_query_failed", extra={"error": str(exc)})
                return {
                    "mode": request_mode,
                    "drops": [],
                    "next_cursor": None,
                    "appended_count": 0,
                    "has_new_drops": False,
                    "fetched_regions": [],
                }

            page_docs: list[dict] = []
            for doc in docs:
                doc_id = str(doc.get("_id") or "").strip()
                if excluded_drop_ids and doc_id in excluded_drop_ids:
                    continue
                if hidden_drop_ids and doc_id in hidden_drop_ids:
                    continue
                doc_username = (
                    doc.get("username")
                    or ((doc.get("user") or {}).get("username") if isinstance(doc.get("user"), dict) else "")
                    or ""
                ).strip().lower()
                if hidden_usernames and doc_username in hidden_usernames:
                    continue
                page_docs.append(doc)
                if len(page_docs) >= request.limit:
                    break

            liked_drop_ids: set[str] = set()
            saved_drop_ids: set[str] = set()
            reaction_by_drop_id: dict[str, str] = {}
            top_reactions_by_drop_id: dict[str, list[dict]] = {}
            reaction_count_by_drop_id: dict[str, int] = {}
            if actor_username and self.profile_service is not None:
                page_drop_ids = [str(doc.get("_id") or "") for doc in page_docs]
                try:
                    liked_drop_ids = await self.profile_service.get_liked_drop_ids_for_viewer(
                        actor_username,
                        page_drop_ids,
                    )
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("feed.nearby.likes_resolution_failed", extra={"error": str(exc)})
                try:
                    saved_drop_ids = await self.profile_service.get_saved_drop_ids_for_viewer(actor_username, page_drop_ids)
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("feed.nearby.saved_resolution_failed", extra={"error": str(exc)})
                try:
                    reaction_by_drop_id = await self.profile_service.get_reaction_map_for_viewer(actor_username, page_drop_ids)
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("feed.nearby.reaction_resolution_failed", extra={"error": str(exc)})
                try:
                    top_reactions_by_drop_id, reaction_count_by_drop_id = await self.profile_service.get_top_reactions_for_drop_ids(
                        page_drop_ids
                    )
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("feed.nearby.top_reactions_failed", extra={"error": str(exc)})

            drops = [
                self._normalize_drop_doc(
                    doc,
                    fallback_latitude=request.latitude,
                    fallback_longitude=request.longitude,
                    liked_drop_ids=liked_drop_ids,
                    saved_drop_ids=saved_drop_ids,
                    reaction_by_drop_id=reaction_by_drop_id,
                    top_reactions_by_drop_id=top_reactions_by_drop_id,
                    reaction_count_by_drop_id=reaction_count_by_drop_id,
                )
                for doc in page_docs
            ]

            if actor_username and self.nearby_activity_digest_service is not None:
                try:
                    await self.nearby_activity_digest_service.notify_from_nearby_fetch(
                        username=actor_username,
                        latitude=request.latitude,
                        longitude=request.longitude,
                        drops=drops,
                    )
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("notifications.nearby_digest_failed", extra={"error": str(exc)})

            return {
                "mode": request_mode,
                "drops": drops,
                "next_cursor": None,
                "appended_count": len(drops),
                "has_new_drops": len(drops) > 0,
                "fetched_regions": [],
            }

        try:
            fetch_batch_size = min(max(request.limit * 3, request.limit + 1), 120)
            docs: list[dict] = []
            collected: list[dict] = []
            source_docs_consumed = 0

            if isinstance(cursor_state, dict) and cursor_state.get("mode") == "legacy-offset":
                legacy_offset = int(cursor_state.get("offset") or 0)
                if legacy_offset > 0:
                    anchor_docs = (
                        await self.collection.find(base_query, projection={"_id": 1, "created_at": 1})
                        .sort([("created_at", -1), ("_id", -1)])
                        .skip(max(legacy_offset - 1, 0))
                        .limit(1)
                        .to_list(length=1)
                    )
                    if not anchor_docs:
                        return {
                            "mode": request_mode,
                            "drops": [],
                            "next_cursor": None,
                            "appended_count": 0,
                            "has_new_drops": False,
                            "fetched_regions": [],
                        }
                    anchor = anchor_docs[0]
                    keyset_created_at = self._normalize_cursor_datetime(anchor.get("created_at"))
                    keyset_raw_id = anchor.get("_id")

            has_more_source_docs = True
            while len(collected) < (request.limit + 1) and has_more_source_docs:
                query = base_query
                if keyset_created_at is not None and keyset_raw_id is not None:
                    query = self._build_nearby_keyset_query(base_query, keyset_created_at, keyset_raw_id)

                docs = (
                    await self.collection.find(query, projection=projection)
                    .sort([("created_at", -1), ("_id", -1)])
                    .limit(fetch_batch_size)
                    .to_list(length=fetch_batch_size)
                )
                if not docs:
                    break

                has_more_source_docs = len(docs) == fetch_batch_size
                last_doc = docs[-1]
                keyset_created_at = self._normalize_cursor_datetime(last_doc.get("created_at"))
                keyset_raw_id = last_doc.get("_id")
                for doc in docs:
                    source_docs_consumed += 1
                    doc_id = str(doc.get("_id") or "").strip()
                    if excluded_drop_ids and doc_id in excluded_drop_ids:
                        continue
                    if hidden_drop_ids and doc_id in hidden_drop_ids:
                        continue
                    doc_username = (
                        doc.get("username")
                        or ((doc.get("user") or {}).get("username") if isinstance(doc.get("user"), dict) else "")
                        or ""
                    ).strip().lower()
                    if hidden_usernames and doc_username in hidden_usernames:
                        continue
                    collected.append(doc)
                    if len(collected) >= (request.limit + 1):
                        break

                if keyset_created_at is None or keyset_raw_id is None:
                    break
        except Exception as exc:
            if self.logger:
                self.logger.warning("feed.nearby.query_failed", extra={"error": str(exc)})
            return {
                "mode": request_mode,
                "drops": [],
                "next_cursor": None,
                "appended_count": 0,
                "has_new_drops": False,
                "fetched_regions": [],
            }

        page_docs = collected[: request.limit]

        liked_drop_ids: set[str] = set()
        saved_drop_ids: set[str] = set()
        reaction_by_drop_id: dict[str, str] = {}
        top_reactions_by_drop_id: dict[str, list[dict]] = {}
        reaction_count_by_drop_id: dict[str, int] = {}
        if actor_username and self.profile_service is not None:
            page_drop_ids = [str(doc.get("_id") or "") for doc in page_docs]
            try:
                liked_drop_ids = await self.profile_service.get_liked_drop_ids_for_viewer(
                    actor_username,
                    page_drop_ids,
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.likes_resolution_failed", extra={"error": str(exc)})
            try:
                saved_drop_ids = await self.profile_service.get_saved_drop_ids_for_viewer(actor_username, page_drop_ids)
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.saved_resolution_failed", extra={"error": str(exc)})
            try:
                reaction_by_drop_id = await self.profile_service.get_reaction_map_for_viewer(actor_username, page_drop_ids)
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.reaction_resolution_failed", extra={"error": str(exc)})
            try:
                top_reactions_by_drop_id, reaction_count_by_drop_id = await self.profile_service.get_top_reactions_for_drop_ids(
                    page_drop_ids
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("feed.nearby.top_reactions_failed", extra={"error": str(exc)})

        drops = [
            self._normalize_drop_doc(
                doc,
                fallback_latitude=request.latitude,
                fallback_longitude=request.longitude,
                liked_drop_ids=liked_drop_ids,
                saved_drop_ids=saved_drop_ids,
                reaction_by_drop_id=reaction_by_drop_id,
                top_reactions_by_drop_id=top_reactions_by_drop_id,
                reaction_count_by_drop_id=reaction_count_by_drop_id,
            )
            for doc in page_docs
        ]

        next_cursor = None
        if len(collected) > request.limit and page_docs:
            anchor_doc = page_docs[-1]
            next_cursor = self._encode_nearby_cursor(anchor_doc.get("created_at"), anchor_doc.get("_id"))
            if next_cursor is None:
                for fallback_anchor_doc in reversed(page_docs[:-1]):
                    next_cursor = self._encode_nearby_cursor(
                        fallback_anchor_doc.get("created_at"),
                        fallback_anchor_doc.get("_id"),
                    )
                    if next_cursor:
                        break
            if next_cursor is None and source_docs_consumed > 0:
                can_fallback_to_offset = request.cursor is None or legacy_offset_base is not None
                if can_fallback_to_offset:
                    next_cursor = str(max(0, int(legacy_offset_base or 0)) + int(source_docs_consumed))

        if actor_username and self.nearby_activity_digest_service is not None:
            try:
                await self.nearby_activity_digest_service.notify_from_nearby_fetch(
                    username=actor_username,
                    latitude=request.latitude,
                    longitude=request.longitude,
                    drops=drops,
                )
            except Exception as exc:
                if self.logger:
                    self.logger.warning("notifications.nearby_digest_failed", extra={"error": str(exc)})

        response = {
            "mode": request_mode,
            "drops": drops,
            "next_cursor": next_cursor,
            "appended_count": len(drops),
            "has_new_drops": len(drops) > 0,
            "fetched_regions": [],
        }
        # Only first-page full/hard refreshes own the authoritative radius
        # total. Pagination and incremental responses intentionally omit it so
        # clients cannot replace the total with a page-sized or null value.
        if total_nearby_count is not None:
            response["total_count"] = total_nearby_count
        return response

    async def increment_listen(
        self,
        drop_id: str,
        actor_username: str | None = None,
        *,
        viewer_latitude: float | None = None,
        viewer_longitude: float | None = None,
        viewer_radius_meters: int | None = None,
    ) -> dict:
        normalized_drop_id = str(drop_id or "").strip()
        if not normalized_drop_id:
            raise AppError("Invalid drop", "invalid-drop-id", 400)

        if self.collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        drop = await self.collection.find_one(self._drop_id_match(normalized_drop_id))
        if not drop:
            raise AppError("Drop not found", "drop-not-found", 404)
        self._enforce_drop_within_viewer_radius(
            actor_username=actor_username,
            drop=drop,
            viewer_latitude=viewer_latitude,
            viewer_longitude=viewer_longitude,
            viewer_radius_meters=viewer_radius_meters,
        )

        updated = await self.collection.find_one_and_update(
            self._drop_id_match(normalized_drop_id),
            {
                "$inc": {
                    "listens_n": 1,
                    "engagement.listens": 1,
                }
            },
            projection={
                "_id": 1,
                "engagement.listens": 1,
                "engagement.likes": 1,
                "likes": 1,
                "listens_n": 1,
                "username": 1,
                "user.username": 1,
            },
            return_document=ReturnDocument.AFTER,
        )
        if not updated:
            raise AppError("Drop not found", "drop-not-found", 404)

        engagement = updated.get("engagement") if isinstance(updated.get("engagement"), dict) else {}
        likes = int(engagement.get("likes") or updated.get("likes") or 0)
        listens = int(engagement.get("listens") or updated.get("listens_n") or 0)
        if self.logger:
            self.logger.info(
                "feed.drop.listen_incremented",
                extra={"drop_id": normalized_drop_id, "username": actor_username or ""},
            )

        if self.notification_service is not None:
            owner_username = (
                str(updated.get("username") or "").strip().lower()
                or str(((updated.get("user") or {}).get("username") if isinstance(updated.get("user"), dict) else "")).strip().lower()
            )
            if owner_username:
                try:
                    await self.notification_service.emit_listen_milestones(
                        recipient_user_id=owner_username,
                        drop_id=normalized_drop_id,
                        listen_count=listens,
                    )
                except Exception as exc:
                    if self.logger:
                        self.logger.warning("notifications.listen_milestone_failed", extra={"error": str(exc)})

        return self._build_engagement_payload(
            drop_id=normalized_drop_id,
            likes=likes,
            listens=listens,
        )

    async def create_voice_drop(self, request: CreateVoiceDropRequest, actor: dict) -> dict:
        if self.collection is None:
            raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

        username = (actor.get("username") or "").strip().lower()
        if not username:
            raise AppError("Invalid user session", "invalid-session", 401)

        avatar_emoji = actor.get("avatar_emoji") or "🎙️"
        now_utc = datetime.now(timezone.utc)
        location = {
            "type": "Point",
            "coordinates": [request.longitude, request.latitude],
        }
        audio_object_key = (request.audio_object_key or "").strip().strip("/")
        audio_url = (request.audio_url or "").strip() or None
        document = {
            "title": request.title.strip(),
            "note_title": request.title.strip(),
            "text": {"caption": request.title.strip()},
            "user": {
                "username": username,
                "avatar_emoji": avatar_emoji,
            },
            "username": username,
            "avatar_emoji": avatar_emoji,
            "engagement": {"listens": 0, "likes": 0},
            "likes": 0,
            "listens_n": 0,
            "location": location,
            "duration_seconds": request.duration_seconds,
            "waveform_peaks": self._normalize_waveform_peaks(request.waveform_peaks),
            "created_at": now_utc,
            "created_by": username,
            "source": "user-upload",
        }
        if audio_object_key:
            document["audio_object_key"] = audio_object_key
        elif audio_url:
            document["audio_url"] = audio_url

        insert_result = await self.collection.insert_one(document)
        document["_id"] = insert_result.inserted_id

        normalized = self._normalize_drop_doc(
            document,
            fallback_latitude=request.latitude,
            fallback_longitude=request.longitude,
        )
        if self.logger:
            self.logger.info(
                "feed.drop.created",
                extra={"username": username, "drop_id": normalized.get("_id")},
            )
        return normalized
