from datetime import datetime, timezone
from pathlib import Path
import re

import boto3

from app.core.config import Settings
from app.core.errors import AppError


class AwsUploadService:
    def __init__(self, settings: Settings, logger) -> None:
        self.settings = settings
        self.logger = logger
        self._s3_client = None

    def _is_ready(self) -> bool:
        return bool(
            self.settings.aws_region
            and self.settings.aws_access_key_id
            and self.settings.aws_secret_access_key
            and self.settings.aws_s3_upload_bucket
        )

    def _client(self):
        if self._s3_client is None:
            self._s3_client = boto3.client(
                "s3",
                region_name=self.settings.aws_region,
                aws_access_key_id=self.settings.aws_access_key_id,
                aws_secret_access_key=self.settings.aws_secret_access_key,
            )
        return self._s3_client

    def _sanitize_segment(self, value: str, fallback: str) -> str:
        cleaned = re.sub(r"[^A-Za-z0-9._-]", "-", (value or "").strip())
        cleaned = cleaned.strip(".-/")
        return cleaned or fallback

    def _expected_extension(self, content_type: str | None) -> str | None:
        normalized = (content_type or "").split(";")[0].strip().lower()
        if not normalized:
            return None

        extension_by_content_type = {
            "audio/mp4": "m4a",
            "audio/m4a": "m4a",
            "audio/aac": "m4a",
            "audio/mpeg": "mp3",
            "audio/x-caf": "caf",
        }
        return extension_by_content_type.get(normalized)

    def _extract_extension(self, filename: str | None) -> str:
        raw = (filename or "").strip()
        if "." not in raw:
            return ""
        return raw.rsplit(".", 1)[-1].lower()

    def _normalize_filename_for_content_type(self, filename: str, content_type: str | None) -> str:
        expected_extension = self._expected_extension(content_type)
        if not expected_extension:
            return filename

        base_name, dot, current_extension = filename.rpartition(".")
        if dot:
            if current_extension.lower() == expected_extension:
                return filename
            normalized_base = base_name or "upload"
            return f"{normalized_base}.{expected_extension}"

        return f"{filename}.{expected_extension}"

    def _build_object_key(self, filename: str, folder: str, content_type: str | None = None) -> str:
        safe_folder = self._sanitize_segment(folder, "uploads")
        normalized_filename = self._normalize_filename_for_content_type(filename, content_type)
        safe_filename = self._sanitize_segment(
            normalized_filename,
            f"upload-{int(datetime.now(timezone.utc).timestamp())}.bin",
        )
        return f"{safe_folder}/{safe_filename}"

    def local_upload_root(self) -> Path:
        candidate = Path(self.settings.local_upload_root)
        if candidate.is_absolute():
            return candidate
        return Path(__file__).resolve().parents[2] / candidate

    def build_local_public_url(self, object_key: str) -> str:
        clean_key = object_key.strip("/")
        return f"/api/uploads/local/{clean_key}"

    def _build_s3_public_url(self, object_key: str) -> str:
        region = self.settings.aws_region or "us-east-1"
        bucket = self.settings.aws_s3_upload_bucket
        return f"https://{bucket}.s3.{region}.amazonaws.com/{object_key}"

    def _cloudfront_base_url(self) -> str:
        return (self.settings.aws_cloudfront_base_url or "").strip().rstrip("/")

    def build_stream_public_url(self, object_key: str, *, fallback_url: str | None = None) -> str | None:
        clean_key = (object_key or "").strip("/")
        if not clean_key:
            return fallback_url

        cloudfront_base_url = self._cloudfront_base_url()
        if cloudfront_base_url:
            return f"{cloudfront_base_url}/{clean_key}"

        if self._is_ready():
            return self._build_s3_public_url(clean_key)

        return fallback_url

    def generate_upload_url(self, filename: str, content_type: str, folder: str) -> dict:
        object_key = self._build_object_key(filename, folder, content_type=content_type)
        if not self._is_ready():
            raise AppError(
                "AWS upload service is not configured",
                "aws-not-configured",
                503,
            )

        if not self._cloudfront_base_url():
            raise AppError(
                "CloudFront stream URL is not configured",
                "cloudfront-not-configured",
                503,
            )

        upload_url = self._client().generate_presigned_url(
            ClientMethod="put_object",
            Params={
                "Bucket": self.settings.aws_s3_upload_bucket,
                "Key": object_key,
                "ContentType": content_type,
            },
            ExpiresIn=3600,
        )

        cloudfront_url = self.build_stream_public_url(object_key)
        file_extension = self._extract_extension(object_key)

        return {
            "provider": "s3",
            "upload_url": upload_url,
            "cloudfront_url": cloudfront_url,
            "public_url": cloudfront_url,
            "bucket": self.settings.aws_s3_upload_bucket,
            "s3_key": object_key,
            "object_key": object_key,
            "content_type": content_type,
            "file_extension": file_extension,
            "expires_at": datetime.now(timezone.utc).isoformat(),
        }


class SchedulerService:
    def __init__(self, settings: Settings, logger) -> None:
        self.settings = settings
        self.logger = logger
        self._scheduler_client = None

    def _is_ready(self) -> bool:
        return bool(
            self.settings.aws_region
            and self.settings.aws_access_key_id
            and self.settings.aws_secret_access_key
            and self.settings.aws_scheduler_role_arn
        )

    def _client(self):
        if self._scheduler_client is None:
            self._scheduler_client = boto3.client(
                "scheduler",
                region_name=self.settings.aws_region,
                aws_access_key_id=self.settings.aws_access_key_id,
                aws_secret_access_key=self.settings.aws_secret_access_key,
            )
        return self._scheduler_client

    def schedule_once(self, name: str, run_at_utc, target_arn: str, payload: dict) -> dict:
        if not self._is_ready():
            raise AppError(
                "AWS scheduler service is not configured",
                "scheduler-not-configured",
                503,
            )

        expression = f"at({run_at_utc.strftime('%Y-%m-%dT%H:%M:%S')})"
        request_payload = {
            "Name": name,
            "ScheduleExpression": expression,
            "FlexibleTimeWindow": {"Mode": "OFF"},
            "Target": {
                "Arn": target_arn,
                "RoleArn": self.settings.aws_scheduler_role_arn,
                "Input": str(payload),
            },
            "State": "ENABLED",
        }

        client = self._client()
        try:
            client.get_schedule(Name=name)
            client.update_schedule(**request_payload)
            action = "updated"
        except client.exceptions.ResourceNotFoundException:
            client.create_schedule(**request_payload)
            action = "created"

        return {
            "name": name,
            "action": action,
            "schedule_expression": expression,
            "target_arn": target_arn,
        }
