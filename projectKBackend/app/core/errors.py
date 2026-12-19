from fastapi import Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    def __init__(self, message: str, reason: str, status_code: int = status.HTTP_400_BAD_REQUEST):
        self.message = message
        self.reason = reason
        self.status_code = status_code
        super().__init__(message)


async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "status": "failed",
            "message": exc.message,
            "reason": exc.reason,
        },
    )


async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    serialized_errors = []
    for item in exc.errors():
        safe_item = {}
        for key, value in item.items():
            if key == "ctx" and isinstance(value, dict):
                safe_item[key] = {
                    ctx_key: ctx_value
                    if isinstance(ctx_value, (str, int, float, bool, type(None)))
                    else str(ctx_value)
                    for ctx_key, ctx_value in value.items()
                }
                continue
            safe_item[key] = value if isinstance(value, (str, int, float, bool, type(None), list, dict)) else str(value)
        serialized_errors.append(safe_item)

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "status": "failed",
            "message": "Validation failed",
            "reason": "validation-error",
            "data": {"errors": serialized_errors},
        },
    )


async def unhandled_error_handler(_: Request, __: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "status": "failed",
            "message": "Internal server error",
            "reason": "internal-error",
        },
    )
