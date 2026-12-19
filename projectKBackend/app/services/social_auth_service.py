import json
import time
from urllib.request import urlopen

from jose import JWTError, jwt

from app.core.config import Settings
from app.core.errors import AppError


class SocialAuthService:
    def __init__(self, settings: Settings, logger) -> None:
        self.settings = settings
        self.logger = logger
        self._apple_jwks_cache: list[dict] = []
        self._apple_jwks_expiry_epoch: float = 0.0

    def verify_google_token(self, token: str, expected_email: str | None = None) -> dict:
        if not self.settings.google_client_ids:
            raise AppError(
                "Google authentication is not configured",
                "google-auth-not-configured",
                503,
            )

        try:
            from google.auth.transport import requests
            from google.oauth2 import id_token
        except Exception as exc:
            raise AppError("Google auth dependency missing", "google-auth-misconfigured", 500) from exc

        try:
            payload = id_token.verify_oauth2_token(token, requests.Request(), audience=None)
            audience = payload.get("aud")
            if audience not in self.settings.google_client_ids:
                raise AppError("Invalid Google audience", "google-token-invalid", 401)
            email = (payload.get("email") or "").lower()
            if not email:
                raise AppError("Google token missing email", "google-token-invalid", 401)
            if expected_email and email != expected_email.lower():
                raise AppError("Google email mismatch", "google-token-invalid", 401)
            provider_user_id = str(payload.get("sub") or "").strip()
            if not provider_user_id:
                raise AppError("Google token missing subject", "google-token-invalid", 401)

            full_name = str(payload.get("name") or "").strip() or None
            return {
                "email": email,
                "provider_user_id": provider_user_id,
                "full_name": full_name,
            }
        except AppError:
            raise
        except Exception as exc:
            raise AppError("Unable to verify Google token", "google-token-invalid", 401) from exc

    def _load_apple_jwks(self) -> list[dict]:
        now_epoch = time.time()
        if self._apple_jwks_cache and now_epoch < self._apple_jwks_expiry_epoch:
            return self._apple_jwks_cache

        try:
            with urlopen("https://appleid.apple.com/auth/keys", timeout=5) as response:
                payload = json.loads(response.read().decode("utf-8"))
            keys = payload.get("keys") or []
            if not isinstance(keys, list) or len(keys) == 0:
                raise ValueError("No JWKS keys returned")
        except Exception as exc:
            raise AppError("Unable to load Apple signing keys", "apple-token-invalid", 401) from exc

        self._apple_jwks_cache = [key for key in keys if isinstance(key, dict)]
        self._apple_jwks_expiry_epoch = now_epoch + 60 * 60
        return self._apple_jwks_cache

    def verify_apple_token(self, token: str, expected_email: str | None = None) -> dict:
        if not self.settings.apple_client_audience:
            raise AppError(
                "Apple authentication is not configured",
                "apple-auth-not-configured",
                503,
            )

        try:
            header = jwt.get_unverified_header(token)
            key_id = str(header.get("kid") or "")
            all_keys = self._load_apple_jwks()
            candidate_keys = [key for key in all_keys if key.get("kid") == key_id] if key_id else all_keys

            verified_claims = None
            for jwk_key in candidate_keys:
                try:
                    verified_claims = jwt.decode(
                        token,
                        jwk_key,
                        algorithms=["RS256"],
                        audience=self.settings.apple_client_audience,
                        issuer="https://appleid.apple.com",
                    )
                    break
                except JWTError:
                    continue

            if not isinstance(verified_claims, dict):
                raise AppError("Invalid Apple token", "apple-token-invalid", 401)

            email_from_token = str(verified_claims.get("email") or "").strip().lower() or None
            normalized_expected = str(expected_email or "").strip().lower() or None
            if normalized_expected and email_from_token and normalized_expected != email_from_token:
                raise AppError("Apple email mismatch", "apple-token-invalid", 401)

            resolved_email = email_from_token or normalized_expected
            if not resolved_email:
                raise AppError("Apple token missing email", "apple-token-invalid", 401)

            provider_user_id = str(verified_claims.get("sub") or "").strip()
            if not provider_user_id:
                raise AppError("Apple token missing subject", "apple-token-invalid", 401)

            return {
                "email": resolved_email,
                "provider_user_id": provider_user_id,
                "full_name": None,
            }
        except AppError:
            raise
        except JWTError as exc:
            raise AppError("Invalid Apple token", "apple-token-invalid", 401) from exc
