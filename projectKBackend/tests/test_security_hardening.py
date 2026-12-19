import asyncio
import os
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

os.environ["SERVER_MODE"] = "development"
os.environ["ALLOW_DEV_FALLBACK_LOGIN"] = "true"
os.environ["REDIS_URL_DEVELOPMENT"] = ""
os.environ["MONGODB_URI_DEVELOPMENT"] = "mongodb://127.0.0.1:29999"

from app.core.config import Settings
from app.core.errors import AppError
from app.core.middleware import SimpleRateLimitMiddleware
from app.main import _validate_startup_configuration, create_app
from app.services.aws_service import AwsUploadService
from app.services.email_service import EmailDeliveryError
from app.services.otp import OTP_MAX_ATTEMPTS, check_otp, generate_otp, otp_matches


@pytest.fixture()
def client():
    with TestClient(create_app()) as test_client:
        yield test_client


class FakeEmailService:
    configured = True

    def __init__(self, fail: bool = False) -> None:
        self.fail = fail
        self.sent: list[dict] = []

    async def send_code(self, **kwargs) -> None:
        if self.fail:
            raise EmailDeliveryError("down")
        self.sent.append(kwargs)


class DictStore:
    def __init__(self) -> None:
        self.data: dict = {}

    async def get_json(self, key):
        return self.data.get(key)

    async def set_json(self, key, value, ttl_seconds):
        self.data[key] = value

    async def delete_key(self, key):
        self.data.pop(key, None)


# --- scheduler route -------------------------------------------------------------------------

def test_scheduler_route_is_gone(client):
    token = client.post("/api/auth/login", json={"input": "", "password": ""}).json()["data"]["access_token"]
    response = client.post(
        "/api/scheduler/schedule",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "abc", "run_at_utc": "2030-01-01T00:00:00Z", "target_arn": "arn:aws:sqs:x:1:q"},
    )
    assert response.status_code in (404, 405)


# --- one-time codes --------------------------------------------------------------------------

def test_generated_codes_are_six_digits_and_vary():
    codes = {generate_otp() for _ in range(50)}
    assert all(len(code) == 6 and code.isdigit() for code in codes)
    assert len(codes) > 1


def test_code_comparison():
    assert otp_matches("123456", "123456")
    assert not otp_matches("123456", "123457")
    assert not otp_matches("123456", None)


def test_code_is_destroyed_after_too_many_wrong_guesses():
    from datetime import datetime, timezone

    store = DictStore()
    key = "otp:test"
    session = {"otp": "111111", "requested_at": datetime.now(timezone.utc).isoformat()}
    store.data[key] = session

    async def run():
        for _ in range(OTP_MAX_ATTEMPTS):
            current = await store.get_json(key)
            if current is None:
                break
            assert not await check_otp(store, key, current, "000000", 600)
        assert await store.get_json(key) is None

    asyncio.run(run())


def test_correct_code_still_works_before_the_limit():
    from datetime import datetime, timezone

    store = DictStore()
    key = "otp:test"
    session = {"otp": "111111", "requested_at": datetime.now(timezone.utc).isoformat()}
    store.data[key] = session

    async def run():
        assert not await check_otp(store, key, session, "000000", 600)
        current = await store.get_json(key)
        assert current["attempts"] == 1
        assert await check_otp(store, key, current, "111111", 600)

    asyncio.run(run())


def test_register_code_is_emailed_and_not_returned_when_delivery_is_configured(client):
    container = client.app.state.container
    fake = FakeEmailService()
    container.auth_service.email_service = fake
    response = client.post("/api/auth/register/email/request-code", json={"email": "person@example.com"})
    assert response.status_code == 200
    assert "dev_otp" not in response.json()["data"]
    assert len(fake.sent) == 1 and fake.sent[0]["purpose"] == "register"
    assert len(fake.sent[0]["otp"]) == 6


def test_register_code_failure_is_reported_and_can_be_retried_at_once(client):
    container = client.app.state.container
    container.auth_service.email_service = FakeEmailService(fail=True)
    first = client.post("/api/auth/register/email/request-code", json={"email": "retry@example.com"})
    assert first.status_code == 502
    assert first.json()["reason"] == "email-delivery-failed"

    container.auth_service.email_service = FakeEmailService()
    second = client.post("/api/auth/register/email/request-code", json={"email": "retry@example.com"})
    assert second.status_code == 200


