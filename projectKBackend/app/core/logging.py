import json
import logging
from datetime import datetime, timezone


class JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }

        if hasattr(record, "request_id"):
            payload["request_id"] = getattr(record, "request_id")
        if hasattr(record, "path"):
            payload["path"] = getattr(record, "path")

        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)

        return json.dumps(payload, ensure_ascii=True)


def setup_logging(level: str = "INFO") -> None:
    # Keep FastAPI/Uvicorn logs enabled, but suppress app logger output.
    null_handler = logging.NullHandler()

    project_logger = logging.getLogger("projectk")
    project_logger.handlers.clear()
    project_logger.addHandler(null_handler)
    project_logger.setLevel(logging.CRITICAL)
    project_logger.propagate = False

    backend_logger = logging.getLogger("projectk.backend")
    backend_logger.handlers.clear()
    backend_logger.addHandler(null_handler)
    backend_logger.setLevel(logging.CRITICAL)
    backend_logger.propagate = False

    # Suppress noisy infrastructure libraries; keep uvicorn/fastapi logs untouched.
    for noisy_logger_name in (
        "pymongo",
        "pymongo.topology",
        "pymongo.connection",
        "pymongo.serverSelection",
        "motor",
        "urllib3",
    ):
        noisy_logger = logging.getLogger(noisy_logger_name)
        noisy_logger.setLevel(logging.CRITICAL)


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)
