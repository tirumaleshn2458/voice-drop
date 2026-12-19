from pydantic import BaseModel, Field


class UploadUrlRequest(BaseModel):
    filename: str = Field(min_length=3, max_length=255)
    content_type: str = Field(default="application/octet-stream", max_length=100)
    folder: str = Field(default="uploads", max_length=80)
