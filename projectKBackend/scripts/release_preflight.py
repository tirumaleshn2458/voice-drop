#!/usr/bin/env python3
from __future__ import annotations

import argparse
import os
import sys
from typing import List

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from app.core.config import Settings
from app.main import _validate_startup_configuration


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Voice Drop backend release preflight checks.")
    parser.add_argument(
        "--mode",
        choices=["development", "staging", "production"],
        default="production",
        help="Configuration mode to validate (default: production).",
    )
    return parser


def run_mode_specific_checks(settings: Settings) -> List[str]:
    warnings: List[str] = []
    if settings.server_mode in {"staging", "production"}:
        if not settings.google_client_ids:
            warnings.append("GOOGLE_CLIENT_IDS is empty. Google social login will be unavailable.")
        if not settings.apple_client_audience:
            warnings.append("APPLE_CLIENT_AUDIENCE is empty. Apple social login will be unavailable.")
        if not settings.aws_s3_upload_bucket:
            warnings.append(
                "AWS_S3_UPLOAD_BUCKET is empty. Audio uploads will fail because S3 is required."
            )
        if not settings.aws_cloudfront_base_url:
            warnings.append(
                "AWS_CLOUDFRONT_BASE_URL is empty. Audio uploads/streaming are expected to use CloudFront and may fail."
            )
        if not settings.onesignal_app_id:
            warnings.append("ONESIGNAL_APP_ID is empty. Push notifications cannot be sent.")
        if not settings.onesignal_rest_api_key:
            warnings.append("ONESIGNAL_REST_API_KEY is empty. Push notifications cannot be sent.")
        if not settings.moderation_api_token:
            warnings.append("MODERATION_API_TOKEN is empty. Moderation status update endpoints are not secured.")
        if not settings.smtp_host or not settings.smtp_from_email:
            warnings.append(
                "SMTP_HOST or SMTP_FROM_EMAIL is empty. One-time codes cannot be emailed, and staging/production will refuse to start."
            )
        if settings.server_mode == "staging":
            if not (settings.redis_url_staging or settings.redis_url_production):
                warnings.append("REDIS_URL_STAGING/REDIS_URL_PRODUCTION is empty. Session store will fall back to in-memory.")
        elif not settings.redis_url_production:
            warnings.append("REDIS_URL_PRODUCTION is empty. Session store will fall back to in-memory.")
    return warnings


def main() -> int:
    args = build_parser().parse_args()
    os.environ["SERVER_MODE"] = args.mode

    try:
        settings = Settings()
    except Exception as exc:
        print(f"Failed to load settings: {exc}")
        return 1

    print(f"Running backend preflight with SERVER_MODE={settings.server_mode}")
    print(f"App name: {settings.app_name}")
    print(f"Port: {settings.port}")

    errors: List[str] = []
    if settings.server_mode in {"staging", "production"}:
        try:
            _validate_startup_configuration(settings, logger=type("L", (), {"error": lambda *_a, **_k: None})())
        except Exception as exc:
            errors.append(str(exc))

    warnings = run_mode_specific_checks(settings)

    if errors:
        print("\nPreflight failed:")
        for issue in errors:
            print(f"- {issue}")
        if warnings:
            print("\nWarnings:")
            for issue in warnings:
                print(f"- {issue}")
        return 1

    print("\nBackend preflight passed.")
    if warnings:
        print("\nWarnings:")
        for issue in warnings:
            print(f"- {issue}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
