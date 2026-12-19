from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class LatLng(BaseModel):
    lat: float
    lng: float


class HotspotBoundsRequest(BaseModel):
    northEast: LatLng
    southWest: LatLng


class GeoBounds(BaseModel):
    northEast: LatLng
    southWest: LatLng


class NearbyDropsRequest(BaseModel):
    mode: Literal[
        "full_refresh",
        "hard_refresh",
        "incremental_refresh",
        "bounds_delta",
        "load_more",
        "upload_incremental",
    ] = "full_refresh"
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    radius: int = Field(default=100, ge=100, le=1000)
    cursor: str | None = None
    limit: int = Field(default=12, ge=1, le=100)
    latest_loaded_drop_time: str | None = None
    feed_session_id: str | None = Field(default=None, max_length=120)
    exclude_ids: list[str] = Field(default_factory=list, max_length=30)
    previous_bounds: GeoBounds | None = None
    new_bounds: GeoBounds | None = None

    @field_validator("exclude_ids")
    @classmethod
    def validate_exclude_ids(cls, value: list[str]) -> list[str]:
        normalized: list[str] = []
        seen: set[str] = set()
        for raw in value[:30]:
            next_id = str(raw or "").strip()
            if not next_id or next_id in seen:
                continue
            if len(next_id) > 128:
                continue
            seen.add(next_id)
            normalized.append(next_id)
        return normalized


class CreateVoiceDropRequest(BaseModel):
    title: str = Field(default="", max_length=120)
    audio_url: str | None = Field(default=None, min_length=3, max_length=2048)
    audio_object_key: str | None = Field(default=None, min_length=3, max_length=1024)
    duration_seconds: float = Field(default=0, ge=0, le=7200)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    waveform_peaks: list[int] = Field(default_factory=list, min_length=0, max_length=256)

    @field_validator("waveform_peaks")
    @classmethod
    def validate_waveform_peaks(cls, value: list[int]) -> list[int]:
        normalized: list[int] = []
        for peak in value:
            parsed = int(peak)
            if parsed < 0 or parsed > 100:
                raise ValueError("waveform_peaks values must be between 0 and 100")
            normalized.append(parsed)
        return normalized

    @model_validator(mode="after")
    def validate_audio_reference(self):
        object_key = (self.audio_object_key or "").strip()
        audio_url = (self.audio_url or "").strip()
        if not object_key and not audio_url:
            raise ValueError("Either audio_object_key or audio_url must be provided")
        return self
