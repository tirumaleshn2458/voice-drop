import os

import pytest
from fastapi.testclient import TestClient

os.environ["SERVER_MODE"] = "development"
os.environ["ALLOW_DEV_FALLBACK_LOGIN"] = "true"
os.environ["REDIS_URL_DEVELOPMENT"] = ""
os.environ["MONGODB_URI_DEVELOPMENT"] = "mongodb://127.0.0.1:29999"
os.environ["AWS_REGION"] = ""
os.environ["AWS_ACCESS_KEY_ID"] = ""
os.environ["AWS_SECRET_ACCESS_KEY"] = ""
os.environ["AWS_S3_UPLOAD_BUCKET"] = ""
os.environ["AWS_CLOUDFRONT_BASE_URL"] = ""
os.environ["MODERATION_API_TOKEN"] = "test-moderation-token"

from app.main import create_app


@pytest.fixture()
def client():
    app = create_app()
    with TestClient(app) as test_client:
        test_client.app.state.container.settings.moderation_api_token = "test-moderation-token"
        yield test_client


def issue_register_email_verification_token(client, email: str) -> str:
    request_response = client.post("/api/auth/register/email/request-code", json={"email": email})
    assert request_response.status_code == 200
    otp = request_response.json()["data"].get("dev_otp")
    assert otp

    verify_response = client.post(
        "/api/auth/register/email/verify-code",
        json={"email": email, "otp": otp},
    )
    assert verify_response.status_code == 200
    token = verify_response.json()["data"].get("email_verification_token")
    assert token
    return token


def register_user(client, *, username: str, email: str):
    token = issue_register_email_verification_token(client, email)
    response = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "email": email,
            "password": "StrongPass123!",
            "email_verification_token": token,
            "full_name": username,
        },
    )
    assert response.status_code == 200
    payload = response.json()["data"]
    return payload["access_token"]


def auth_headers(access_token: str) -> dict:
    return {"Authorization": f"Bearer {access_token}"}


def test_notifications_follow_and_mark_read(client):
    alpha_token = register_user(client, username="alpha_user", email="alpha_user@example.com")
    beta_token = register_user(client, username="beta_user", email="beta_user@example.com")

    follow_response = client.post("/api/profile/alpha_user/follow", headers=auth_headers(beta_token), json={})
    assert follow_response.status_code == 200

    list_response = client.get("/notifications", headers=auth_headers(alpha_token))
    assert list_response.status_code == 200
    items = list_response.json()["data"].get("items") or []
    assert items
    assert items[0]["type"] == "new_follower"

    unread_response = client.get("/notifications/unread-count", headers=auth_headers(alpha_token))
    assert unread_response.status_code == 200
    assert int(unread_response.json()["data"].get("count") or 0) >= 1

    mark_read_response = client.post(
        "/notifications/mark-read",
        headers=auth_headers(alpha_token),
        json={"notification_ids": [items[0]["id"]], "mark_all": False},
    )
    assert mark_read_response.status_code == 200
    assert int(mark_read_response.json()["data"].get("updated") or 0) >= 1


def test_notification_preferences_and_device_token_endpoint(client):
    user_token = register_user(client, username="pref_user", email="pref_user@example.com")

    pref_response = client.put(
        "/settings/notifications",
        headers=auth_headers(user_token),
        json={"push_new_follower": False, "inapp_new_follower": True},
    )
    assert pref_response.status_code == 200
    prefs = pref_response.json()["data"].get("preferences") or {}
    assert prefs.get("push_new_follower") is False
    assert prefs.get("inapp_new_follower") is True

    token_response = client.post(
        "/notifications/device-token",
        headers=auth_headers(user_token),
        json={
            "onesignal_subscription_id": "sub-123",
            "external_user_id": "pref_user",
            "platform": "ios",
            "is_active": True,
        },
    )
    assert token_response.status_code == 200
    assert token_response.json()["status"] == "success"


def test_moderation_status_notifications(client):
    owner_token = register_user(client, username="owner_user", email="owner_user@example.com")
    reporter_token = register_user(client, username="reporter_user", email="reporter_user@example.com")

    report_response = client.post(
        "/api/profile/owner_user/report",
        headers=auth_headers(reporter_token),
        json={"category": "spam", "reason": "spam", "note": "reporting"},
    )
    assert report_response.status_code == 200
    report_id = report_response.json()["data"].get("report_id")
    assert report_id

    moderate_report_response = client.post(
        f"/api/moderation/reports/{report_id}/status",
        headers={"X-Moderation-Token": "test-moderation-token"},
        json={"status": "resolved"},
    )
    assert moderate_report_response.status_code == 200

    moderate_content_response = client.post(
        "/api/moderation/content/non-existent-drop/status",
        headers={"X-Moderation-Token": "test-moderation-token"},
        json={"status": "restricted"},
    )
    assert moderate_content_response.status_code in {404, 503}

    reporter_notifications = client.get("/notifications", headers=auth_headers(reporter_token))
    assert reporter_notifications.status_code == 200
    reporter_items = reporter_notifications.json()["data"].get("items") or []
    assert any(item.get("type") == "report_status" for item in reporter_items)
