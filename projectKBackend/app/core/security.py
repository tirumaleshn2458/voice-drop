import uuid
from datetime import datetime, timedelta, timezone

from jose import ExpiredSignatureError, JWTError, jwt
from passlib.context import CryptContext

from app.core.config import Settings
from app.core.errors import AppError

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class TokenPair(dict):
    access_token: str
    refresh_token: str


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return pwd_context.verify(password, hashed_password)
    except Exception:
        return False


def _build_payload(
    *,
    username: str,
    device_id: str,
    token_type: str,
    expires_in: timedelta,
    session_id: str,
) -> dict:
    now = datetime.now(timezone.utc)
    return {
        "sub": username,
        "username": username,
        "device_id": device_id,
        "session_id": session_id,
        "type": token_type,
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int((now + expires_in).timestamp()),
    }


def create_access_token(settings: Settings, username: str, device_id: str, session_id: str) -> str:
    payload = _build_payload(
        username=username,
        device_id=device_id,
        token_type="access",
        expires_in=timedelta(minutes=settings.jwt_access_exp_minutes),
        session_id=session_id,
    )
    return jwt.encode(payload, settings.jwt_access_secret, algorithm=settings.jwt_algorithm)


def create_refresh_token(settings: Settings, username: str, device_id: str, session_id: str) -> str:
    payload = _build_payload(
        username=username,
        device_id=device_id,
        token_type="refresh",
        expires_in=timedelta(days=settings.jwt_refresh_exp_days),
        session_id=session_id,
    )
    return jwt.encode(payload, settings.jwt_refresh_secret, algorithm=settings.jwt_algorithm)


def decode_token(
    token: str,
    *,
    settings: Settings,
    token_type: str,
    allow_expired: bool = False,
) -> dict:
    secret = settings.jwt_access_secret if token_type == "access" else settings.jwt_refresh_secret
    options = {"verify_exp": not allow_expired}
    try:
        try:
            payload = jwt.decode(
                token,
                secret,
                algorithms=[settings.jwt_algorithm],
                options=options,
                leeway=settings.jwt_leeway_seconds,
            )
        except TypeError:
            payload = jwt.decode(
                token,
                secret,
                algorithms=[settings.jwt_algorithm],
                options=options,
            )
    except ExpiredSignatureError as exc:
        raise AppError("Token expired", "token-expired", 401) from exc
    except JWTError as exc:
        raise AppError("Invalid token", "invalid-token", 401) from exc

    if payload.get("type") != token_type:
        raise AppError("Invalid token type", "invalid-token-type", 401)

    return payload


def access_ttl_seconds(settings: Settings) -> int:
    return int(timedelta(minutes=settings.jwt_access_exp_minutes).total_seconds())


def refresh_ttl_seconds(settings: Settings) -> int:
    return int(timedelta(days=settings.jwt_refresh_exp_days).total_seconds())
