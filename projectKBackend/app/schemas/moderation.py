from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


class ModerationReportStatusRequest(BaseModel):
    status: str = Field(min_length=1, max_length=60)
    title: str | None = Field(default=None, max_length=160)
    body: str | None = Field(default=None, max_length=500)
    metadata: dict = Field(default_factory=dict)

    @field_validator("status")
    @classmethod
    def _normalize_status(cls, value: str) -> str:
        normalized = str(value or "").strip().lower()
        if not normalized:
            raise ValueError("status is required")
        return normalized


class ModerationContentStatusRequest(BaseModel):
    status: str = Field(min_length=1, max_length=60)
    title: str | None = Field(default=None, max_length=160)
    body: str | None = Field(default=None, max_length=500)
    metadata: dict = Field(default_factory=dict)

    @field_validator("status")
    @classmethod
    def _normalize_status(cls, value: str) -> str:
        normalized = str(value or "").strip().lower()
        if not normalized:
            raise ValueError("status is required")
        return normalized
