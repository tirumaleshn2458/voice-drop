from pathlib import Path

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse

from app.core.errors import AppError
from app.deps.auth import get_current_user
from app.schemas.aws import UploadUrlRequest
from app.utils.response import success_response

router = APIRouter(prefix="/api", tags=["aws"])

MAX_LOCAL_UPLOAD_BYTES = 25 * 1024 * 1024


def _require_local_uploads(request: Request) -> None:
    """The local disk upload path exists for development only."""
    if request.app.state.container.settings.server_mode != "development":
        raise AppError("File not found", "file-not-found", 404)


@router.post("/aws/upload-url")
async def generate_upload_url(
    payload: UploadUrlRequest,
    request: Request,
    _: dict = Depends(get_current_user),
):
    container = request.app.state.container
    data = container.aws_upload_service.generate_upload_url(
        filename=payload.filename,
        content_type=payload.content_type,
        folder=payload.folder,
    )
    return success_response(data=data)


@router.put("/uploads/local/{object_key:path}")
async def upload_local_file(
    object_key: str,
    request: Request,
    _: dict = Depends(get_current_user),
):
    _require_local_uploads(request)
    container = request.app.state.container
    if not object_key.strip():
        raise AppError("Invalid upload key", "invalid-upload-key", 400)

    if ".." in object_key.split("/"):
        raise AppError("Invalid upload key", "invalid-upload-key", 400)

    upload_root: Path = container.aws_upload_service.local_upload_root()
    destination = (upload_root / object_key).resolve()
    if upload_root.resolve() not in destination.parents and destination != upload_root.resolve():
        raise AppError("Invalid upload key", "invalid-upload-key", 400)

    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_LOCAL_UPLOAD_BYTES:
        raise AppError("Upload is too large", "upload-too-large", 413)
    content = await request.body()
    if len(content) > MAX_LOCAL_UPLOAD_BYTES:
        raise AppError("Upload is too large", "upload-too-large", 413)
    if not content:
        raise AppError("No upload content received", "empty-upload-content", 400)

    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(content)
    public_url = container.aws_upload_service.build_local_public_url(object_key)

    return success_response(
        message="Upload completed",
        data={
            "provider": "local",
            "object_key": object_key,
            "public_url": public_url,
            "size": len(content),
        },
    )


@router.get("/uploads/local/{object_key:path}")
async def get_local_upload(object_key: str, request: Request):
    _require_local_uploads(request)
    container = request.app.state.container
    if not object_key.strip() or ".." in object_key.split("/"):
        raise AppError("File not found", "file-not-found", 404)

    upload_root: Path = container.aws_upload_service.local_upload_root()
    target = (upload_root / object_key).resolve()
    if upload_root.resolve() not in target.parents and target != upload_root.resolve():
        raise AppError("File not found", "file-not-found", 404)
    if not target.exists() or not target.is_file():
        raise AppError("File not found", "file-not-found", 404)

    return FileResponse(path=target)
