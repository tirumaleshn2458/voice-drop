from app.services.feed_service import FeedService


def test_visible_nearby_count_query_has_no_filters_for_anonymous_viewer():
    service = FeedService()
    base_query = {"location": {"$geoWithin": {"$centerSphere": [[0, 0], 0.1]}}}

    assert service._build_visible_nearby_query(base_query) == base_query


def test_visible_nearby_count_query_excludes_hidden_drops_and_users():
    service = FeedService()
    base_query = {"location": {"$geoWithin": {"$centerSphere": [[0, 0], 0.1]}}}

    query = service._build_visible_nearby_query(
        base_query,
        hidden_usernames={"Muted_User", "blocked_user"},
        hidden_drop_ids={"drop-2", "drop-1"},
    )

    assert query["$and"][0] == base_query
    assert query["$and"][1]["_id"]["$nin"] == ["drop-1", "drop-2"]
    assert query["$and"][2] == {
        "username": {"$nin": ["blocked_user", "muted_user"]}
    }
    assert query["$and"][3] == {
        "user.username": {"$nin": ["blocked_user", "muted_user"]}
    }
