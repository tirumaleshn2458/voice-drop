from __future__ import annotations

import json
from typing import Any

import httpx


class OneSignalPushService:
    def __init__(
        self,
        *,
        settings,
        logger,
    ) -> None:
        self.settings = settings
        self.logger = logger

    @property
    def _base_url(self) -> str:
        return (self.settings.onesignal_api_base_url or "https://api.onesignal.com").rstrip("/")

    def is_configured(self) -> bool:
        return bool(
            (self.settings.onesignal_app_id or "").strip()
            and (self.settings.onesignal_rest_api_key or "").strip()
        )

    async def send_push(
        self,
        *,
        external_user_id: str | None,
        subscription_ids: list[str] | None,
        title: str,
        body: str,
        data: dict[str, Any],
    ) -> bool:
        if not self.is_configured():
            return False

        app_id = str(self.settings.onesignal_app_id or "").strip()
        api_key = str(self.settings.onesignal_rest_api_key or "").strip()
        ext_id = str(external_user_id or "").strip()
        sub_ids = [str(item or "").strip() for item in (subscription_ids or []) if str(item or "").strip()]

        payload: dict[str, Any] = {
            "app_id": app_id,
            "headings": {"en": title},
            "contents": {"en": body},
            "data": data,
            "target_channel": "push",
        }

        if ext_id:
            payload["include_aliases"] = {"external_id": [ext_id]}
        elif sub_ids:
            payload["include_subscription_ids"] = sub_ids[:20000]
        else:
            return False

        url = f"{self._base_url}/notifications"
        headers = {
            "Authorization": f"Key {api_key}",
            "Content-Type": "application/json",
        }

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(url, headers=headers, json=payload)
        except Exception as exc:
            self.logger.warning("notifications.push.request_failed", extra={"error": str(exc)})
            return False

        if response.status_code < 200 or response.status_code >= 300:
            self.logger.warning(
                "notifications.push.non_success",
                extra={
                    "status_code": response.status_code,
                    "response": response.text[:500],
                },
            )
            return False

        try:
            response_json = response.json()
        except json.JSONDecodeError:
            response_json = {}

        self.logger.info(
            "notifications.push.sent",
            extra={
                "onesignal_id": response_json.get("id"),
                "external_user_id": ext_id,
                "subscription_id_count": len(sub_ids),
            },
        )
        return True
