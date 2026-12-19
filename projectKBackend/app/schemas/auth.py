import re

from pydantic import BaseModel, EmailStr, Field, field_validator

USERNAME_PATTERN = re.compile(r"^[a-z0-9_]{3,40}$")
PASSWORD_MIN_LENGTH = 8


def validate_password_strength(value: str) -> str:
    password = str(value or "")
    if len(password) < PASSWORD_MIN_LENGTH:
        raise ValueError(f"Password must be at least {PASSWORD_MIN_LENGTH} characters long")
    if len(password) > 128:
        raise ValueError("Password must be 128 characters or fewer")
    if not any(ch.islower() for ch in password):
        raise ValueError("Password must include at least one lowercase letter")
    if not any(ch.isupper() for ch in password):
        raise ValueError("Password must include at least one uppercase letter")
    if not any(ch.isdigit() for ch in password):
        raise ValueError("Password must include at least one number")
    if not any(not ch.isalnum() for ch in password):
        raise ValueError("Password must include at least one special character")
    return password


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    email: EmailStr
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=128)
    email_verification_token: str = Field(min_length=10, max_length=300)
    full_name: str | None = Field(default=None, max_length=120)
    emoji: str | None = Field(default=None, max_length=16)
    bio: str | None = Field(default=None, max_length=220)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        username = str(value or "").strip().lower()
        if not USERNAME_PATTERN.fullmatch(username):
            raise ValueError("Username must be 3-40 chars and contain only lowercase letters, numbers, or underscores")
        return username

    @field_validator("password")
    @classmethod
    def enforce_password_strength(cls, value: str) -> str:
        return validate_password_strength(value)

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("email_verification_token")
    @classmethod
    def normalize_email_verification_token(cls, value: str) -> str:
        normalized = str(value or "").strip()
        if not normalized:
            raise ValueError("email_verification_token is required")
        return normalized

    @field_validator("emoji")
    @classmethod
    def normalize_emoji(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("bio")
    @classmethod
    def normalize_bio(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class CheckUsernameRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        username = str(value or "").strip().lower()
        if not USERNAME_PATTERN.fullmatch(username):
            raise ValueError("Username must be 3-40 chars and contain only lowercase letters, numbers, or underscores")
        return username


class RegisterEmailCodeRequest(BaseModel):
    email: EmailStr


class RegisterEmailVerifyRequest(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)

    @field_validator("otp")
    @classmethod
    def validate_otp_digits(cls, value: str) -> str:
        otp = str(value or "").strip()
        if len(otp) != 6 or not otp.isdigit():
            raise ValueError("OTP must be a 6-digit code")
        return otp


class LoginRequest(BaseModel):
    input: str | None = ""
    password: str | None = ""


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class ForgotPasswordStartRequest(BaseModel):
    input: str = Field(min_length=1, max_length=120)


class ForgotPasswordVerifyRequest(BaseModel):
    input: str = Field(min_length=1, max_length=120)
    otp: str = Field(min_length=6, max_length=6)

    @field_validator("otp")
    @classmethod
    def validate_otp_digits(cls, value: str) -> str:
        otp = str(value or "").strip()
        if len(otp) != 6 or not otp.isdigit():
            raise ValueError("OTP must be a 6-digit code")
        return otp


class ForgotPasswordConfirmRequest(BaseModel):
    reset_token: str = Field(min_length=10, max_length=300)
    new_password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=128)

    @field_validator("new_password")
    @classmethod
    def enforce_password_strength(cls, value: str) -> str:
        return validate_password_strength(value)


class SocialAuthRequest(BaseModel):
    token: str
    email: EmailStr | None = None
    provider_user_id: str | None = Field(default=None, max_length=200)
    full_name: str | None = Field(default=None, max_length=120)

    @field_validator("provider_user_id")
    @classmethod
    def normalize_provider_user_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("full_name")
    @classmethod
    def normalize_social_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class CompleteSetupRequest(BaseModel):
    emoji: str | None = Field(default=None, max_length=16)
    full_name: str | None = Field(default=None, max_length=120)

    @field_validator("emoji")
    @classmethod
    def normalize_emoji(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class AuthSession(BaseModel):
    username: str
    email: EmailStr
    full_name: str | None = None
    display_name: str
    emoji: str | None = None
    auth_provider: str = "local"
    setup_completed: bool = True
    needs_setup: bool = False
    is_fallback_login: bool = False


class AuthPayload(BaseModel):
    access_token: str
    refresh_token: str
    session: AuthSession
