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

from app.main import create_app
from app.core.config import Settings
from app.core.errors import AppError
from app.services.aws_service import AwsUploadService


@pytest.fixture()
def client():
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


def issue_register_email_verification_token(client, email: str) -> str:
    request_response = client.post("/api/auth/register/email/request-code", json={"email": email})
    assert request_response.status_code == 200
    request_data = request_response.json()["data"]
    assert request_data["otp_length"] == 6
    assert request_data["resend_after_seconds"] >= 1
    assert request_data["expires_in_seconds"] >= 60
    otp = request_data.get("dev_otp")
    assert otp and len(otp) == 6

    verify_response = client.post(
        "/api/auth/register/email/verify-code",
        json={
            "email": email,
            "otp": otp,
        },
    )
    assert verify_response.status_code == 200
    verify_data = verify_response.json()["data"]
    token = verify_data.get("email_verification_token")
    assert token
    return token


def register_user(client, *, username: str, email: str, password: str, full_name: str | None = None):
    email_verification_token = issue_register_email_verification_token(client, email)
    return client.post(
        "/api/auth/register",
        json={
            "username": username,
            "email": email,
            "password": password,
            "email_verification_token": email_verification_token,
            "full_name": full_name,
        },
    )


def issue_settings_email_verification_token(client, *, access_token: str, email: str) -> str:
    request_response = client.post(
        "/api/settings/account/email/request-code",
        headers={"Authorization": f"Bearer {access_token}"},
        json={"email": email},
    )
    assert request_response.status_code == 200
    request_data = request_response.json()["data"]
    assert request_data["otp_length"] == 6
    assert request_data["expires_in_seconds"] >= 60
    assert request_data["resend_after_seconds"] >= 1
    otp = request_data.get("dev_otp")
    assert otp and len(otp) == 6

    verify_response = client.post(
        "/api/settings/account/email/verify-code",
        headers={"Authorization": f"Bearer {access_token}"},
        json={"email": email, "otp": otp},
    )
    assert verify_response.status_code == 200
    verification_token = verify_response.json()["data"].get("email_verification_token")
    assert verification_token
    return verification_token


def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"


def test_fallback_login_when_credentials_missing(client):
    response = client.post("/api/auth/login", json={"input": "", "password": ""})
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["session"]["username"] == "new_project"
    assert data["session"]["is_fallback_login"] is True
    assert data["session"]["setup_completed"] is True
    assert data["session"]["needs_setup"] is False


def test_check_username_contract(client):
    available_response = client.post("/api/auth/check-username", json={"username": "  Alex_Voice  "})
    assert available_response.status_code == 200
    available_data = available_response.json()["data"]
    assert available_data["username"] == "alex_voice"
    assert available_data["available"] is True

    register_response = register_user(
        client,
        username="alex_voice",
        email="alex_voice@example.com",
        password="StrongPass123!",
        full_name="Alex Voice",
    )
    assert register_response.status_code == 200

    taken_response = client.post("/api/auth/check-username", json={"username": "alex_voice"})
    assert taken_response.status_code == 200
    taken_data = taken_response.json()["data"]
    assert taken_data["username"] == "alex_voice"
    assert taken_data["available"] is False

    invalid_response = client.post("/api/auth/check-username", json={"username": "a!"})
    assert invalid_response.status_code == 422
    assert invalid_response.json()["reason"] == "validation-error"


