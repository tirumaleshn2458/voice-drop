from fastapi import APIRouter, Depends, Header, Request

from app.deps.auth import extract_bearer_token, get_current_user
from app.schemas.auth import (
    CheckUsernameRequest,
    CompleteSetupRequest,
    ForgotPasswordConfirmRequest,
    ForgotPasswordStartRequest,
    ForgotPasswordVerifyRequest,
    LoginRequest,
    RegisterEmailCodeRequest,
    RegisterEmailVerifyRequest,
    RefreshTokenRequest,
    RegisterRequest,
    SocialAuthRequest,
)
from app.utils.response import success_response

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/check-username")
async def check_username(payload: CheckUsernameRequest, request: Request):
    container = request.app.state.container
    data = await container.auth_service.check_username_availability(payload.username)
    return success_response(message="Username availability checked", data=data)


@router.post("/register/email/request-code")
async def register_email_request_code(payload: RegisterEmailCodeRequest, request: Request):
    container = request.app.state.container
    data = await container.auth_service.request_register_email_code(payload)
    return success_response(message="Verification code sent", data=data)


@router.post("/register/email/verify-code")
async def register_email_verify_code(payload: RegisterEmailVerifyRequest, request: Request):
    container = request.app.state.container
    data = await container.auth_service.verify_register_email_code(payload)
    return success_response(message="Email verified", data=data)


@router.post("/register")
async def register(
    payload: RegisterRequest,
    request: Request,
    x_device_id: str | None = Header(default=None),
):
    container = request.app.state.container
    data = await container.auth_service.register(payload, x_device_id)
    return success_response(message="Registration successful", data=data)


@router.post("/login")
async def login(
    payload: LoginRequest,
    request: Request,
    x_device_id: str | None = Header(default=None),
):
    container = request.app.state.container
    data = await container.auth_service.login(payload, x_device_id)
    return success_response(message="Login successful", data=data)


@router.get("/auto-login")
async def auto_login(request: Request, authorization: str | None = Header(default=None)):
    container = request.app.state.container
    token = extract_bearer_token(authorization)
    data = await container.auth_service.auto_login(token)
    return success_response(message="Auto login successful", data=data)


@router.post("/refresh-token")
async def refresh_token(
    payload: RefreshTokenRequest,
    request: Request,
    x_device_id: str | None = Header(default=None),
):
    container = request.app.state.container
    data = await container.auth_service.refresh_tokens(payload.refresh_token, x_device_id)
    return success_response(message="Token refresh successful", data=data)


@router.post("/logout")
async def logout(
    request: Request,
    authorization: str | None = Header(default=None),
    _: dict = Depends(get_current_user),
):
    container = request.app.state.container
    token = extract_bearer_token(authorization)
    await container.auth_service.logout(token)
    return success_response(message="Logout successful")


@router.post("/logout-all")
async def logout_all(
    request: Request,
    authorization: str | None = Header(default=None),
    _: dict = Depends(get_current_user),
):
    container = request.app.state.container
    token = extract_bearer_token(authorization)
    data = await container.auth_service.logout_all(token)
    return success_response(message="Logged out from all devices", data=data)


@router.post("/forgot-password")
async def forgot_password_start(payload: ForgotPasswordStartRequest, request: Request):
    container = request.app.state.container
    data = await container.auth_service.forgot_password_start(payload)
    return success_response(message="Password reset initiated", data=data)


@router.post("/forgot-password/verify")
async def forgot_password_verify(payload: ForgotPasswordVerifyRequest, request: Request):
    container = request.app.state.container
    data = await container.auth_service.forgot_password_verify(payload)
    return success_response(message="Code verified", data=data)


@router.post("/forgot-password/confirm")
async def forgot_password_confirm(payload: ForgotPasswordConfirmRequest, request: Request):
    container = request.app.state.container
    await container.auth_service.forgot_password_confirm_with_token(payload)
    return success_response(message="Password reset successful")


@router.post("/social/google")
async def social_google(
    payload: SocialAuthRequest,
    request: Request,
    x_device_id: str | None = Header(default=None),
):
    container = request.app.state.container
    verified = container.social_auth_service.verify_google_token(payload.token, payload.email)
    data = await container.auth_service.social_login(
        email=verified.get("email"),
        provider="google",
        provider_user_id=payload.provider_user_id or verified.get("provider_user_id"),
        full_name=payload.full_name or verified.get("full_name"),
        device_id=x_device_id,
    )
    return success_response(message="Google sign-in successful", data=data)


@router.post("/social/apple")
async def social_apple(
    payload: SocialAuthRequest,
    request: Request,
    x_device_id: str | None = Header(default=None),
):
    container = request.app.state.container
    verified = container.social_auth_service.verify_apple_token(payload.token, payload.email)
    data = await container.auth_service.social_login(
        email=verified.get("email"),
        provider="apple",
        provider_user_id=payload.provider_user_id or verified.get("provider_user_id"),
        full_name=payload.full_name or verified.get("full_name"),
        device_id=x_device_id,
    )
    return success_response(message="Apple sign-in successful", data=data)


@router.post("/complete-setup")
async def complete_setup(
    payload: CompleteSetupRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = await container.auth_service.complete_setup(
        current_user["username"],
        emoji=payload.emoji,
        full_name=payload.full_name,
    )
    return success_response(message="Account setup completed", data=data)
