from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.auth import PASSWORD_MIN_LENGTH, validate_password_strength


class PrivacySettingsPatch(BaseModel):
    profile_visibility: str | None = None

    @field_validator("profile_visibility")
    @classmethod
    def validate_visibility(cls, value: str | None) -> str | None:
        if value is None:
            return value
        normalized = value.strip().lower()
        if normalized not in {"public", "private"}:
            raise ValueError("profile_visibility must be public or private")
        return normalized


class NotificationSettingsPatch(BaseModel):
    likes: bool | None = None
    followers: bool | None = None
    nearby_activity: bool | None = None
    safety_alerts: bool | None = None


class LocationSettingsPatch(BaseModel):
    location_access: bool | None = None
    precision: str | None = None
    auto_center_map: bool | None = None
    explore_radius_meters: int | None = Field(default=None, ge=100, le=1000)
    distance_unit: str | None = None

    @field_validator("precision")
    @classmethod
    def validate_precision(cls, value: str | None) -> str | None:
        if value is None:
            return value
        normalized = value.strip().lower()
        if normalized not in {"precise", "approximate"}:
            raise ValueError("precision must be precise or approximate")
        return normalized

    @field_validator("distance_unit")
    @classmethod
    def validate_distance_unit(cls, value: str | None) -> str | None:
        if value is None:
            return value
        normalized = value.strip().lower()
        if normalized not in {"mi", "km"}:
            raise ValueError("distance_unit must be mi or km")
        return normalized


class AppearanceSettingsPatch(BaseModel):
    theme_mode: str | None = None
    reduce_motion: bool | None = None

    @field_validator("theme_mode")
    @classmethod
    def validate_theme_mode(cls, value: str | None) -> str | None:
        if value is None:
            return value
        normalized = value.strip().lower()
        if normalized not in {"system", "light", "dark"}:
            raise ValueError("theme_mode must be system, light, or dark")
        return normalized


class StorageSettingsPatch(BaseModel):
    data_saver: bool | None = None
    preload_on_wifi: bool | None = None


class SettingsPatchRequest(BaseModel):
    privacy: PrivacySettingsPatch | None = None
    notifications: NotificationSettingsPatch | None = None
    location: LocationSettingsPatch | None = None
    appearance: AppearanceSettingsPatch | None = None
    storage: StorageSettingsPatch | None = None


class SettingsListQuery(BaseModel):
    cursor: str | None = None
    limit: int = Field(default=25, ge=1, le=50)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=128)

    @field_validator("new_password")
    @classmethod
    def enforce_password_strength(cls, value: str) -> str:
        return validate_password_strength(value)


class UpdateEmailRequest(BaseModel):
    email: EmailStr
    email_verification_token: str = Field(min_length=10, max_length=300)

    @field_validator("email_verification_token")
    @classmethod
    def normalize_verification_token(cls, value: str) -> str:
        normalized = str(value or "").strip()
        if not normalized:
            raise ValueError("email_verification_token is required")
        return normalized


class UpdateEmailCodeRequest(BaseModel):
    email: EmailStr


class UpdateEmailVerifyRequest(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)

    @field_validator("otp")
    @classmethod
    def validate_otp_digits(cls, value: str) -> str:
        otp = str(value or "").strip()
        if len(otp) != 6 or not otp.isdigit():
            raise ValueError("OTP must be a 6-digit code")
        return otp
