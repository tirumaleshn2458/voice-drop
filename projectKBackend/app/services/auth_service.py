from datetime import datetime, timezone
from uuid import uuid4

from app.core.errors import AppError
from app.core.security import hash_password, verify_password
from app.schemas.auth import (
    ForgotPasswordConfirmRequest,
    ForgotPasswordStartRequest,
    ForgotPasswordVerifyRequest,
    LoginRequest,
    RegisterEmailCodeRequest,
    RegisterEmailVerifyRequest,
    RegisterRequest,
)
from app.services.email_service import EmailDeliveryError
from app.services.otp import check_otp, generate_otp
from app.services.token_service import TokenService


PROFILE_EMOJI_POOL = ["😀", "😎", "🤘", "🔥", "🚀", "✨", "🎧", "🎤", "🦊", "🐺", "🐯", "🐼"]
FORGOT_PASSWORD_OTP_LENGTH = 6
FORGOT_PASSWORD_RESEND_COOLDOWN_SECONDS = 30
FORGOT_PASSWORD_VERIFY_TOKEN_TTL_SECONDS = 10 * 60
REGISTER_EMAIL_OTP_LENGTH = 6
REGISTER_EMAIL_RESEND_COOLDOWN_SECONDS = 30


class AuthService:
    def __init__(
        self,
        *,
        settings,
        logger,
        user_repository,
        session_store,
        token_service: TokenService,
        email_service=None,
    ) -> None:
        self.settings = settings
        self.logger = logger
        self.user_repository = user_repository
        self.session_store = session_store
        self.token_service = token_service
        self.email_service = email_service

    async def deliver_code(
        self, *, to_email: str, purpose: str, otp: str, ttl_seconds: int, strict: bool
    ) -> bool:
        """Email a one-time code. Returns True if it was sent.

        With strict=True a delivery failure raises, so the caller can tell the person.
        With strict=False it is only logged, so the response cannot reveal whether an account exists.
        """
        if self.email_service is None or not self.email_service.configured:
            return False
        try:
            await self.email_service.send_code(
                to_email=to_email, purpose=purpose, otp=otp, ttl_seconds=ttl_seconds
            )
        except EmailDeliveryError:
            if strict:
                raise AppError(
                    "We could not send the code. Please try again.", "email-delivery-failed", 502
                )
            return False
        return True

    def _default_emoji(self, username: str) -> str:
        normalized = (username or "").strip().lower()
        if not normalized:
            return "🫧"
        hash_sum = sum(ord(ch) for ch in normalized)
        return PROFILE_EMOJI_POOL[hash_sum % len(PROFILE_EMOJI_POOL)]

    def _is_setup_completed(self, user: dict) -> bool:
        if user.get("setup_completed") is None:
            return True
        return bool(user.get("setup_completed"))

    def _build_session_payload(self, user: dict, *, is_fallback_login: bool = False) -> dict:
        username = user["username"]
        full_name = user.get("full_name")
        normalized_full_name = str(full_name).strip() if isinstance(full_name, str) else ""
        setup_completed = self._is_setup_completed(user)
        return {
            "username": username,
            "email": user["email"],
            "full_name": normalized_full_name or None,
            "display_name": normalized_full_name or username,
            "emoji": user.get("emoji") or user.get("avatar_emoji") or self._default_emoji(username),
            "auth_provider": user.get("auth_provider", "local"),
            "setup_completed": setup_completed,
            "needs_setup": not setup_completed,
            "is_fallback_login": is_fallback_login,
        }

    async def _ensure_fallback_user(self) -> dict:
        username = self.settings.fallback_username.lower()
        email = self.settings.fallback_email.lower()

        user = await self.user_repository.get_by_username(username)
        if user:
            return user

        hashed = hash_password(self.settings.fallback_password)
        user = await self.user_repository.create_user(
            {
                "username": username,
                "email": email,
                "password_hash": hashed,
                "full_name": "ProjectK Bootstrap User",
                "bio": "Development bootstrap account",
                "avatar_url": None,
                "emoji": self._default_emoji(username),
                "auth_provider": "fallback",
                "setup_completed": True,
                "is_active": True,
                "is_private": False,
                "deactivated_at": None,
            }
        )
        self.logger.warning("auth.fallback.user_created")
        return user

    def _ensure_user_active(self, user: dict) -> None:
        if not bool(user.get("is_active", True)):
            raise AppError("Account is deactivated", "account-inactive", 403)

    async def _issue_session(self, user: dict, device_id: str, is_fallback_login: bool = False) -> dict:
        self._ensure_user_active(user)

        session_id = str(uuid4())
        token_pair = self.token_service.issue_token_pair(user["username"], device_id, session_id)

        refresh_payload = token_pair["refresh_payload"]
        session_data = {
            "session_id": session_id,
            "username": user["username"],
            "email": user["email"],
            "device_id": device_id,
            "refresh_jti": refresh_payload.get("jti"),
            "refresh_exp": refresh_payload.get("exp"),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "is_fallback_login": is_fallback_login,
        }

        await self.session_store.set_json(
            key=f"session:{session_id}",
            value=session_data,
            ttl_seconds=self.settings.session_ttl_seconds,
        )
        await self.session_store.set_json(
            key=f"session-index:{user['username']}:{device_id}",
            value={"session_id": session_id},
            ttl_seconds=self.settings.session_ttl_seconds,
        )
        await self.session_store.add_user_session(
            username=user["username"],
            session_id=session_id,
            ttl_seconds=self.settings.session_ttl_seconds,
        )

        return {
            "access_token": token_pair["access_token"],
            "refresh_token": token_pair["refresh_token"],
            "session": self._build_session_payload(user, is_fallback_login=is_fallback_login),
        }

    def _resolve_device_id(self, device_id: str | None) -> str:
        clean = (device_id or "").strip()
        if clean:
            return clean
        return self.settings.default_device_id

    def _normalize_identity(self, value: str) -> str:
        return (value or "").strip().lower()

    def _forgot_password_session_key_for_username(self, username: str) -> str:
        return f"password-reset:otp:{self._normalize_identity(username)}"

    def _forgot_password_throttle_key_for_identity(self, identity: str) -> str:
        return f"password-reset:throttle:{self._normalize_identity(identity)}"

    def _forgot_password_verified_key(self, reset_token: str) -> str:
        return f"password-reset:verified:{reset_token}"

    def _register_email_otp_key_for_email(self, email: str) -> str:
        return f"register:email-otp:{self._normalize_identity(email)}"

    def _register_email_throttle_key_for_email(self, email: str) -> str:
        return f"register:email-throttle:{self._normalize_identity(email)}"

    def _register_email_verified_key(self, verification_token: str) -> str:
        return f"register:email-verified:{verification_token}"

    def _should_use_fallback(self, payload: LoginRequest, user_exists: bool) -> bool:
        if self.settings.server_mode != "development" or not self.settings.allow_dev_fallback_login:
            return False

        missing_credentials = not (payload.input and payload.password)
        return missing_credentials or not user_exists

    async def register(self, payload: RegisterRequest, device_id: str | None) -> dict:
        username = payload.username.strip().lower()
        email = payload.email.strip().lower()
        verification_token = str(payload.email_verification_token or "").strip()

        verified_session = await self.session_store.get_json(self._register_email_verified_key(verification_token))
        if not verified_session:
            raise AppError("Email verification required", "email-not-verified", 400)

        verified_email = self._normalize_identity(verified_session.get("email") or "")
        if verified_email != email:
            raise AppError("Email verification does not match", "email-verification-mismatch", 400)

        if await self.user_repository.get_by_username(username):
            raise AppError("Username is already in use", "username-exists", 409)
        if await self.user_repository.get_by_email(email):
            raise AppError("Email is already in use", "email-exists", 409)

        user = await self.user_repository.create_user(
            {
                "username": username,
                "email": email,
                "password_hash": hash_password(payload.password),
                "full_name": payload.full_name,
                "bio": payload.bio or "",
                "avatar_url": None,
                "emoji": payload.emoji or self._default_emoji(username),
                "auth_provider": "local",
                "setup_completed": True,
                "is_active": True,
                "is_private": False,
                "deactivated_at": None,
            }
        )
        session_payload = await self._issue_session(user, self._resolve_device_id(device_id))
        await self.session_store.delete_key(self._register_email_verified_key(verification_token))
        return session_payload

    async def check_username_availability(self, username: str) -> dict:
        normalized_username = self._normalize_identity(username)
        existing = await self.user_repository.get_by_username(normalized_username)
        return {
            "username": normalized_username,
            "available": existing is None,
        }

    async def request_register_email_code(self, payload: RegisterEmailCodeRequest) -> dict:
        email = self._normalize_identity(payload.email)

        if await self.user_repository.get_by_email(email):
            raise AppError("Email is already in use", "email-exists", 409)

        throttle_key = self._register_email_throttle_key_for_email(email)
        throttled = await self.session_store.get_json(throttle_key)
        if throttled:
            raise AppError(
                "Please wait before requesting a new code",
                "register-email-throttled",
                429,
            )

        await self.session_store.set_json(
            key=throttle_key,
            value={"requested_at": datetime.now(timezone.utc).isoformat()},
            ttl_seconds=REGISTER_EMAIL_RESEND_COOLDOWN_SECONDS,
        )

        otp = generate_otp()
        otp_key = self._register_email_otp_key_for_email(email)
        await self.session_store.set_json(
            key=otp_key,
            value={
                "email": email,
                "otp": otp,
                "requested_at": datetime.now(timezone.utc).isoformat(),
            },
            ttl_seconds=self.settings.register_email_otp_ttl_seconds,
        )

        try:
            delivered = await self.deliver_code(
                to_email=email,
                purpose="register",
                otp=otp,
                ttl_seconds=self.settings.register_email_otp_ttl_seconds,
                strict=True,
            )
        except AppError:
            await self.session_store.delete_key(otp_key)
            await self.session_store.delete_key(throttle_key)
            raise

        response = {
            "otp_length": REGISTER_EMAIL_OTP_LENGTH,
            "expires_in_seconds": self.settings.register_email_otp_ttl_seconds,
            "resend_after_seconds": REGISTER_EMAIL_RESEND_COOLDOWN_SECONDS,
        }
        if self.settings.server_mode == "development" and not delivered:
            response["dev_otp"] = otp
        return response

    async def verify_register_email_code(self, payload: RegisterEmailVerifyRequest) -> dict:
        email = self._normalize_identity(payload.email)
        otp_key = self._register_email_otp_key_for_email(email)
        session = await self.session_store.get_json(otp_key)
        if not session:
            raise AppError("Invalid or expired code", "invalid-or-expired-otp", 400)

        if not await check_otp(
            self.session_store, otp_key, session, payload.otp, self.settings.register_email_otp_ttl_seconds
        ):
            raise AppError("Invalid or expired code", "invalid-or-expired-otp", 400)

        verification_token = str(uuid4())
        await self.session_store.set_json(
            key=self._register_email_verified_key(verification_token),
            value={
                "email": email,
                "verified_at": datetime.now(timezone.utc).isoformat(),
            },
            ttl_seconds=self.settings.register_email_verify_token_ttl_seconds,
        )
        await self.session_store.delete_key(otp_key)

        return {
            "email_verification_token": verification_token,
            "expires_in_seconds": self.settings.register_email_verify_token_ttl_seconds,
        }

    async def login(self, payload: LoginRequest, device_id: str | None) -> dict:
        identity = (payload.input or "").strip().lower()
        password = payload.password or ""
        resolved_device_id = self._resolve_device_id(device_id)

        user = await self.user_repository.get_by_identity(identity) if identity else None

        if self._should_use_fallback(payload, user_exists=bool(user)):
            fallback_user = await self._ensure_fallback_user()
            return await self._issue_session(fallback_user, resolved_device_id, is_fallback_login=True)

        if not user or not password or not verify_password(password, user.get("password_hash", "")):
            raise AppError("Account not found or invalid credentials", "invalid-credentials", 401)

        self._ensure_user_active(user)
        return await self._issue_session(user, resolved_device_id)

    async def social_login(
        self,
        *,
        email: str | None,
        provider: str,
        provider_user_id: str | None,
        full_name: str | None,
        device_id: str | None,
    ) -> dict:
        provider_key = (provider or "").strip().lower()
        provider_subject = (provider_user_id or "").strip() or None
        normalized_email = (email or "").strip().lower() or None
        normalized_full_name = (full_name or "").strip() or None

        existing = None
        if provider_subject:
            existing = await self.user_repository.get_by_provider_subject(provider_key, provider_subject)
        if not existing and normalized_email:
            existing = await self.user_repository.get_by_email(normalized_email)

        if existing:
            self._ensure_user_active(existing)
            updates = {}
            if provider_subject and existing.get("auth_provider_user_id") != provider_subject:
                updates["auth_provider_user_id"] = provider_subject
                updates["auth_provider"] = provider_key
            if normalized_full_name and not str(existing.get("full_name") or "").strip():
                updates["full_name"] = normalized_full_name
            if updates:
                maybe_updated = await self.user_repository.update_user(existing["username"], updates)
                if maybe_updated:
                    existing = maybe_updated
            return await self._issue_session(existing, self._resolve_device_id(device_id))

        if not normalized_email:
            raise AppError("Social account is missing an email", "social-email-missing", 400)

        username_seed = normalized_email.split("@")[0][:24].lower()
        username = f"{username_seed}_{str(uuid4())[:6]}"
        user = await self.user_repository.create_user(
            {
                "username": username,
                "email": normalized_email,
                "password_hash": hash_password(str(uuid4())),
                "full_name": normalized_full_name,
                "bio": "",
                "avatar_url": None,
                "emoji": self._default_emoji(username),
                "auth_provider": provider_key,
                "auth_provider_user_id": provider_subject,
                "setup_completed": False,
                "is_active": True,
                "is_private": False,
                "deactivated_at": None,
            }
        )
        return await self._issue_session(user, self._resolve_device_id(device_id))

    async def complete_setup(self, username: str, *, emoji: str | None, full_name: str | None) -> dict:
        username_key = (username or "").strip().lower()
        user = await self.user_repository.get_by_username(username_key)
        if not user:
            raise AppError("User not found", "user-not-found", 404)
        self._ensure_user_active(user)

        updates: dict = {
            "setup_completed": True,
        }
        normalized_emoji = (emoji or "").strip()
        if normalized_emoji:
            updates["emoji"] = normalized_emoji

        normalized_full_name = (full_name or "").strip()
        updates["full_name"] = normalized_full_name or None

        updated = await self.user_repository.update_user(username_key, updates)
        if not updated:
            raise AppError("Unable to complete account setup", "setup-update-failed", 500)

        return self._build_session_payload(updated)

    async def auto_login(self, access_token: str) -> dict:
        payload = self.token_service.decode_access_token(access_token)

        if await self.session_store.is_blacklisted(payload.get("jti")):
            raise AppError("Token has been revoked", "token-revoked", 401)

        session_id = payload.get("session_id")
        if not session_id:
            raise AppError("Invalid session", "invalid-session", 401)

        session = await self.session_store.get_json(f"session:{session_id}")

        user = await self.user_repository.get_by_username(payload.get("username", ""))
        if not user:
            raise AppError("User not found", "user-not-found", 404)
        self._ensure_user_active(user)

        return self._build_session_payload(user, is_fallback_login=bool((session or {}).get("is_fallback_login")))

    async def refresh_tokens(self, refresh_token: str, device_id: str | None) -> dict:
        payload = self.token_service.decode_refresh_token(refresh_token)

        jti = payload.get("jti")
        if await self.session_store.is_blacklisted(jti):
            raise AppError("Refresh token has been revoked", "refresh-token-revoked", 401)

        session_id = payload.get("session_id")
        username = payload.get("username")
        token_device_id = payload.get("device_id")
        if not session_id or not username:
            raise AppError("Invalid refresh token", "invalid-refresh-token", 401)

        session = await self.session_store.get_json(f"session:{session_id}")

        resolved_device_id = self._resolve_device_id(device_id)
        if token_device_id != resolved_device_id:
            raise AppError("Device mismatch", "device-mismatch", 401)

        await self.session_store.blacklist_token(jti, self.token_service.refresh_ttl_seconds())

        user = await self.user_repository.get_by_username(username)
        if not user:
            raise AppError("User not found", "user-not-found", 404)
        self._ensure_user_active(user)

        return await self._issue_session(user, resolved_device_id, bool((session or {}).get("is_fallback_login")))

    async def logout(self, access_token: str) -> None:
        payload = self.token_service.decode_access_token(access_token, allow_expired=True)

        jti = payload.get("jti")
        refresh_ttl = self.token_service.refresh_ttl_seconds()
        access_ttl = self.token_service.access_ttl_seconds()

        if jti:
            await self.session_store.blacklist_token(jti, access_ttl)

        session_id = payload.get("session_id")
        username = (payload.get("username") or "").strip().lower()
        if session_id:
            session = await self.session_store.get_json(f"session:{session_id}")
            if session and session.get("refresh_jti"):
                await self.session_store.blacklist_token(session["refresh_jti"], refresh_ttl)
            await self.session_store.delete_key(f"session:{session_id}")
            if username:
                await self.session_store.remove_user_session(username, session_id)

    async def logout_all_for_username(self, username: str) -> int:
        username_key = (username or "").strip().lower()
        if not username_key:
            return 0

        refresh_ttl = self.token_service.refresh_ttl_seconds()
        session_ids = await self.session_store.get_user_sessions(username_key)
        revoked = 0
        for session_id in session_ids:
            if not session_id:
                continue
            session = await self.session_store.get_json(f"session:{session_id}")
            if session and session.get("refresh_jti"):
                await self.session_store.blacklist_token(session["refresh_jti"], refresh_ttl)
            await self.session_store.delete_key(f"session:{session_id}")
            await self.session_store.remove_user_session(username_key, session_id)
            revoked += 1

        await self.session_store.clear_user_sessions(username_key)
        return revoked

    async def logout_all(self, access_token: str) -> dict:
        payload = self.token_service.decode_access_token(access_token, allow_expired=True)
        username = (payload.get("username") or "").strip().lower()
        if not username:
            raise AppError("Invalid session", "invalid-session", 401)

        access_jti = payload.get("jti")
        if access_jti:
            await self.session_store.blacklist_token(access_jti, self.token_service.access_ttl_seconds())

        revoked = await self.logout_all_for_username(username)
        return {
            "username": username,
            "revoked_sessions": revoked,
        }

    async def forgot_password_start(self, payload: ForgotPasswordStartRequest) -> dict:
        identity = self._normalize_identity(payload.input)
        throttle_key = self._forgot_password_throttle_key_for_identity(identity)
        throttled = await self.session_store.get_json(throttle_key)
        if throttled:
            raise AppError(
                "Please wait before requesting a new code",
                "password-reset-throttled",
                429,
            )

        await self.session_store.set_json(
            key=throttle_key,
            value={"requested_at": datetime.now(timezone.utc).isoformat()},
            ttl_seconds=FORGOT_PASSWORD_RESEND_COOLDOWN_SECONDS,
        )

        user = await self.user_repository.get_by_identity(identity)
        if not user or not bool(user.get("is_active", True)):
            return {
                "delivery": "if-account-exists",
                "otp_length": FORGOT_PASSWORD_OTP_LENGTH,
                "expires_in_seconds": self.settings.forgot_password_otp_ttl_seconds,
                "resend_after_seconds": FORGOT_PASSWORD_RESEND_COOLDOWN_SECONDS,
            }

        otp = generate_otp()
        otp_key = self._forgot_password_session_key_for_username(user["username"])
        await self.session_store.set_json(
            key=otp_key,
            value={
                "username": user["username"],
                "otp": otp,
                "requested_at": datetime.now(timezone.utc).isoformat(),
            },
            ttl_seconds=self.settings.forgot_password_otp_ttl_seconds,
        )

        delivered = await self.deliver_code(
            to_email=str(user.get("email") or ""),
            purpose="password-reset",
            otp=otp,
            ttl_seconds=self.settings.forgot_password_otp_ttl_seconds,
            strict=False,
        )
        self.logger.info(f"auth.reset.otp.generated username={user['username']} delivered={delivered}")
        response = {
            "delivery": "if-account-exists",
            "otp_length": FORGOT_PASSWORD_OTP_LENGTH,
            "expires_in_seconds": self.settings.forgot_password_otp_ttl_seconds,
            "resend_after_seconds": FORGOT_PASSWORD_RESEND_COOLDOWN_SECONDS,
        }
        if self.settings.server_mode == "development" and not delivered:
            response["dev_otp"] = otp
        return response

    async def forgot_password_verify(self, payload: ForgotPasswordVerifyRequest) -> dict:
        identity = self._normalize_identity(payload.input)
        user = await self.user_repository.get_by_identity(identity)
        if not user or not bool(user.get("is_active", True)):
            raise AppError("Invalid or expired code", "invalid-or-expired-otp", 400)

        otp_key = self._forgot_password_session_key_for_username(user["username"])
        session = await self.session_store.get_json(otp_key)
        if not session:
            raise AppError("Invalid or expired code", "invalid-or-expired-otp", 400)

        if not await check_otp(
            self.session_store, otp_key, session, payload.otp, self.settings.forgot_password_otp_ttl_seconds
        ):
            raise AppError("Invalid or expired code", "invalid-or-expired-otp", 400)

        reset_token = str(uuid4())
        await self.session_store.set_json(
            key=self._forgot_password_verified_key(reset_token),
            value={
                "username": user["username"],
                "verified_at": datetime.now(timezone.utc).isoformat(),
            },
            ttl_seconds=FORGOT_PASSWORD_VERIFY_TOKEN_TTL_SECONDS,
        )
        await self.session_store.delete_key(otp_key)

        return {
            "reset_token": reset_token,
            "expires_in_seconds": FORGOT_PASSWORD_VERIFY_TOKEN_TTL_SECONDS,
        }

    async def forgot_password_confirm_with_token(self, payload: ForgotPasswordConfirmRequest) -> None:
        reset_token = str(payload.reset_token or "").strip()
        if not reset_token:
            raise AppError("Reset token is required", "invalid-reset-token", 400)

        session = await self.session_store.get_json(self._forgot_password_verified_key(reset_token))
        if not session:
            raise AppError("Reset session expired", "reset-session-expired", 400)

        username = self._normalize_identity(session.get("username") or "")
        if not username:
            raise AppError("Invalid reset session", "invalid-reset-session", 400)

        updated = await self.user_repository.set_password(username, hash_password(payload.new_password))
        if not updated:
            raise AppError("Unable to reset password", "reset-failed", 500)

        await self.session_store.delete_key(self._forgot_password_verified_key(reset_token))
