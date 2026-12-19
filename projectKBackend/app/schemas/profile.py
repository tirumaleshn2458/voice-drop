from pydantic import BaseModel, Field


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    bio: str | None = Field(default=None, max_length=220)
    avatar_url: str | None = Field(default=None, max_length=500)
    emoji: str | None = Field(default=None, max_length=16)


class ProfileListQuery(BaseModel):
    cursor: str | None = None
    limit: int = Field(default=20, ge=1, le=50)


class ReportUserRequest(BaseModel):
    category: str = Field(default="other", min_length=2, max_length=60)
    reason: str = Field(default="", max_length=300)
    note: str = Field(default="", max_length=600)
    source: str = Field(default="profile", max_length=60)


class DropReactionRequest(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)


class ReportDropRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=300)
    notes: str = Field(default="", max_length=600)
    source: str = Field(default="drop_overflow", max_length=60)


class ProfilePayload(BaseModel):
    username: str
    email: str | None = None
    full_name: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    emoji: str | None = None
    auth_provider: str = "local"
    joined_at: str | None = None
    is_private: bool = False
    is_active: bool = True
    stats: dict = Field(default_factory=dict)
    viewer_context: dict = Field(default_factory=dict)
