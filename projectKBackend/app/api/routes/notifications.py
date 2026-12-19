from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request

from app.deps.auth import get_current_user
from app.schemas.notifications import (
    DeviceTokenRequest,
    MarkReadRequest,
    NotificationPreferencesPatchRequest,
)
from app.utils.response import success_response

router = APIRouter(tags=["notifications"])


@router.post("/notifications/device-token")
async def register_device_token(
    payload: DeviceTokenRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.notification_service.register_device_token(
        current_user.get("username"),
        payload.model_dump(exclude_none=True),
    )
    return success_response(message="Device token updated", data=data)


@router.get("/notifications")
async def list_notifications(
    request: Request,
    cursor: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.notification_service.list_notifications(
        current_user.get("username"),
        cursor=cursor,
        limit=limit,
    )
    return success_response(data=data)


@router.get("/notifications/unread-count")
async def get_unread_count(request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    count = await container.notification_service.unread_count(current_user.get("username"))
    return success_response(data={"count": int(count)})


@router.post("/notifications/mark-read")
async def mark_notifications_read(
    payload: MarkReadRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.notification_service.mark_read(
        current_user.get("username"),
        notification_ids=payload.notification_ids,
        mark_all=bool(payload.mark_all),
    )
    return success_response(message="Notifications updated", data=data)


@router.put("/settings/notifications")
async def update_notification_preferences(
    payload: NotificationPreferencesPatchRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    preferences = await container.notification_service.update_preferences(
        current_user.get("username"),
        payload.model_dump(exclude_none=True),
    )
    return success_response(message="Notification settings updated", data={"preferences": preferences})
