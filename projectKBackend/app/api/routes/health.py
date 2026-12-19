from fastapi import APIRouter, Request

from app.utils.response import success_response

router = APIRouter(tags=["health"])


@router.get("/health")
async def health(request: Request):
    container = request.app.state.container
    return success_response(
        data={
            "service": container.settings.app_name,
            "version": container.settings.app_version,
            "mode": container.settings.server_mode,
            "mongo_connected": getattr(request.app.state, "mongo_connected", False),
            "session_store": "redis" if container.session_store.is_redis_ready else "memory",
        }
    )


@router.get("/api/system/info")
async def system_info(request: Request):
    container = request.app.state.container
    return success_response(
        data={
            "mode": container.settings.server_mode,
            "fallback_login_enabled": bool(container.settings.allow_dev_fallback_login),
            "aws_upload_configured": bool(container.settings.aws_s3_upload_bucket),
            "aws_scheduler_configured": bool(container.settings.aws_scheduler_role_arn),
        }
    )
