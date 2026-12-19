import asyncio

import pytest

from app.core.errors import AppError
from app.services.profile_service import ProfileService


def _get_field(document, dotted_key):
    value = document
    for part in dotted_key.split("."):
        if not isinstance(value, dict):
            return None
        value = value.get(part)
    return value


def _set_field(document, dotted_key, value):
    target = document
    parts = dotted_key.split(".")
    for part in parts[:-1]:
        existing = target.get(part)
        if not isinstance(existing, dict):
            existing = {}
            target[part] = existing
        target = existing
    target[parts[-1]] = value


def _matches(document, query):
    if not query:
        return True

    for key, value in query.items():
        if key == "$or":
            if not any(_matches(document, entry) for entry in value):
                return False
            continue
        if key == "$and":
            if not all(_matches(document, entry) for entry in value):
                return False
            continue

        field_value = _get_field(document, key)
        if isinstance(value, dict):
            if "$ne" in value and field_value == value["$ne"]:
                return False
            if "$in" in value and field_value not in value["$in"]:
                return False
            if "$nin" in value and field_value in value["$nin"]:
                return False
            continue

        if field_value != value:
            return False

    return True


class FakeCursor:
    def __init__(self, documents):
        self._documents = list(documents)
        self._skip = 0
        self._limit = None
        self._sort = []

    def sort(self, fields):
        self._sort = list(fields)
        return self

    def skip(self, amount):
        self._skip = int(amount or 0)
        return self

    def limit(self, amount):
        self._limit = int(amount) if amount is not None else None
        return self

    async def to_list(self, length=None):
        docs = list(self._documents)
        for field, direction in reversed(self._sort):
            docs.sort(key=lambda item: _get_field(item, field), reverse=direction < 0)

        start = self._skip
        stop = None if self._limit is None else start + self._limit
        docs = docs[start:stop]

        if length is None:
            return docs
        return docs[:length]


class FakeAggregateCursor:
    def __init__(self, documents):
        self._documents = list(documents)

    async def to_list(self, length=None):
        if length is None:
            return list(self._documents)
        return list(self._documents)[:length]


class AggregateOnlyCollection:
    def __init__(self, rows):
        self._rows = list(rows)

    def aggregate(self, _pipeline):
        return FakeAggregateCursor(self._rows)


class FakeCollection:
    def __init__(self, documents=None):
        self.documents = [dict(item) for item in (documents or [])]

    async def create_index(self, *_args, **_kwargs):
        return None

    def find(self, query=None, projection=None):
        matched = [doc for doc in self.documents if _matches(doc, query or {})]
        if projection:
            projected = []
            for doc in matched:
                row = {}
                for key, include in projection.items():
                    if include:
                        _set_field(row, key, _get_field(doc, key))
                projected.append(row)
            return FakeCursor(projected)
        return FakeCursor(matched)

    async def find_one(self, query, projection=None):
        for doc in self.documents:
            if _matches(doc, query):
                if projection:
                    projected = {}
                    for key, include in projection.items():
                        if include:
                            projected[key] = _get_field(doc, key)
                    return projected
                return dict(doc)
        return None

    async def count_documents(self, query):
        return len([1 for doc in self.documents if _matches(doc, query)])

    async def update_one(self, query, update, upsert=False):
        for index, doc in enumerate(self.documents):
            if _matches(doc, query):
                merged = dict(doc)
                payload = update.get("$set", {})
                merged.update(payload)
                set_on_insert = update.get("$setOnInsert", {})
                for key, value in set_on_insert.items():
                    if key not in merged:
                        merged[key] = value

                increments = update.get("$inc", {})
                for dotted_key, delta in increments.items():
                    parts = dotted_key.split(".")
                    target = merged
                    for part in parts[:-1]:
                        existing = target.get(part)
                        if not isinstance(existing, dict):
                            existing = {}
                            target[part] = existing
                        target = existing
                    leaf_key = parts[-1]
                    current_value = target.get(leaf_key, 0)
                    target[leaf_key] = current_value + delta

                self.documents[index] = merged
                return None

        if upsert:
            payload = dict(query)
            payload.update(update.get("$set", {}))
            for key, value in (update.get("$setOnInsert", {}) or {}).items():
                payload.setdefault(key, value)
            self.documents.append(payload)
        return None

    async def delete_one(self, query):
        for index, doc in enumerate(self.documents):
            if _matches(doc, query):
                self.documents.pop(index)
                return None
        return None

    async def delete_many(self, query):
        self.documents = [doc for doc in self.documents if not _matches(doc, query)]
        return None