def test_register_get_profile_update_profile(client):
    register_response = register_user(
        client,
        username="projectk_user_1",
        email="projectk_user_1@example.com",
        password="StrongPass123!",
        full_name="Project K User",
    )
    assert register_response.status_code == 200
    tokens = register_response.json()["data"]
    access_token = tokens["access_token"]

    profile_response = client.get(
        "/api/profile/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert profile_response.status_code == 200
    profile_data = profile_response.json()["data"]
    assert isinstance(profile_data.get("stats", {}).get("total_listens"), int)

    patch_response = client.patch(
        "/api/profile/me",
        headers={"Authorization": f"Bearer {access_token}"},
        json={"bio": "ProjectK test bio", "full_name": "Project K User Updated"},
    )
    assert patch_response.status_code == 200
    updated = patch_response.json()["data"]
    assert updated["bio"] == "ProjectK test bio"
    assert isinstance(updated.get("stats", {}).get("total_listens"), int)


def test_setup_completion_contract_and_routing_state(client):
    register_response = register_user(
        client,
        username="setup_flow_user",
        email="setup_flow_user@example.com",
        password="StrongPass123!",
        full_name=None,
    )
    assert register_response.status_code == 200

    auth_payload = register_response.json()["data"]
    session = auth_payload["session"]
    access_token = auth_payload["access_token"]

    assert session["setup_completed"] is True
    assert session["needs_setup"] is False
    assert session["display_name"] == "setup_flow_user"

    complete_response = client.post(
        "/api/auth/complete-setup",
        headers={"Authorization": f"Bearer {access_token}"},
        json={
            "emoji": "🎧",
            "full_name": "Setup Flow User",
        },
    )
    assert complete_response.status_code == 200
    completed_session = complete_response.json()["data"]
    assert completed_session["setup_completed"] is True
    assert completed_session["needs_setup"] is False
    assert completed_session["display_name"] == "Setup Flow User"
    assert completed_session["emoji"] == "🎧"

    auto_login_response = client.get(
        "/api/auth/auto-login",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert auto_login_response.status_code == 200
    auto_session = auto_login_response.json()["data"]
    assert auto_session["setup_completed"] is True
    assert auto_session["needs_setup"] is False
    assert auto_session["display_name"] == "Setup Flow User"


def test_auto_login_and_refresh_survive_in_memory_session_reset(client):
    register_response = register_user(
        client,
        username="restart_safe_user",
        email="restart_safe_user@example.com",
        password="StrongPass123!",
        full_name="Restart Safe User",
    )
    assert register_response.status_code == 200

    auth_payload = register_response.json()["data"]
    access_token = auth_payload["access_token"]
    refresh_token = auth_payload["refresh_token"]

    container = client.app.state.container
    container.session_store.memory_sessions.clear()
    container.session_store.memory_blacklist.clear()
    container.session_store.memory_user_sessions.clear()

    auto_login_response = client.get(
        "/api/auth/auto-login",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert auto_login_response.status_code == 200
    auto_session = auto_login_response.json()["data"]
    assert auto_session["username"] == "restart_safe_user"

    profile_response = client.get(
        "/api/profile/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert profile_response.status_code == 200

    refresh_response = client.post(
        "/api/auth/refresh-token",
        json={"refresh_token": refresh_token},
    )
    assert refresh_response.status_code == 200
    refreshed = refresh_response.json()["data"]
    assert refreshed.get("access_token")
    assert refreshed.get("refresh_token")
    assert refreshed.get("session", {}).get("username") == "restart_safe_user"


def test_password_strength_validation_contract(client):
    weak_token = issue_register_email_verification_token(client, "weak_pw_user@example.com")
    weak_register = client.post(
        "/api/auth/register",
        json={
            "username": "weak_pw_user",
            "email": "weak_pw_user@example.com",
            "password": "alllowercase",
            "email_verification_token": weak_token,
            "full_name": "Weak Password User",
        },
    )
    assert weak_register.status_code == 422
    assert weak_register.json()["reason"] == "validation-error"

    missing_special_token = issue_register_email_verification_token(client, "missing_special_user@example.com")
    missing_special_register = client.post(
        "/api/auth/register",
        json={
            "username": "missing_special_user",
            "email": "missing_special_user@example.com",
            "password": "StrongPass123",
            "email_verification_token": missing_special_token,
            "full_name": "Missing Special User",
        },
    )
    assert missing_special_register.status_code == 422
    assert missing_special_register.json()["reason"] == "validation-error"

    strong_register = register_user(
        client,
        username="strong_pw_user",
        email="strong_pw_user@example.com",
        password="StrongPass123!",
        full_name="Strong Password User",
    )
    token = strong_register.json()["data"]["access_token"]
    weak_change = client.post(
        "/api/settings/account/change-password",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "current_password": "StrongPass123!",
            "new_password": "alllowercase",
        },
    )
    assert weak_change.status_code == 422
    assert weak_change.json()["reason"] == "validation-error"


def test_register_email_verification_contract(client):
    request_response = client.post("/api/auth/register/email/request-code", json={"email": "verifyme@example.com"})
    assert request_response.status_code == 200
    request_data = request_response.json()["data"]
    assert request_data["otp_length"] == 6
    assert request_data["expires_in_seconds"] >= 60
    assert request_data["resend_after_seconds"] >= 1
    assert request_data.get("dev_otp")

    throttled = client.post("/api/auth/register/email/request-code", json={"email": "verifyme@example.com"})
    assert throttled.status_code == 429
    assert throttled.json()["reason"] == "register-email-throttled"

    wrong_otp = client.post(
        "/api/auth/register/email/verify-code",
        json={"email": "verifyme@example.com", "otp": "000000"},
    )
    assert wrong_otp.status_code == 400
    assert wrong_otp.json()["reason"] == "invalid-or-expired-otp"

    verify_response = client.post(
        "/api/auth/register/email/verify-code",
        json={"email": "verifyme@example.com", "otp": request_data["dev_otp"]},
    )
    assert verify_response.status_code == 200
    verification_token = verify_response.json()["data"]["email_verification_token"]

    missing_verification = client.post(
        "/api/auth/register",
        json={
            "username": "missing_verify_user",
            "email": "missing_verify_user@example.com",
            "password": "StrongPass123!",
            "full_name": "Missing Verify User",
        },
    )
    assert missing_verification.status_code == 422
    assert missing_verification.json()["reason"] == "validation-error"

    mismatched_verification = client.post(
        "/api/auth/register",
        json={
            "username": "mismatch_user",
            "email": "different@example.com",
            "password": "StrongPass123!",
            "email_verification_token": verification_token,
            "full_name": "Mismatch User",
        },
    )
    assert mismatched_verification.status_code == 400
    assert mismatched_verification.json()["reason"] == "email-verification-mismatch"

    success_register = client.post(
        "/api/auth/register",
        json={
            "username": "verified_register_user",
            "email": "verifyme@example.com",
            "password": "StrongPass123!",
            "email_verification_token": verification_token,
            "full_name": "Verified Register User",
        },
    )
    assert success_register.status_code == 200

    existing_email = client.post("/api/auth/register/email/request-code", json={"email": "verifyme@example.com"})
    assert existing_email.status_code == 409
    assert existing_email.json()["reason"] == "email-exists"

    token_reuse = client.post(
        "/api/auth/register",
        json={
            "username": "verified_register_user_2",
            "email": "verifyme2@example.com",
            "password": "StrongPass123!",
            "email_verification_token": verification_token,
            "full_name": "Verified Register User Two",
        },
    )
    assert token_reuse.status_code == 400
    assert token_reuse.json()["reason"] == "email-not-verified"


def test_feed_contract_shape(client):
    hotspots = client.post(
        "/retrieve-drop-hotspots",
        json={
            "northEast": {"lat": 37.79, "lng": -122.38},
            "southWest": {"lat": 37.70, "lng": -122.50},
        },
    )
    assert hotspots.status_code == 200
    assert "hotspots" in hotspots.json()["data"]

    nearby = client.post(
        "/retrieve-nearby-drops",
        json={"latitude": 37.77, "longitude": -122.42, "radius": 1000, "limit": 10},
    )
    assert nearby.status_code == 200
    assert "drops" in nearby.json()["data"]
    assert "mode" in nearby.json()["data"]
    assert "appended_count" in nearby.json()["data"]
    assert "has_new_drops" in nearby.json()["data"]
    assert "total_count" in nearby.json()["data"]
    assert int(nearby.json()["data"]["total_count"]) >= len(nearby.json()["data"]["drops"])

    incremental = client.post(
        "/retrieve-nearby-drops",
        json={
            "mode": "incremental_refresh",
            "latitude": 37.77,
            "longitude": -122.42,
            "radius": 1000,
            "limit": 10,
            "latest_loaded_drop_time": "2026-01-01T00:00:00Z",
            "exclude_ids": ["a", "b"],
            "feed_session_id": "session-contract",
        },
    )
    assert incremental.status_code == 200
    incremental_data = incremental.json()["data"]
    assert incremental_data["mode"] == "incremental_refresh"
    assert "appended_count" in incremental_data
    assert "has_new_drops" in incremental_data

    upload_incremental = client.post(
        "/retrieve-nearby-drops",
        json={
            "mode": "upload_incremental",
            "latitude": 37.77,
            "longitude": -122.42,
            "radius": 1000,
            "limit": 4,
            "latest_loaded_drop_time": "2026-01-01T00:00:00Z",
            "exclude_ids": ["a", "b", "c"],
            "feed_session_id": "session-contract-upload",
        },
    )
    assert upload_incremental.status_code == 200
    upload_incremental_data = upload_incremental.json()["data"]
    assert upload_incremental_data["mode"] == "upload_incremental"
    assert "appended_count" in upload_incremental_data
    assert "has_new_drops" in upload_incremental_data

    bounds_delta = client.post(
        "/retrieve-nearby-drops",
        json={
            "mode": "bounds_delta",
            "latitude": 37.771,
            "longitude": -122.421,
            "radius": 1000,
            "limit": 10,
            "previous_bounds": {
                "northEast": {"lat": 37.79, "lng": -122.38},
                "southWest": {"lat": 37.70, "lng": -122.50},
            },
            "new_bounds": {
                "northEast": {"lat": 37.80, "lng": -122.37},
                "southWest": {"lat": 37.71, "lng": -122.49},
            },
            "exclude_ids": ["a", "b"],
        },
    )
    assert bounds_delta.status_code == 200
    bounds_data = bounds_delta.json()["data"]
    assert bounds_data["mode"] == "bounds_delta"
    assert "fetched_regions" in bounds_data

    hard_refresh = client.post(
        "/retrieve-nearby-drops",
        json={
            "mode": "hard_refresh",
            "latitude": 37.77,
            "longitude": -122.42,
            "radius": 1000,
            "limit": 10,
        },
    )
    assert hard_refresh.status_code == 200
    assert hard_refresh.json()["data"]["mode"] == "hard_refresh"

    malformed_radius = client.post(
        "/retrieve-nearby-drops",
        json={
            "latitude": 37.77,
            "longitude": -122.42,
            "radius": 5,
            "limit": 10,
        },
    )
    assert malformed_radius.status_code == 422
    assert malformed_radius.json()["reason"] == "validation-error"


def test_aws_upload_unconfigured_returns_service_unavailable_in_development(client):
    login = client.post("/api/auth/login", json={"input": "", "password": ""})
    token = login.json()["data"]["access_token"]

    response = client.post(
        "/api/aws/upload-url",
        headers={"Authorization": f"Bearer {token}"},
        json={"filename": "sample.m4a", "content_type": "audio/mp4", "folder": "voice-drops"},
    )
    assert response.status_code == 503
    assert response.json()["reason"] == "aws-not-configured"


def test_aws_upload_service_prefers_cloudfront_stream_url():
    settings = Settings(
        aws_region="us-east-1",
        aws_access_key_id="test-access",
        aws_secret_access_key="test-secret",
        aws_s3_upload_bucket="voice-drop-bucket",
        aws_cloudfront_base_url="https://d111111abcdef8.cloudfront.net/",
    )
    service = AwsUploadService(settings, logger=None)

    url = service.build_stream_public_url("voice-drops/clip-1.m4a")
    assert url == "https://d111111abcdef8.cloudfront.net/voice-drops/clip-1.m4a"


def test_aws_upload_service_uses_s3_when_cloudfront_missing():
    settings = Settings(
        aws_region="us-east-1",
        aws_access_key_id="test-access",
        aws_secret_access_key="test-secret",
        aws_s3_upload_bucket="voice-drop-bucket",
        aws_cloudfront_base_url=None,
    )
    service = AwsUploadService(settings, logger=None)

    url = service.build_stream_public_url("voice-drops/clip-2.m4a")
    assert url == "https://voice-drop-bucket.s3.us-east-1.amazonaws.com/voice-drops/clip-2.m4a"


def test_aws_upload_service_requires_cloudfront_for_upload_url_generation():
    settings = Settings(
        aws_region="us-east-1",
        aws_access_key_id="test-access",
        aws_secret_access_key="test-secret",
        aws_s3_upload_bucket="voice-drop-bucket",
        aws_cloudfront_base_url=None,
    )
    service = AwsUploadService(settings, logger=None)

    with pytest.raises(AppError) as error_info:
        service.generate_upload_url(
            filename="clip.m4a",
            content_type="audio/m4a",
            folder="voice-drops",
        )

    assert error_info.value.reason == "cloudfront-not-configured"


def test_create_voice_drop_returns_storage_unavailable_without_mongo(client):
    login = client.post("/api/auth/login", json={"input": "", "password": ""})
    token = login.json()["data"]["access_token"]

    response = client.post(
        "/api/feed/create-voice-drop",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Test drop",
            "audio_url": "/api/uploads/local/voice-drops/test.m4a",
            "duration_seconds": 12.4,
            "latitude": 41.88,
            "longitude": -87.63,
        },
    )
    assert response.status_code == 503
    assert response.json()["reason"] == "feed-storage-unavailable"


def test_create_voice_drop_accepts_audio_object_key_without_mongo(client):
    login = client.post("/api/auth/login", json={"input": "", "password": ""})
    token = login.json()["data"]["access_token"]

    response = client.post(
        "/api/feed/create-voice-drop",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Test drop object key",
            "audio_object_key": "voice-drops/test-object-key.m4a",
            "duration_seconds": 12.4,
            "latitude": 41.88,
            "longitude": -87.63,
        },
    )
    assert response.status_code == 503
    assert response.json()["reason"] == "feed-storage-unavailable"


def test_create_voice_drop_requires_audio_reference(client):
    login = client.post("/api/auth/login", json={"input": "", "password": ""})
    token = login.json()["data"]["access_token"]

    response = client.post(
        "/api/feed/create-voice-drop",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Missing audio reference",
            "duration_seconds": 12.4,
            "latitude": 41.88,
            "longitude": -87.63,
        },
    )
    assert response.status_code == 422
    assert response.json()["reason"] == "validation-error"