def test_wrong_register_codes_lock_out_the_code(client):
    email = "lockout@example.com"
    fake = FakeEmailService()
    client.app.state.container.auth_service.email_service = fake
    assert client.post("/api/auth/register/email/request-code", json={"email": email}).status_code == 200
    real = fake.sent[0]["otp"]
    wrong = "000000" if real != "000000" else "000001"
    for _ in range(OTP_MAX_ATTEMPTS):
        r = client.post("/api/auth/register/email/verify-code", json={"email": email, "otp": wrong})
        assert r.status_code == 400
    r = client.post("/api/auth/register/email/verify-code", json={"email": email, "otp": real})
    assert r.status_code == 400


# --- client identity for rate limits ---------------------------------------------------------

def _request(peer: str, forwarded: str = ""):
    headers = {"x-forwarded-for": forwarded} if forwarded else {}
    return SimpleNamespace(client=SimpleNamespace(host=peer), headers=headers)


def _middleware(trusted):
    return SimpleRateLimitMiddleware(app=None, settings=Settings(trusted_proxy_ips=trusted))


def test_forwarded_header_is_ignored_from_an_untrusted_peer():
    middleware = _middleware([])
    assert middleware._resolve_client_id(_request("203.0.113.9", "1.2.3.4")) == "203.0.113.9"


def test_forwarded_header_is_used_from_a_trusted_proxy():
    middleware = _middleware(["10.0.0.0/8"])
    assert middleware._resolve_client_id(_request("10.0.0.5", "198.51.100.7")) == "198.51.100.7"


def test_spoofed_left_entries_do_not_change_identity_behind_a_trusted_proxy():
    middleware = _middleware(["10.0.0.0/8"])
    request = _request("10.0.0.5", "9.9.9.9, 198.51.100.7")
    assert middleware._resolve_client_id(request) == "198.51.100.7"


# --- uploads ---------------------------------------------------------------------------------

def _service():
    return AwsUploadService(Settings(), logger=None)


def test_object_keys_are_unique_for_the_same_name():
    service = _service()
    keys = {service._build_object_key("clip.m4a", "voice-drops", "audio/mp4") for _ in range(20)}
    assert len(keys) == 20
    assert all(key.startswith("voice-drops/") and key.endswith("clip.m4a") for key in keys)


def test_non_audio_content_types_are_refused():
    service = AwsUploadService(
        Settings(
            aws_region="us-east-1",
            aws_access_key_id="a",
            aws_secret_access_key="b",
            aws_s3_upload_bucket="bucket",
            aws_cloudfront_base_url="https://cdn.example.com",
        ),
        logger=None,
    )
    with pytest.raises(AppError) as info:
        service.generate_upload_url(filename="x.html", content_type="text/html", folder="voice-drops")
    assert info.value.reason == "unsupported-content-type"


def test_local_upload_routes_are_closed_outside_development(client):
    token = client.post("/api/auth/login", json={"input": "", "password": ""}).json()["data"]["access_token"]
    container = client.app.state.container
    original = container.settings.server_mode
    container.settings.server_mode = "production"
    try:
        put = client.put(
            "/api/uploads/local/voice-drops/x.m4a",
            headers={"Authorization": f"Bearer {token}"},
            content=b"abc",
        )
        get = client.get("/api/uploads/local/voice-drops/x.m4a")
    finally:
        container.settings.server_mode = original
    assert put.status_code == 404 and get.status_code == 404


# --- startup validation ----------------------------------------------------------------------

def _production_settings(**overrides):
    values = dict(
        server_mode="production",
        allow_dev_fallback_login=False,
        mongodb_uri_production="mongodb://db.example.com:27017",
        jwt_access_secret="a" * 32,
        jwt_refresh_secret="b" * 32,
        cors_allow_origins=["https://app.example.com"],
        onesignal_app_id="app",
        onesignal_rest_api_key="key",
        moderation_api_token="token",
        smtp_host="smtp.example.com",
        smtp_from_email="no-reply@example.com",
    )
    values.update(overrides)
    return Settings(**values)


class _Logger:
    def error(self, *_):
        pass


def test_production_requires_email_delivery_settings():
    _validate_startup_configuration(_production_settings(), _Logger())
    with pytest.raises(RuntimeError):
        _validate_startup_configuration(_production_settings(smtp_host=None), _Logger())
