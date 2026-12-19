from datetime import datetime

from pydantic import BaseModel, Field


class UploadUrlRequest(BaseModel):
    filename: str = Field(min_length=3, max_length=255)
    content_type: str = Field(default="application/octet-stream", max_length=100)
    folder: str = Field(default="uploads", max_length=80)


class ScheduleTaskRequest(BaseModel):
    name: str = Field(min_length=3, max_length=64)
    run_at_utc: datetime
    target_arn: str = Field(min_length=10)
    payload: dict = Field(default_factory=dict)
