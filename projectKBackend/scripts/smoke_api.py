#!/usr/bin/env python3
from __future__ import annotations

import argparse
import asyncio
import uuid
from dataclasses import dataclass

import httpx


@dataclass
class SmokeConfig:
    base_url: str
    identity: str
    password: str
    latitude: float
    longitude: float
    radius: int
    timeout_seconds: float


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Voice Drop backend API smoke checks.")
    parser.add_argument("--base-url", required=True, help="Backend base URL, example: https://api.voice-drop.app")
    parser.add_argument(
        "--identity",
        required=True,
        help="Login identity (username or email) for a staging test account.",
    )
    parser.add_argument("--password", required=True, help="Password for the staging test account.")
    parser.add_argument("--latitude", type=float, default=41.8781, help="Nearby query latitude.")
    parser.add_argument("--longitude", type=float, default=-87.6298, help="Nearby query longitude.")
    parser.add_argument("--radius", type=int, default=250, help="Nearby query radius in meters.")
    parser.add_argument("--timeout", type=float, default=20.0, help="HTTP timeout in seconds.")
    return parser


def normalize_base_url(value: str) -> str:
    return value.rstrip("/")


def parse_success_payload(response: httpx.Response) -> dict:
    response.raise_for_status()
    payload = response.json()
    if payload.get("status") != "success":
        raise RuntimeError(f"Expected success envelope, got: {payload}")
    return payload.get("data") if isinstance(payload.get("data"), dict) else {}


async def run_smoke(config: SmokeConfig) -> None:
    device_id = f"smoke-{uuid.uuid4()}"
    headers = {"X-Device-ID": device_id}

    async with httpx.AsyncClient(base_url=config.base_url, timeout=config.timeout_seconds) as client:
        print("1/6 health check")
        health_data = parse_success_payload(await client.get("/health"))
        print(
            f"   health ok: service={health_data.get('service')} mode={health_data.get('mode')} "
            f"mongo_connected={health_data.get('mongo_connected')}"
        )

        print("2/6 login")
        login_data = parse_success_payload(
            await client.post(
                "/api/auth/login",
                json={"input": config.identity, "password": config.password},
                headers=headers,
            )
        )
        access_token = login_data.get("access_token")
        refresh_token = login_data.get("refresh_token")
        if not access_token or not refresh_token:
            raise RuntimeError("Login response missing access/refresh token.")
        auth_headers = {**headers, "Authorization": f"Bearer {access_token}"}
        print("   login ok")

        print("3/6 auto-login")
        auto_login_data = parse_success_payload(await client.get("/api/auth/auto-login", headers=auth_headers))
        if not auto_login_data.get("username"):
            raise RuntimeError("Auto-login response missing username.")
        print(f"   auto-login ok: username={auto_login_data.get('username')}")

        print("4/6 nearby drops")
        nearby_data = parse_success_payload(
            await client.post(
                "/retrieve-nearby-drops",
                json={
                    "latitude": config.latitude,
                    "longitude": config.longitude,
                    "radius": config.radius,
                    "limit": 5,
                },
                headers=auth_headers,
            )
        )
        drops = nearby_data.get("drops") if isinstance(nearby_data.get("drops"), list) else []
        print(f"   nearby ok: drops={len(drops)}")

        print("5/6 settings fetch")
        settings_data = parse_success_payload(await client.get("/api/settings", headers=auth_headers))
        if not settings_data.get("account"):
            raise RuntimeError("Settings payload missing account section.")
        print("   settings ok")

        print("6/10 device token")
        parse_success_payload(
            await client.post(
                "/notifications/device-token",
                json={
                    "onesignal_subscription_id": "smoke-subscription-id",
                    "external_user_id": auto_login_data.get("username"),
                    "platform": "smoke",
                    "is_active": True,
                },
                headers=auth_headers,
            )
        )
        print("   device token ok")

        print("7/10 notifications list")
        notifications_data = parse_success_payload(await client.get("/notifications", headers=auth_headers))
        _ = notifications_data.get("items") if isinstance(notifications_data, dict) else []
        print("   notifications list ok")

        print("8/10 notifications unread")
        unread_data = parse_success_payload(await client.get("/notifications/unread-count", headers=auth_headers))
        _ = int(unread_data.get("count") or 0)
        print("   notifications unread ok")

        print("9/10 notification preferences")
        parse_success_payload(
            await client.put(
                "/settings/notifications",
                json={"push_new_follower": True, "inapp_new_follower": True},
                headers=auth_headers,
            )
        )
        print("   notification preferences ok")

        print("10/10 logout")
        parse_success_payload(await client.post("/api/auth/logout", json={}, headers=auth_headers))
        print("   logout ok")


def main() -> int:
    args = build_parser().parse_args()
    config = SmokeConfig(
        base_url=normalize_base_url(args.base_url),
        identity=args.identity,
        password=args.password,
        latitude=args.latitude,
        longitude=args.longitude,
        radius=args.radius,
        timeout_seconds=args.timeout,
    )
    try:
        asyncio.run(run_smoke(config))
    except Exception as exc:
        print(f"\nSmoke failed: {exc}")
        return 1
    print("\nVoice Drop API smoke passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
