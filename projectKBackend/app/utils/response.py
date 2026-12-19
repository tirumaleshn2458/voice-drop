def success_response(message: str = "", data: dict | list | None = None) -> dict:
    return {
        "status": "success",
        "message": message,
        "data": data if data is not None else {},
    }


def error_response(message: str, reason: str) -> dict:
    return {
        "status": "failed",
        "message": message,
        "reason": reason,
    }