def _build_service(feed_docs, pinned_docs=None):
    class DummyUserRepository:
        async def get_by_username(self, _username):
            return None

    service = ProfileService(
        DummyUserRepository(),
        feed_collection=FakeCollection(feed_docs),
        pinned_collection=FakeCollection(pinned_docs or []),
    )

    async def _allow_view(*_args, **_kwargs):
        return {}

    service._ensure_can_view_content = _allow_view
    return service


def _build_service_with_likes(feed_docs, likes_docs=None):
    class DummyUserRepository:
        async def get_by_username(self, _username):
            return None

    service = ProfileService(
        DummyUserRepository(),
        feed_collection=FakeCollection(feed_docs),
        likes_collection=FakeCollection(likes_docs or []),
    )

    async def _allow_view(*_args, **_kwargs):
        return {}

    service._ensure_can_view_content = _allow_view
    return service


def test_highlights_are_score_only_without_pin_priority():
    service = _build_service(
        feed_docs=[
            {
                "_id": "drop-low-pinned",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 2, "listens": 5},
            },
            {
                "_id": "drop-top-score",
                "username": "alice",
                "created_at": "2026-01-02T00:00:00+00:00",
                "engagement": {"likes": 30, "listens": 10},
            },
        ],
        pinned_docs=[
            {
                "username": "alice",
                "drop_id": "drop-low-pinned",
                "created_at": "2026-01-03T00:00:00+00:00",
            }
        ],
    )

    data = asyncio.run(
        service.list_highlights("alice", "alice", cursor=None, limit=20),
    )

    assert [item["_id"] for item in data["items"]] == ["drop-top-score", "drop-low-pinned"]
    assert all(item.get("is_pinned") is False for item in data["items"])


def test_highlights_are_capped_to_top_three_by_score():
    service = _build_service(
        feed_docs=[
            {
                "_id": "drop-score-1",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 1, "listens": 1},  # score 4
                "location": {"coordinates": [-87.62, 41.88]},
            },
            {
                "_id": "drop-score-2",
                "username": "alice",
                "created_at": "2026-01-02T00:00:00+00:00",
                "engagement": {"likes": 2, "listens": 1},  # score 7
                "location": {"coordinates": [-87.62, 41.88]},
            },
            {
                "_id": "drop-score-3",
                "username": "alice",
                "created_at": "2026-01-03T00:00:00+00:00",
                "engagement": {"likes": 3, "listens": 1},  # score 10
                "location": {"coordinates": [-87.62, 41.88]},
            },
            {
                "_id": "drop-score-4",
                "username": "alice",
                "created_at": "2026-01-04T00:00:00+00:00",
                "engagement": {"likes": 0, "listens": 2},  # score 2
                "location": {"coordinates": [-87.62, 41.88]},
            },
        ],
    )

    data = asyncio.run(service.list_highlights("alice", "viewer", cursor=None, limit=20))

    assert [item["_id"] for item in data["items"]] == ["drop-score-3", "drop-score-2", "drop-score-1"]
    assert len(data["items"]) == 3
    assert data["next_cursor"] is None


def test_my_drops_puts_single_pinned_first_without_duplication():
    service = _build_service(
        feed_docs=[
            {
                "_id": "drop-newest",
                "username": "alice",
                "created_at": "2026-01-03T00:00:00+00:00",
                "engagement": {"likes": 2, "listens": 2},
            },
            {
                "_id": "drop-mid",
                "username": "alice",
                "created_at": "2026-01-02T00:00:00+00:00",
                "engagement": {"likes": 1, "listens": 1},
            },
            {
                "_id": "drop-old-pinned",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 0, "listens": 3},
            },
        ],
        pinned_docs=[
            {
                "username": "alice",
                "drop_id": "drop-old-pinned",
                "created_at": "2026-01-04T00:00:00+00:00",
            }
        ],
    )

    page_one = asyncio.run(service.list_drops("alice", "alice", cursor=None, limit=2))
    assert [item["_id"] for item in page_one["items"]] == ["drop-old-pinned", "drop-newest"]
    assert page_one["items"][0]["is_pinned"] is True
    assert page_one["next_cursor"] == "2"

    page_two = asyncio.run(service.list_drops("alice", "alice", cursor="2", limit=2))
    assert [item["_id"] for item in page_two["items"]] == ["drop-mid"]
    assert all(item["_id"] != "drop-old-pinned" for item in page_two["items"])


