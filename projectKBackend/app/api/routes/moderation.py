from __future__ import annotations

import hmac
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Header, Request

from app.core.errors import AppError
from app.schemas.moderation import ModerationContentStatusRequest, ModerationReportStatusRequest
from app.utils.response import success_response

try:
    from bson import ObjectId
except Exception:  # pragma: no cover
    ObjectId = None

router = APIRouter(prefix="/api/moderation", tags=["moderation"])


def _normalize(value: str | None) -> str:
    return str(value or "").strip().lower()


def _ensure_moderation_token(request: Request, token: str | None) -> None:
    expected = str(request.app.state.container.settings.moderation_api_token or "").strip()
    provided = str(token or "").strip()
    if not expected or not provided or not hmac.compare_digest(expected, provided):
        raise AppError("Unauthorized moderation request", "moderation-token-invalid", 401)


def _build_id_query(field_name: str, value: str) -> dict[str, Any]:
    clauses: list[dict[str, Any]] = [{field_name: value}]
    if ObjectId is not None:
        try:
            if ObjectId.is_valid(value):
                clauses.append({field_name: ObjectId(value)})
        except Exception:
            pass
    return {"$or": clauses}


@router.post("/reports/{report_id}/status")
async def update_report_status(
    report_id: str,
    payload: ModerationReportStatusRequest,
    request: Request,
    x_moderation_token: str | None = Header(default=None, alias="X-Moderation-Token"),
):
    _ensure_moderation_token(request, x_moderation_token)
    container = request.app.state.container
    service = container.profile_service

    now_iso = datetime.now(timezone.utc).isoformat()
    status = _normalize(payload.status)

    reporter_username = ""
    if service.reports_collection is not None:
        row = await service.reports_collection.find_one(_build_id_query("_id", str(report_id).strip()))
        if not row:
            raise AppError("Report not found", "report-not-found", 404)

        reporter_username = _normalize(
            row.get("reporter_user_id")
            or row.get("reporter")
            or ""
        )

        update_payload = {
            "status": status,
            "updated_at": now_iso,
        }
        if payload.title is not None:
            update_payload["moderation_title"] = str(payload.title).strip()
        if payload.body is not None:
            update_payload["moderation_body"] = str(payload.body).strip()
        if payload.metadata:
            update_payload["moderation_metadata"] = payload.metadata

        await service.reports_collection.update_one(
            {"_id": row.get("_id")},
            {"$set": update_payload},
        )
    else:
        report_key = str(report_id or "").strip()
        row = None
        for item in service._memory_reports:
            item_id = str(item.get("report_id") or "")
            if item_id == report_key:
                row = item
                break

        if row is None:
            raise AppError("Report not found", "report-not-found", 404)

        reporter_username = _normalize(
            row.get("reporter_user_id")
            or row.get("reporter")
            or ""
        )
        row["status"] = status
        row["updated_at"] = now_iso
        if payload.title is not None:
            row["moderation_title"] = str(payload.title).strip()
        if payload.body is not None:
            row["moderation_body"] = str(payload.body).strip()
        if payload.metadata:
            row["moderation_metadata"] = payload.metadata

    await container.notification_service.emit_report_status(
        recipient_user_id=reporter_username,
        report_id=str(report_id).strip(),
        status=status,
        metadata={
            "status": status,
            "title": payload.title,
            "body": payload.body,
            "metadata": payload.metadata,
        },
    )

    return success_response(
        message="Report status updated",
        data={
            "report_id": str(report_id).strip(),
            "status": status,
            "reporter_user_id": reporter_username,
        },
    )


@router.post("/content/{drop_id}/status")
async def update_content_status(
    drop_id: str,
    payload: ModerationContentStatusRequest,
    request: Request,
    x_moderation_token: str | None = Header(default=None, alias="X-Moderation-Token"),
):
    _ensure_moderation_token(request, x_moderation_token)
    container = request.app.state.container
    service = container.feed_service

    if service.collection is None:
        raise AppError("Feed storage is unavailable", "feed-storage-unavailable", 503)

    normalized_drop_id = str(drop_id or "").strip()
    if not normalized_drop_id:
        raise AppError("Invalid drop", "invalid-drop-id", 400)

    now_iso = datetime.now(timezone.utc).isoformat()
    status = _normalize(payload.status)

    query = _build_id_query("_id", normalized_drop_id)
    row = await service.collection.find_one(query)
    if not row:
        raise AppError("Drop not found", "drop-not-found", 404)

    owner_username = _normalize(
        row.get("username")
        or ((row.get("user") or {}).get("username") if isinstance(row.get("user"), dict) else "")
        or ""
    )

    update_payload = {
        "moderation_status": status,
        "moderation_updated_at": now_iso,
    }
    if payload.title is not None:
        update_payload["moderation_title"] = str(payload.title).strip()
    if payload.body is not None:
        update_payload["moderation_body"] = str(payload.body).strip()
    if payload.metadata:
        update_payload["moderation_metadata"] = payload.metadata

    await service.collection.update_one(query, {"$set": update_payload})

    await container.notification_service.emit_content_status(
        recipient_user_id=owner_username,
        drop_id=normalized_drop_id,
        status=status,
        metadata={
            "status": status,
            "title": payload.title,
            "body": payload.body,
            "metadata": payload.metadata,
        },
    )

    return success_response(
        message="Content status updated",
        data={
            "drop_id": normalized_drop_id,
            "status": status,
            "owner_user_id": owner_username,
        },
    )
