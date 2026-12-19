from fastapi import Header, Request

from app.core.errors import AppError


def extract_bearer_token(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise AppError("Missing or invalid Authorization header", "missing-token", 401)
    token = authorization[7:].strip()
    if not token:
        raise AppError("Missing token", "missing-token", 401)
    return token


async def _resolve_user_from_token(request: Request, token: str, *, strict: bool) -> dict | None:
    container = request.app.state.container

    try:
        payload = container.token_service.decode_access_token(token)

        if await container.session_store.is_blacklisted(payload.get("jti")):
            raise AppError("Token has been revoked", "token-revoked", 401)

        session_id = payload.get("session_id")
        if not session_id:
            raise AppError("Invalid session", "invalid-session", 401)

        session = await container.session_store.get_json(f"session:{session_id}")

        user = await container.user_repository.get_by_username(payload.get("username", ""))
        if not user:
            raise AppError("User not found", "user-not-found", 404)

        if not bool(user.get("is_active", True)):
            raise AppError("Account is deactivated", "account-inactive", 403)

        return {
            "username": user["username"],
            "email": user["email"],
            "avatar_emoji": user.get("avatar_emoji") or user.get("emoji") or "🎙️",
            "session_id": session_id,
            "device_id": payload.get("device_id"),
            "token_jti": payload.get("jti"),
            "is_fallback_login": bool((session or {}).get("is_fallback_login")),
        }
    except AppError:
        if strict:
            raise
        return None


async def get_current_user(
    request: Request,
    authorization: str | None = Header(default=None),
) -> dict:
    token = extract_bearer_token(authorization)
    resolved = await _resolve_user_from_token(request, token, strict=True)
    if not resolved:
        raise AppError("Unauthorized", "unauthorized", 401)
    return resolved


async def get_optional_current_user(request: Request, authorization: str | None = Header(default=None)) -> dict | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None

    token = authorization[7:].strip()
    if not token:
        return None

    return await _resolve_user_from_token(request, token, strict=False)