def test_pinning_new_drop_enforces_single_pin_per_user():
    service = _build_service(
        feed_docs=[
            {
                "_id": "drop-a",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
            },
            {
                "_id": "drop-b",
                "username": "alice",
                "created_at": "2026-01-02T00:00:00+00:00",
            },
        ],
        pinned_docs=[
            {
                "username": "alice",
                "drop_id": "drop-a",
                "created_at": "2026-01-03T00:00:00+00:00",
            }
        ],
    )

    result = asyncio.run(service.set_pinned_state("alice", "drop-b", should_pin=True))
    assert result["drop_id"] == "drop-b"
    assert result["is_pinned"] is True

    pinned_rows = [row for row in service.pinned_collection.documents if row.get("username") == "alice"]
    assert len(pinned_rows) == 1
    assert pinned_rows[0]["drop_id"] == "drop-b"


def test_like_toggle_updates_counts_without_double_increment():
    service = _build_service_with_likes(
        feed_docs=[
            {
                "_id": "drop-like",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 2, "listens": 1},
                "likes": 2,
                "listens_n": 1,
                "location": {"coordinates": [-87.623, 41.881]},
            },
        ]
    )

    first_like = asyncio.run(
        service.set_like_state(
            "bob",
            "drop-like",
            should_like=True,
            viewer_latitude=41.8812,
            viewer_longitude=-87.6232,
            viewer_radius_meters=400,
        )
    )
    assert first_like["is_liked"] is True
    assert first_like["likes"] == 3
    assert first_like["engagement"]["likes"] == 3

    second_like = asyncio.run(
        service.set_like_state(
            "bob",
            "drop-like",
            should_like=True,
            viewer_latitude=41.8812,
            viewer_longitude=-87.6232,
            viewer_radius_meters=400,
        )
    )
    assert second_like["is_liked"] is True
    assert second_like["likes"] == 3

    unlike = asyncio.run(
        service.set_like_state(
            "bob",
            "drop-like",
            should_like=False,
            viewer_latitude=41.8812,
            viewer_longitude=-87.6232,
            viewer_radius_meters=400,
        )
    )
    assert unlike["is_liked"] is False
    assert unlike["likes"] == 2

    unlike_again = asyncio.run(
        service.set_like_state(
            "bob",
            "drop-like",
            should_like=False,
            viewer_latitude=41.8812,
            viewer_longitude=-87.6232,
            viewer_radius_meters=400,
        )
    )
    assert unlike_again["is_liked"] is False
    assert unlike_again["likes"] == 2


def test_like_requires_viewer_location_for_non_owner():
    service = _build_service_with_likes(
        feed_docs=[
            {
                "_id": "drop-near-gate",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 0, "listens": 0},
                "likes": 0,
                "listens_n": 0,
                "location": {"coordinates": [-87.623, 41.881]},
            },
        ],
    )

    with pytest.raises(AppError) as error_info:
        asyncio.run(
            service.set_like_state(
                "bob",
                "drop-near-gate",
                should_like=True,
            )
        )

    assert error_info.value.reason == "viewer-location-required"


def test_like_rejects_non_owner_outside_viewer_radius():
    service = _build_service_with_likes(
        feed_docs=[
            {
                "_id": "drop-near-gate",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 0, "listens": 0},
                "likes": 0,
                "listens_n": 0,
                "location": {"coordinates": [-87.623, 41.881]},
            },
        ],
    )

    with pytest.raises(AppError) as error_info:
        asyncio.run(
            service.set_like_state(
                "bob",
                "drop-near-gate",
                should_like=True,
                viewer_latitude=41.700,
                viewer_longitude=-87.700,
                viewer_radius_meters=100,
            )
        )

    assert error_info.value.reason == "drop-outside-viewer-radius"


def test_like_allows_non_owner_inside_viewer_radius():
    service = _build_service_with_likes(
        feed_docs=[
            {
                "_id": "drop-near-gate",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 0, "listens": 0},
                "likes": 0,
                "listens_n": 0,
                "location": {"coordinates": [-87.623, 41.881]},
            },
        ],
    )

    result = asyncio.run(
        service.set_like_state(
            "bob",
            "drop-near-gate",
            should_like=True,
            viewer_latitude=41.8812,
            viewer_longitude=-87.6232,
            viewer_radius_meters=400,
        )
    )

    assert result["is_liked"] is True
    assert result["likes"] == 1