def test_create_voice_drop_allows_missing_title_without_mongo(client):
    login = client.post("/api/auth/login", json={"input": "", "password": ""})
    token = login.json()["data"]["access_token"]

    response = client.post(
        "/api/feed/create-voice-drop",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "audio_url": "/api/uploads/local/voice-drops/test-no-title.m4a",
            "duration_seconds": 9.7,
            "latitude": 41.88,
            "longitude": -87.63,
        },
    )
    assert response.status_code == 503
    assert response.json()["reason"] == "feed-storage-unavailable"


def test_drop_interaction_endpoints_return_storage_unavailable_without_mongo(client):
    login = client.post("/api/auth/login", json={"input": "", "password": ""})
    token = login.json()["data"]["access_token"]

    like_response = client.post(
        "/api/profile/drops/sample-drop/like",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert like_response.status_code == 503
    assert like_response.json()["reason"] == "feed-storage-unavailable"

    unlike_response = client.delete(
        "/api/profile/drops/sample-drop/like",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert unlike_response.status_code == 503
    assert unlike_response.json()["reason"] == "feed-storage-unavailable"

    react_response = client.post(
        "/api/profile/drops/sample-drop/reaction",
        headers={"Authorization": f"Bearer {token}"},
        json={"emoji": "🔥"},
    )
    assert react_response.status_code == 503
    assert react_response.json()["reason"] == "feed-storage-unavailable"

    unreact_response = client.delete(
        "/api/profile/drops/sample-drop/reaction",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert unreact_response.status_code == 503
    assert unreact_response.json()["reason"] == "feed-storage-unavailable"

    top_reactions_response = client.get(
        "/api/profile/drops/sample-drop/reactions/top",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert top_reactions_response.status_code == 503
    assert top_reactions_response.json()["reason"] == "feed-storage-unavailable"

    report_drop_response = client.post(
        "/api/profile/drops/sample-drop/report",
        headers={"Authorization": f"Bearer {token}"},
        json={"reason": "Spam", "notes": "", "source": "drop_overflow"},
    )
    assert report_drop_response.status_code == 503
    assert report_drop_response.json()["reason"] == "feed-storage-unavailable"

    hide_drop_response = client.post(
        "/api/profile/drops/sample-drop/hide",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert hide_drop_response.status_code == 503
    assert hide_drop_response.json()["reason"] == "feed-storage-unavailable"

    unhide_drop_response = client.delete(
        "/api/profile/drops/sample-drop/hide",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert unhide_drop_response.status_code == 503
    assert unhide_drop_response.json()["reason"] == "feed-storage-unavailable"

    delete_drop_response = client.delete(
        "/api/profile/drops/sample-drop",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert delete_drop_response.status_code == 503
    assert delete_drop_response.json()["reason"] == "feed-storage-unavailable"

    listen_response = client.post(
        "/api/feed/drops/sample-drop/listen",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert listen_response.status_code == 503
    assert listen_response.json()["reason"] == "feed-storage-unavailable"


def test_drop_interaction_viewer_query_validation_contract(client):
    login = client.post("/api/auth/login", json={"input": "", "password": ""})
    token = login.json()["data"]["access_token"]

    invalid_latitude = client.post(
        "/api/profile/drops/sample-drop/like?viewer_latitude=95&viewer_longitude=-87.62&viewer_radius_meters=300",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert invalid_latitude.status_code == 422
    assert invalid_latitude.json()["reason"] == "validation-error"

    invalid_radius_like = client.post(
        "/api/profile/drops/sample-drop/like?viewer_latitude=41.88&viewer_longitude=-87.62&viewer_radius_meters=50",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert invalid_radius_like.status_code == 422
    assert invalid_radius_like.json()["reason"] == "validation-error"

    invalid_radius_listen = client.post(
        "/api/feed/drops/sample-drop/listen?viewer_latitude=41.88&viewer_longitude=-87.62&viewer_radius_meters=1201",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert invalid_radius_listen.status_code == 422
    assert invalid_radius_listen.json()["reason"] == "validation-error"


def test_settings_defaults_and_patch(client):
    register = register_user(
        client,
        username="settings_user",
        email="settings_user@example.com",
        password="StrongPass123!",
        full_name="Settings User",
    )
    token = register.json()["data"]["access_token"]

    defaults = client.get(
        "/api/settings",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert defaults.status_code == 200
    default_data = defaults.json()["data"]
    assert default_data["appearance"]["theme_mode"] in {"system", "light", "dark"}
    assert "support" in default_data
    assert "about" in default_data

    patch = client.patch(
        "/api/settings",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "privacy": {"profile_visibility": "private"},
            "appearance": {"theme_mode": "dark"},
            "location": {"distance_unit": "km", "explore_radius_meters": 1000},
        },
    )
    assert patch.status_code == 200
    patched = patch.json()["data"]
    assert patched["privacy"]["profile_visibility"] == "private"
    assert patched["appearance"]["theme_mode"] == "dark"
    assert patched["location"]["distance_unit"] == "km"


def test_settings_radius_bounds_and_cooldown(client):
    register = register_user(
        client,
        username="settings_radius_user",
        email="settings_radius_user@example.com",
        password="StrongPass123!",
        full_name="Settings Radius User",
    )
    token = register.json()["data"]["access_token"]

    invalid_patch = client.patch(
        "/api/settings",
        headers={"Authorization": f"Bearer {token}"},
        json={"location": {"explore_radius_meters": 90}},
    )
    assert invalid_patch.status_code == 422
    assert invalid_patch.json()["reason"] == "validation-error"

    first_update = client.patch(
        "/api/settings",
        headers={"Authorization": f"Bearer {token}"},
        json={"location": {"explore_radius_meters": 450}},
    )
    assert first_update.status_code == 200
    assert first_update.json()["data"]["location"]["explore_radius_meters"] == 450

    second_update = client.patch(
        "/api/settings",
        headers={"Authorization": f"Bearer {token}"},
        json={"location": {"explore_radius_meters": 500}},
    )
    assert second_update.status_code == 429
    assert second_update.json()["reason"] == "settings-radius-change-cooldown"


def test_settings_email_change_verification_contract(client):
    register = register_user(
        client,
        username="settings_email_user",
        email="settings_email_user@example.com",
        password="StrongPass123!",
        full_name="Settings Email User",
    )
    token = register.json()["data"]["access_token"]

    other_user = register_user(
        client,
        username="settings_email_existing",
        email="settings_email_existing@example.com",
        password="StrongPass123!",
        full_name="Settings Email Existing",
    )
    assert other_user.status_code == 200

    existing_email = client.post(
        "/api/settings/account/email/request-code",
        headers={"Authorization": f"Bearer {token}"},
        json={"email": "settings_email_existing@example.com"},
    )
    assert existing_email.status_code == 409
    assert existing_email.json()["reason"] == "email-exists"

    throttled = client.post(
        "/api/settings/account/email/request-code",
        headers={"Authorization": f"Bearer {token}"},
        json={"email": "next_settings_email@example.com"},
    )
    assert throttled.status_code == 200

    throttled_again = client.post(
        "/api/settings/account/email/request-code",
        headers={"Authorization": f"Bearer {token}"},
        json={"email": "next_settings_email@example.com"},
    )
    assert throttled_again.status_code == 429
    assert throttled_again.json()["reason"] == "settings-email-change-throttled"

    wrong_otp = client.post(
        "/api/settings/account/email/verify-code",
        headers={"Authorization": f"Bearer {token}"},
        json={"email": "next_settings_email@example.com", "otp": "000000"},
    )
    assert wrong_otp.status_code == 400
    assert wrong_otp.json()["reason"] == "invalid-or-expired-otp"

    verification_token = issue_settings_email_verification_token(
        client,
        access_token=token,
        email="verified_settings_email@example.com",
    )

    missing_verification = client.patch(
        "/api/settings/account/email",
        headers={"Authorization": f"Bearer {token}"},
        json={"email": "verified_settings_email@example.com"},
    )
    assert missing_verification.status_code == 422
    assert missing_verification.json()["reason"] == "validation-error"

    mismatched = client.patch(
        "/api/settings/account/email",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "email": "other_email@example.com",
            "email_verification_token": verification_token,
        },
    )
    assert mismatched.status_code == 400
    assert mismatched.json()["reason"] == "email-verification-mismatch"

    success = client.patch(
        "/api/settings/account/email",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "email": "verified_settings_email@example.com",
            "email_verification_token": verification_token,
        },
    )
    assert success.status_code == 200
    assert success.json()["data"]["email"] == "verified_settings_email@example.com"

    reuse = client.patch(
        "/api/settings/account/email",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "email": "verified_settings_email@example.com",
            "email_verification_token": verification_token,
        },
    )
    assert reuse.status_code == 400
    assert reuse.json()["reason"] == "email-not-verified"


def test_follow_mute_block_and_lists(client):
    register_a = register_user(
        client,
        username="relationship_a",
        email="relationship_a@example.com",
        password="StrongPass123!",
        full_name="Relationship A",
    )
    token_a = register_a.json()["data"]["access_token"]

    register_b = register_user(
        client,
        username="relationship_b",
        email="relationship_b@example.com",
        password="StrongPass123!",
        full_name="Relationship B",
    )
    assert register_b.status_code == 200

    follow = client.post(
        "/api/profile/relationship_b/follow",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert follow.status_code == 200
    assert follow.json()["data"]["is_following"] is True

    mute = client.post(
        "/api/profile/relationship_b/mute",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert mute.status_code == 200
    assert mute.json()["data"]["is_muted"] is True

    block = client.post(
        "/api/profile/relationship_b/block",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert block.status_code == 200
    assert block.json()["data"]["is_blocked"] is True

    blocked_users = client.get(
        "/api/settings/blocked-users",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert blocked_users.status_code == 200
    assert len(blocked_users.json()["data"]["items"]) == 1

    unblock = client.delete(
        "/api/profile/relationship_b/block",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert unblock.status_code == 200
    assert unblock.json()["data"]["is_blocked"] is False


def test_logout_all_and_deactivate(client):
    register = register_user(
        client,
        username="logout_all_user",
        email="logout_all_user@example.com",
        password="StrongPass123!",
        full_name="Logout All User",
    )
    token = register.json()["data"]["access_token"]

    logout_all = client.post(
        "/api/auth/logout-all",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert logout_all.status_code == 200

    relogin = client.post(
        "/api/auth/login",
        json={"input": "logout_all_user", "password": "StrongPass123!"},
    )
    token_after = relogin.json()["data"]["access_token"]

    deactivate = client.post(
        "/api/settings/account/deactivate",
        headers={"Authorization": f"Bearer {token_after}"},
    )
    assert deactivate.status_code == 200

    failed_login = client.post(
        "/api/auth/login",
        json={"input": "logout_all_user", "password": "StrongPass123!"},
    )
    assert failed_login.status_code == 403
    assert failed_login.json()["reason"] == "account-inactive"
