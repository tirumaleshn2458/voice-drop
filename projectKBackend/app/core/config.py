import json
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Voice Drop API"
    app_version: str = "0.1.0"
    server_mode: Literal["development", "staging", "production"] = "development"
    debug: bool = False

    host: str = "0.0.0.0"
    port: int = 4000

    cors_allow_origins: Annotated[list[str], NoDecode] = Field(default_factory=lambda: ["*"])

    jwt_algorithm: str = "HS256"
    jwt_access_secret: str = "change-me-access-secret"
    jwt_refresh_secret: str = "change-me-refresh-secret"
    jwt_access_exp_minutes: int = 20
    jwt_refresh_exp_days: int = 30
    jwt_leeway_seconds: int = 30

    session_ttl_seconds: int = 60 * 60 * 24 * 30
    default_device_id: str = "unknown-device"

    mongodb_uri_development: str = "mongodb://127.0.0.1:27017"
    mongodb_uri_staging: str | None = None
    mongodb_uri_production: str | None = None
    mongodb_database_development: str = "projectk_dev"
    mongodb_database_staging: str = "projectk_staging"
    mongodb_database_production: str = "projectk_prod"

    redis_url_development: str | None = None
    redis_url_staging: str | None = None
    redis_url_production: str | None = None

    allow_dev_fallback_login: bool = False
    fallback_username: str = "new_project"
    fallback_password: str = "123456"
    fallback_email: str = "new_project@projectk.local"

    aws_region: str | None = None
    aws_access_key_id: str | None = None
    aws_secret_access_key: str | None = None
    aws_s3_upload_bucket: str | None = None
    aws_cloudfront_base_url: str | None = None
    local_upload_root: str = "local_uploads"

    onesignal_app_id: str | None = None
    onesignal_rest_api_key: str | None = None
    onesignal_api_base_url: str = "https://api.onesignal.com"
    moderation_api_token: str | None = None
    notification_follower_group_window_seconds: int = 15 * 60
    notification_nearby_digest_window_seconds: int = 30 * 60

    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str | None = None
    smtp_use_tls: bool = True

    trusted_proxy_ips: Annotated[list[str], NoDecode] = Field(default_factory=list)

    rate_limit_enabled: bool = True
    rate_limit_window_seconds: int = 60
    rate_limit_auth_max_requests: int = 120
    rate_limit_upload_max_requests: int = 80

    google_client_ids: Annotated[list[str], NoDecode] = Field(default_factory=list)
    apple_client_audience: str | None = None

    forgot_password_otp_ttl_seconds: int = 15 * 60
    register_email_otp_ttl_seconds: int = 10 * 60
    register_email_verify_token_ttl_seconds: int = 10 * 60
    settings_email_change_otp_ttl_seconds: int = 10 * 60
    settings_email_change_verify_token_ttl_seconds: int = 10 * 60
    settings_email_change_resend_cooldown_seconds: int = 30

    support_help_center_url: str = "https://voice-drop.example/help"
    support_contact_url: str = "mailto:support@voice-drop.example"
    support_report_bug_url: str = "https://voice-drop.example/support/bug"
    support_feature_request_url: str = "https://voice-drop.example/support/feature"
    about_terms_url: str = "https://voice-drop.example/terms"
    about_privacy_url: str = "https://voice-drop.example/privacy"
    about_open_source_licenses_url: str = "https://voice-drop.example/open-source-licenses"

    @staticmethod
    def _parse_list_env(value):
        if isinstance(value, list):
            return [str(item).strip() for item in value if str(item).strip()]
        if value is None:
            return []
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return []
            if raw.startswith("["):
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, list):
                        return [str(item).strip() for item in parsed if str(item).strip()]
                except json.JSONDecodeError:
                    pass
            return [item.strip() for item in raw.split(",") if item.strip()]
        return []

    @field_validator("debug", mode="before")
    @classmethod
    def parse_debug_flag(cls, value):
        if isinstance(value, bool):
            return value
        if value is None:
            return False
        text = str(value).strip().lower()
        if text in {"1", "true", "yes", "on", "debug"}:
            return True
        if text in {"0", "false", "no", "off", "release", "prod", "production"}:
            return False
        return False

    @field_validator("cors_allow_origins", mode="before")
    @classmethod
    def parse_cors_allow_origins(cls, value):
        parsed = cls._parse_list_env(value)
        return parsed or ["*"]

    @field_validator("trusted_proxy_ips", mode="before")
    @classmethod
    def parse_trusted_proxy_ips(cls, value):
        return cls._parse_list_env(value)

    @field_validator("google_client_ids", mode="before")
    @classmethod
    def parse_google_client_ids(cls, value):
        return cls._parse_list_env(value)

    @field_validator("aws_cloudfront_base_url", mode="before")
    @classmethod
    def parse_aws_cloudfront_base_url(cls, value):
        if value is None:
            return None
        normalized = str(value).strip().rstrip("/")
        return normalized or None

    @field_validator("onesignal_api_base_url", mode="before")
    @classmethod
    def parse_onesignal_api_base_url(cls, value):
        normalized = str(value or "").strip().rstrip("/")
        return normalized or "https://api.onesignal.com"

    @property
    def mongodb_uri(self) -> str | None:
        if self.server_mode == "staging":
            return self.mongodb_uri_staging or self.mongodb_uri_production
        if self.server_mode == "production":
            return self.mongodb_uri_production
        return self.mongodb_uri_development

    @property
    def mongodb_database(self) -> str:
        if self.server_mode == "staging":
            return self.mongodb_database_staging or self.mongodb_database_production
        if self.server_mode == "production":
            return self.mongodb_database_production
        return self.mongodb_database_development

    @property
    def redis_url(self) -> str | None:
        if self.server_mode == "staging":
            return self.redis_url_staging or self.redis_url_production
        if self.server_mode == "production":
            return self.redis_url_production
        return self.redis_url_development

    @property
    def is_production(self) -> bool:
        return self.server_mode == "production"

    @property
    def is_staging(self) -> bool:
        return self.server_mode == "staging"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