def test_like_owner_bypasses_viewer_radius_guard():
    service = _build_service_with_likes(
        feed_docs=[
            {
                "_id": "drop-owned",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 0, "listens": 0},
                "likes": 0,
                "listens_n": 0,
                "location": {"coordinates": [-87.623, 41.881]},
            },
        ],
    )

    result = asyncio.run(
        service.set_like_state(
            "alice",
            "drop-owned",
            should_like=True,
        )
    )

    assert result["is_liked"] is True
    assert result["likes"] == 1


def test_list_drops_marks_is_liked_for_viewer():
    service = _build_service_with_likes(
        feed_docs=[
            {
                "_id": "drop-liked",
                "username": "alice",
                "created_at": "2026-01-02T00:00:00+00:00",
                "engagement": {"likes": 1, "listens": 1},
            },
            {
                "_id": "drop-unliked",
                "username": "alice",
                "created_at": "2026-01-01T00:00:00+00:00",
                "engagement": {"likes": 0, "listens": 0},
            },
        ],
        likes_docs=[
            {
                "username": "viewer",
                "drop_id": "drop-liked",
                "created_at": "2026-01-03T00:00:00+00:00",
            }
        ],
    )

    data = asyncio.run(service.list_drops("alice", "viewer", cursor=None, limit=10))
    by_id = {item["_id"]: item for item in data["items"]}
    assert by_id["drop-liked"]["is_liked"] is True
    assert by_id["drop-unliked"]["is_liked"] is False


def test_drop_stats_aggregates_total_listens_with_nested_vs_flat():
    class DummyUserRepository:
        async def get_by_username(self, _username):
            return None

    service = ProfileService(
        DummyUserRepository(),
        feed_collection=AggregateOnlyCollection(
            [
                {
                    "total_drops": 3,
                    "likes_nested": 14,
                    "likes_flat": 11,
                    "listens_nested": 45,
                    "listens_flat": 39,
                }
            ]
        ),
    )

    stats = asyncio.run(service._compute_drop_stats("alice"))

    assert stats["total_drops"] == 3
    assert stats["total_likes"] == 14
    assert stats["total_listens"] == 45


def test_reaction_set_change_and_remove_updates_summary():
    class DummyUserRepository:
        async def get_by_username(self, username):
            return {"username": username}

    service = ProfileService(
        DummyUserRepository(),
        feed_collection=FakeCollection(
            [
                {
                    "_id": "drop-react",
                    "username": "alice",
                    "created_at": "2026-01-01T00:00:00+00:00",
                    "engagement": {"likes": 0, "listens": 0},
                    "location": {"coordinates": [-87.623, 41.881]},
                }
            ]
        ),
        reactions_collection=FakeCollection([]),
        likes_collection=FakeCollection([]),
        saved_collection=FakeCollection([]),
        blocks_collection=FakeCollection([]),
    )

    first = asyncio.run(
        service.set_reaction_state(
            "bob",
            "drop-react",
            emoji="🔥",
            viewer_latitude=41.8812,
            viewer_longitude=-87.6232,
            viewer_radius_meters=400,
        )
    )
    assert first["reaction_count"] == 1
    assert first["user_reaction"] == "🔥"

    changed = asyncio.run(
        service.set_reaction_state(
            "bob",
            "drop-react",
            emoji="😂",
            viewer_latitude=41.8812,
            viewer_longitude=-87.6232,
            viewer_radius_meters=400,
        )
    )
    assert changed["reaction_count"] == 1
    assert changed["user_reaction"] == "😂"

    removed = asyncio.run(
        service.remove_reaction_state(
            "bob",
            "drop-react",
            viewer_latitude=41.8812,
            viewer_longitude=-87.6232,
            viewer_radius_meters=400,
        )
    )
    assert removed["reaction_count"] == 0
    assert removed["user_reaction"] is None


