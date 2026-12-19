from fastapi import APIRouter, Depends, Query, Request

from app.deps.auth import get_current_user
from app.schemas.settings import (
    ChangePasswordRequest,
    SettingsPatchRequest,
    UpdateEmailCodeRequest,
    UpdateEmailRequest,
    UpdateEmailVerifyRequest,
)
from app.utils.response import success_response

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
async def get_settings(request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.settings_service.get_settings(current_user["username"])
    return success_response(data=data)


@router.patch("")
async def patch_settings(
    payload: SettingsPatchRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.settings_service.update_settings(
        current_user["username"],
        payload.model_dump(exclude_none=True),
    )
    return success_response(message="Settings updated", data=data)


@router.get("/blocked-users")
async def get_blocked_users(
    request: Request,
    cursor: str | None = Query(default=None),
    limit: int = Query(default=25, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.settings_service.list_blocked_users(current_user["username"], cursor=cursor, limit=limit)
    return success_response(data=data)


@router.get("/muted-users")
async def get_muted_users(
    request: Request,
    cursor: str | None = Query(default=None),
    limit: int = Query(default=25, ge=1, le=50),
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.settings_service.list_muted_users(current_user["username"], cursor=cursor, limit=limit)
    return success_response(data=data)


@router.post("/account/change-password")
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    await container.settings_service.change_password(
        current_user["username"],
        payload.current_password,
        payload.new_password,
    )
    return success_response(message="Password changed")


@router.patch("/account/email")
async def update_email(
    payload: UpdateEmailRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.settings_service.update_email(
        current_user["username"],
        payload.email,
        payload.email_verification_token,
    )
    return success_response(message="Email updated", data=data)


@router.post("/account/email/request-code")
async def request_update_email_code(
    payload: UpdateEmailCodeRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.settings_service.request_email_change_code(current_user["username"], payload.email)
    return success_response(message="Verification code sent", data=data)


@router.post("/account/email/verify-code")
async def verify_update_email_code(
    payload: UpdateEmailVerifyRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.settings_service.verify_email_change_code(
        current_user["username"],
        payload.email,
        payload.otp,
    )
    return success_response(message="Email verified", data=data)


@router.post("/account/deactivate")
async def deactivate_account(request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.settings_service.deactivate_account(current_user["username"])
    return success_response(message="Account deactivated", data=data)


@router.delete("/account/delete")
async def delete_account(request: Request, current_user: dict = Depends(get_current_user)):
    container = request.app.state.container
    data = await container.settings_service.delete_account(current_user["username"])
    return success_response(message="Account deleted", data=data)
