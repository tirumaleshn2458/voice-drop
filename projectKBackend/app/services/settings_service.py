from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.core.errors import AppError
from app.services.otp import check_otp, generate_otp
from app.core.security import hash_password, verify_password


class SettingsService:
    MUTABLE_SECTIONS = ("privacy", "notifications", "location", "appearance", "storage")
    EMAIL_CHANGE_OTP_LENGTH = 6
    RADIUS_CHANGE_COOLDOWN_SECONDS = 2

    def __init__(
        self,
        *,
        settings,
        user_repository,
        profile_service,
        auth_service,
        settings_collection=None,
        notification_service=None,
    ) -> None:
        self.settings = settings
        self.user_repository = user_repository
        self.profile_service = profile_service
        self.auth_service = auth_service
        self.settings_collection = settings_collection
        self.notification_service = notification_service
        self._memory_settings: dict[str, dict[str, Any]] = {}
        self._radius_last_changed_at: dict[str, datetime] = {}

    async def ensure_indexes(self) -> None:
        if self.settings_collection is not None:
            await self.settings_collection.create_index("username", unique=True)
            await self.settings_collection.create_index("updated_at")

    def _normalize_username(self, username: str) -> str:
        return (username or "").strip().lower()

    def _normalize_identity(self, value: str) -> str:
        return (value or "").strip().lower()

    def _email_change_otp_key(self, username: str, email: str) -> str:
        return f"settings:email-change:otp:{self._normalize_username(username)}:{self._normalize_identity(email)}"

    def _email_change_throttle_key(self, username: str, email: str) -> str:
        return f"settings:email-change:throttle:{self._normalize_username(username)}:{self._normalize_identity(email)}"

    def _email_change_verified_key(self, verification_token: str) -> str:
        return f"settings:email-change:verified:{verification_token}"

    def _default_payload(self) -> dict:
        return {
            "privacy": {
                "profile_visibility": "public",
            },
            "notifications": {
                "likes": True,
                "followers": True,
                "nearby_activity": True,
                "safety_alerts": True,
            },
            "location": {
                "location_access": True,
                "precision": "precise",
                "auto_center_map": True,
                "explore_radius_meters": 100,
                "distance_unit": "mi",
            },
            "appearance": {
                "theme_mode": "system",
                "reduce_motion": False,
            },
            "storage": {
                "data_saver": False,
                "preload_on_wifi": True,
            },
            "support": {
                "help_center_url": self.settings.support_help_center_url,
                "contact_support_url": self.settings.support_contact_url,
                "report_bug_url": self.settings.support_report_bug_url,
                "feature_request_url": self.settings.support_feature_request_url,
            },
            "about": {
                "version": self.settings.app_version,
                "terms_url": self.settings.about_terms_url,
                "privacy_url": self.settings.about_privacy_url,
                "open_source_licenses_url": self.settings.about_open_source_licenses_url,
            },
        }

    def _deep_merge(self, base: dict, patch: dict) -> dict:
        merged = deepcopy(base)
        for key, value in patch.items():
            if isinstance(value, dict) and isinstance(merged.get(key), dict):
                merged[key] = self._deep_merge(merged[key], value)
            else:
                merged[key] = value
        return merged

    def _extract_mutable_settings(self, payload: dict | None) -> dict:
        if not isinstance(payload, dict):
            return {}

        mutable: dict[str, dict] = {}
        for section in self.MUTABLE_SECTIONS:
            value = payload.get(section)
            if isinstance(value, dict):
                mutable[section] = deepcopy(value)
        return mutable

    async def _load_stored_settings(self, username: str) -> dict:
        username_key = self._normalize_username(username)
        if self.settings_collection is not None:
            row = await self.settings_collection.find_one({"username": username_key})
            if not row:
                return {}
            payload = row.get("settings")
            return self._extract_mutable_settings(payload)

        return self._extract_mutable_settings(self._memory_settings.get(username_key))

    async def _save_settings(self, username: str, settings_payload: dict) -> None:
        username_key = self._normalize_username(username)
        now_iso = datetime.now(timezone.utc).isoformat()
        mutable_payload = self._extract_mutable_settings(settings_payload)

        if self.settings_collection is not None:
            await self.settings_collection.update_one(
                {"username": username_key},
                {
                    "$set": {
                        "settings": mutable_payload,
                        "updated_at": now_iso,
                    },
                    "$setOnInsert": {"created_at": now_iso},
                },
                upsert=True,
            )
            return

        self._memory_settings[username_key] = deepcopy(mutable_payload)

    async def get_settings(self, username: str) -> dict:
        username_key = self._normalize_username(username)
        user = await self.user_repository.get_by_username(username_key)
        if not user:
            raise AppError("User not found", "user-not-found", 404)

        defaults = self._default_payload()
        stored = await self._load_stored_settings(username_key)
        merged = self._deep_merge(defaults, stored)

        merged["account"] = {
            "username": username_key,
            "email": user.get("email"),
            "full_name": user.get("full_name") or None,
            "emoji": user.get("emoji") or user.get("avatar_emoji") or "🎙️",
            "membership_label": user.get("membership_label") or "PREMIUM MEMBER",
        }
        return merged

    async def update_settings(self, username: str, patch: dict) -> dict:
        username_key = self._normalize_username(username)
        _ = await self.user_repository.get_by_username(username_key)
        if not _:
            raise AppError("User not found", "user-not-found", 404)

        defaults = self._default_payload()
        current = await self._load_stored_settings(username_key)
        merged = self._deep_merge(defaults, current)
        current_radius = int((merged.get("location") or {}).get("explore_radius_meters") or 100)

        location_patch = (patch or {}).get("location") if isinstance(patch, dict) else None
        requested_radius_raw = location_patch.get("explore_radius_meters") if isinstance(location_patch, dict) else None
        requested_radius = int(requested_radius_raw) if requested_radius_raw is not None else None
        if requested_radius is not None and requested_radius != current_radius:
            now_utc = datetime.now(timezone.utc)
            last_changed_at = self._radius_last_changed_at.get(username_key)
            if last_changed_at is not None:
                elapsed_seconds = (now_utc - last_changed_at).total_seconds()
                if elapsed_seconds < self.RADIUS_CHANGE_COOLDOWN_SECONDS:
                    raise AppError(
                        "Radius was changed recently. Please wait a moment and try again.",
                        "settings-radius-change-cooldown",
                        429,
                    )

        merged = self._deep_merge(merged, patch or {})

        await self._save_settings(username_key, merged)
        if requested_radius is not None and requested_radius != current_radius:
            self._radius_last_changed_at[username_key] = datetime.now(timezone.utc)

        if self.notification_service is not None:
            try:
                notifications_patch = (patch or {}).get("notifications")
                if isinstance(notifications_patch, dict):
                    await self.notification_service.update_preferences_from_legacy(
                        username_key,
                        notifications_patch,
                    )
            except Exception:
                # Notification preference sync is best-effort and should not block settings updates.
                pass

        privacy_visibility = (merged.get("privacy") or {}).get("profile_visibility")
        if privacy_visibility in {"public", "private"}:
            await self.user_repository.update_user(
                username_key,
                {
                    "is_private": privacy_visibility == "private",
                },
            )

        return await self.get_settings(username_key)

    async def list_blocked_users(self, username: str, *, cursor: str | None, limit: int) -> dict:
        return await self.profile_service.list_blocked_users(username, cursor=cursor, limit=limit)

    async def list_muted_users(self, username: str, *, cursor: str | None, limit: int) -> dict:
        return await self.profile_service.list_muted_users(username, cursor=cursor, limit=limit)

    async def change_password(self, username: str, current_password: str, new_password: str) -> None:
        username_key = self._normalize_username(username)
        user = await self.user_repository.get_by_username(username_key)
        if not user:
            raise AppError("User not found", "user-not-found", 404)

        if not verify_password(current_password, user.get("password_hash", "")):
            raise AppError("Current password is incorrect", "invalid-current-password", 400)

        updated = await self.user_repository.set_password(username_key, hash_password(new_password))
        if not updated:
            raise AppError("Unable to change password", "change-password-failed", 500)

    async def request_email_change_code(self, username: str, email: str) -> dict:
        username_key = self._normalize_username(username)
        next_email = self._normalize_identity(email)
        if not next_email:
            raise AppError("Email is required", "email-required", 400)

        user = await self.user_repository.get_by_username(username_key)
        if not user:
            raise AppError("User not found", "user-not-found", 404)

        existing = await self.user_repository.get_by_email(next_email)
        if existing and self._normalize_username(existing.get("username", "")) != username_key:
            raise AppError("Email is already in use", "email-exists", 409)

        throttle_key = self._email_change_throttle_key(username_key, next_email)
        throttled = await self.auth_service.session_store.get_json(throttle_key)
        if throttled:
            raise AppError(
                "Please wait before requesting a new code",
                "settings-email-change-throttled",
                429,
            )

        await self.auth_service.session_store.set_json(
            key=throttle_key,
            value={"requested_at": datetime.now(timezone.utc).isoformat()},
            ttl_seconds=self.settings.settings_email_change_resend_cooldown_seconds,
        )

        otp = generate_otp()
        otp_key = self._email_change_otp_key(username_key, next_email)
        await self.auth_service.session_store.set_json(
            key=otp_key,
            value={
                "username": username_key,
                "email": next_email,
                "otp": otp,
                "requested_at": datetime.now(timezone.utc).isoformat(),
            },
            ttl_seconds=self.settings.settings_email_change_otp_ttl_seconds,
        )

        try:
            delivered = await self.auth_service.deliver_code(
                to_email=next_email,
                purpose="email-change",
                otp=otp,
                ttl_seconds=self.settings.settings_email_change_otp_ttl_seconds,
                strict=True,
            )
        except AppError:
            await self.auth_service.session_store.delete_key(otp_key)
            await self.auth_service.session_store.delete_key(throttle_key)
            raise

        response = {
            "otp_length": self.EMAIL_CHANGE_OTP_LENGTH,
            "expires_in_seconds": self.settings.settings_email_change_otp_ttl_seconds,
            "resend_after_seconds": self.settings.settings_email_change_resend_cooldown_seconds,
        }
        if self.settings.server_mode == "development" and not delivered:
            response["dev_otp"] = otp

        return response

    async def verify_email_change_code(self, username: str, email: str, otp: str) -> dict:
        username_key = self._normalize_username(username)
        next_email = self._normalize_identity(email)
        otp_key = self._email_change_otp_key(username_key, next_email)
        session = await self.auth_service.session_store.get_json(otp_key)
        if not session:
            raise AppError("Invalid or expired code", "invalid-or-expired-otp", 400)

        if not await check_otp(
            self.auth_service.session_store,
            otp_key,
            session,
            otp,
            self.settings.settings_email_change_otp_ttl_seconds,
        ):
            raise AppError("Invalid or expired code", "invalid-or-expired-otp", 400)

        verification_token = str(uuid4())
        await self.auth_service.session_store.set_json(
            key=self._email_change_verified_key(verification_token),
            value={
                "username": username_key,
                "email": next_email,
                "verified_at": datetime.now(timezone.utc).isoformat(),
            },
            ttl_seconds=self.settings.settings_email_change_verify_token_ttl_seconds,
        )
        await self.auth_service.session_store.delete_key(otp_key)

        return {
            "email_verification_token": verification_token,
            "expires_in_seconds": self.settings.settings_email_change_verify_token_ttl_seconds,
        }

    async def update_email(self, username: str, email: str, email_verification_token: str) -> dict:
        username_key = self._normalize_username(username)
        next_email = self._normalize_identity(email)
        verification_token = str(email_verification_token or "").strip()
        if not next_email:
            raise AppError("Email is required", "email-required", 400)
        if not verification_token:
            raise AppError("Email verification required", "email-not-verified", 400)

        verified_session = await self.auth_service.session_store.get_json(
            self._email_change_verified_key(verification_token)
        )
        if not verified_session:
            raise AppError("Email verification required", "email-not-verified", 400)

        verified_email = self._normalize_identity(verified_session.get("email") or "")
        verified_username = self._normalize_username(verified_session.get("username") or "")
        if verified_email != next_email or verified_username != username_key:
            raise AppError("Email verification does not match", "email-verification-mismatch", 400)

        existing = await self.user_repository.get_by_email(next_email)
        if existing and self._normalize_username(existing.get("username", "")) != username_key:
            raise AppError("Email is already in use", "email-exists", 409)

        updated = await self.user_repository.update_user(username_key, {"email": next_email})
        if not updated:
            raise AppError("User not found", "user-not-found", 404)

        await self.auth_service.session_store.delete_key(self._email_change_verified_key(verification_token))

        return {
            "email": next_email,
        }

    async def deactivate_account(self, username: str) -> dict:
        username_key = self._normalize_username(username)
        updated = await self.user_repository.update_user(
            username_key,
            {
                "is_active": False,
                "deactivated_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        if not updated:
            raise AppError("User not found", "user-not-found", 404)

        revoked = await self.auth_service.logout_all_for_username(username_key)
        return {
            "username": username_key,
            "is_active": False,
            "revoked_sessions": revoked,
        }

    async def delete_account(self, username: str) -> dict:
        username_key = self._normalize_username(username)
        user = await self.user_repository.get_by_username(username_key)
        if not user:
            raise AppError("User not found", "user-not-found", 404)

        revoked = await self.auth_service.logout_all_for_username(username_key)
        await self.profile_service.cleanup_user_data(username_key)

        if self.settings_collection is not None:
            await self.settings_collection.delete_one({"username": username_key})
        else:
            self._memory_settings.pop(username_key, None)

        deleted = await self.user_repository.delete_user(username_key)
        if not deleted:
            raise AppError("Unable to delete account", "delete-account-failed", 500)

        return {
            "username": username_key,
            "deleted": True,
            "revoked_sessions": revoked,
        }