def test_list_drops_excludes_hidden_drop_ids_for_viewer():
    class DummyUserRepository:
        async def get_by_username(self, _username):
            return None

    service = ProfileService(
        DummyUserRepository(),
        feed_collection=FakeCollection(
            [
                {"_id": "drop-visible", "username": "alice", "created_at": "2026-01-02T00:00:00+00:00", "engagement": {"likes": 0, "listens": 0}},
                {"_id": "drop-hidden", "username": "alice", "created_at": "2026-01-01T00:00:00+00:00", "engagement": {"likes": 0, "listens": 0}},
            ]
        ),
        hidden_drops_collection=FakeCollection(
            [
                {"username": "viewer", "drop_id": "drop-hidden", "created_at": "2026-01-03T00:00:00+00:00"}
            ]
        ),
        likes_collection=FakeCollection([]),
        saved_collection=FakeCollection([]),
        reactions_collection=FakeCollection([]),
    )

    async def _allow_view(*_args, **_kwargs):
        return {}

    service._ensure_can_view_content = _allow_view
    data = asyncio.run(service.list_drops("alice", "viewer", cursor=None, limit=10))
    ids = [item["_id"] for item in data["items"]]
    assert "drop-visible" in ids
    assert "drop-hidden" not in ids


def test_delete_own_drop_removes_drop_and_related_rows():
    class DummyUserRepository:
        async def get_by_username(self, _username):
            return None

    service = ProfileService(
        DummyUserRepository(),
        feed_collection=FakeCollection(
            [
                {"_id": "drop-delete", "username": "alice", "created_at": "2026-01-02T00:00:00+00:00"},
                {"_id": "drop-keep", "username": "alice", "created_at": "2026-01-01T00:00:00+00:00"},
            ]
        ),
        likes_collection=FakeCollection(
            [
                {"username": "bob", "drop_id": "drop-delete"},
                {"username": "bob", "drop_id": "drop-keep"},
            ]
        ),
        saved_collection=FakeCollection(
            [
                {"username": "bob", "drop_id": "drop-delete"},
                {"username": "bob", "drop_id": "drop-keep"},
            ]
        ),
        reactions_collection=FakeCollection(
            [
                {"username": "bob", "drop_id": "drop-delete", "emoji": "🔥"},
                {"username": "bob", "drop_id": "drop-keep", "emoji": "🔥"},
            ]
        ),
        hidden_drops_collection=FakeCollection(
            [
                {"username": "bob", "drop_id": "drop-delete"},
                {"username": "bob", "drop_id": "drop-keep"},
            ]
        ),
        pinned_collection=FakeCollection(
            [
                {"username": "alice", "drop_id": "drop-delete"},
                {"username": "alice", "drop_id": "drop-keep"},
            ]
        ),
        reports_collection=FakeCollection(
            [
                {"reporter": "bob", "target_drop_id": "drop-delete"},
                {"reporter": "bob", "target_drop_id": "drop-keep"},
                {"reporter": "bob", "drop_id": "drop-delete"},
            ]
        ),
    )

    result = asyncio.run(service.delete_own_drop("alice", "drop-delete"))
    assert result == {"drop_id": "drop-delete", "deleted": True}

    remaining_feed_ids = [row.get("_id") for row in service.feed_collection.documents]
    assert "drop-delete" not in remaining_feed_ids
    assert "drop-keep" in remaining_feed_ids

    assert [row for row in service.likes_collection.documents if row.get("drop_id") == "drop-delete"] == []
    assert [row for row in service.saved_collection.documents if row.get("drop_id") == "drop-delete"] == []
    assert [row for row in service.reactions_collection.documents if row.get("drop_id") == "drop-delete"] == []
    assert [row for row in service.hidden_drops_collection.documents if row.get("drop_id") == "drop-delete"] == []
    assert [row for row in service.pinned_collection.documents if row.get("drop_id") == "drop-delete"] == []
    assert [
        row
        for row in service.reports_collection.documents
        if row.get("target_drop_id") == "drop-delete" or row.get("drop_id") == "drop-delete"
    ] == []


def test_delete_own_drop_rejects_non_owner():
    class DummyUserRepository:
        async def get_by_username(self, _username):
            return None

    service = ProfileService(
        DummyUserRepository(),
        feed_collection=FakeCollection(
            [
                {"_id": "drop-owned-by-alice", "username": "alice", "created_at": "2026-01-02T00:00:00+00:00"},
            ]
        ),
    )

    with pytest.raises(AppError) as error_info:
        asyncio.run(service.delete_own_drop("bob", "drop-owned-by-alice"))

    assert error_info.value.reason == "not-drop-owner"
