from app.core.config import Settings
from app.core.security import (
    access_ttl_seconds,
    create_access_token,
    create_refresh_token,
    decode_token,
    refresh_ttl_seconds,
)


class TokenService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def issue_token_pair(self, username: str, device_id: str, session_id: str) -> dict:
        access_token = create_access_token(self.settings, username=username, device_id=device_id, session_id=session_id)
        refresh_token = create_refresh_token(self.settings, username=username, device_id=device_id, session_id=session_id)
        access_payload = self.decode_access_token(access_token)
        refresh_payload = self.decode_refresh_token(refresh_token)
        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "access_payload": access_payload,
            "refresh_payload": refresh_payload,
        }

    def decode_access_token(self, token: str, allow_expired: bool = False) -> dict:
        return decode_token(token, settings=self.settings, token_type="access", allow_expired=allow_expired)

    def decode_refresh_token(self, token: str, allow_expired: bool = False) -> dict:
        return decode_token(token, settings=self.settings, token_type="refresh", allow_expired=allow_expired)

    def access_ttl_seconds(self) -> int:
        return access_ttl_seconds(self.settings)

    def refresh_ttl_seconds(self) -> int:
        return refresh_ttl_seconds(self.settings)
