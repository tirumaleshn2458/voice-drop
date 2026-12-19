from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


ALLOWED_NOTIFICATION_TYPES = {
    "new_follower",
    "drop_reaction",
    "drop_saved",
    "report_status",
    "content_status",
    "listen_milestone",
    "nearby_activity_digest",
}


class DeviceTokenRequest(BaseModel):
    onesignal_subscription_id: str | None = Field(default=None, max_length=200)
    player_id: str | None = Field(default=None, max_length=200)
    external_user_id: str | None = Field(default=None, max_length=128)
    platform: str | None = Field(default=None, max_length=40)
    push_token: str | None = Field(default=None, max_length=500)
    is_active: bool = True

    @field_validator("onesignal_subscription_id", "player_id", "external_user_id", "platform", "push_token")
    @classmethod
    def _normalize_optional_strings(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None


class NotificationsQuery(BaseModel):
    cursor: str | None = None
    limit: int = Field(default=20, ge=1, le=50)


class MarkReadRequest(BaseModel):
    notification_ids: list[str] = Field(default_factory=list)
    mark_all: bool = False

    @field_validator("notification_ids", mode="before")
    @classmethod
    def _normalize_ids(cls, value) -> list[str]:
        if value is None:
            return []
        if not isinstance(value, list):
            raise ValueError("notification_ids must be an array")

        normalized: list[str] = []
        for item in value:
            row = str(item or "").strip()
            if row:
                normalized.append(row)
        return normalized


class NotificationPreferencesPatchRequest(BaseModel):
    push_new_follower: bool | None = None
    push_report_status: bool | None = None
    push_content_status: bool | None = None
    push_nearby_activity_digest: bool | None = None
    inapp_new_follower: bool | None = None
    inapp_drop_reaction: bool | None = None
    inapp_drop_saved: bool | None = None
    inapp_report_status: bool | None = None
    inapp_content_status: bool | None = None
    inapp_listen_milestone: bool | None = None
    inapp_nearby_activity_digest: bool | None = None


class EmitNotificationRequest(BaseModel):
    recipient_user_id: str = Field(min_length=1, max_length=120)
    actor_user_id: str | None = Field(default=None, max_length=120)
    type: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=160)
    body: str = Field(min_length=1, max_length=500)
    target_type: str = Field(default="unknown", max_length=60)
    target_id: str | None = Field(default=None, max_length=240)
    metadata: dict = Field(default_factory=dict)

    @field_validator("recipient_user_id", "actor_user_id", "target_id", mode="before")
    @classmethod
    def _normalize_id_fields(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip().lower()
        return normalized or None

    @field_validator("type")
    @classmethod
    def _validate_type(cls, value: str) -> str:
        normalized = str(value or "").strip()
        if normalized not in ALLOWED_NOTIFICATION_TYPES:
            raise ValueError("Unsupported notification type")
        return normalized
