import hmac
import secrets
from datetime import datetime, timezone

OTP_LENGTH = 6
OTP_MAX_ATTEMPTS = 5


def generate_otp(length: int = OTP_LENGTH) -> str:
    """Return a zero-padded numeric code from the operating system's secure random source."""
    return f"{secrets.randbelow(10**length):0{length}d}"


def otp_matches(stored: object, supplied: object) -> bool:
    """Compare two codes without leaking where they differ."""
    return hmac.compare_digest(str(stored or "").encode(), str(supplied or "").encode())


def _remaining_ttl(session: dict, ttl_seconds: int) -> int:
    try:
        requested_at = datetime.fromisoformat(str(session.get("requested_at")))
    except (TypeError, ValueError):
        return 0
    elapsed = (datetime.now(timezone.utc) - requested_at).total_seconds()
    return int(ttl_seconds - elapsed)


async def check_otp(store, key: str, session: dict, supplied: object, ttl_seconds: int) -> bool:
    """Check a code. A wrong guess is counted, and the code is destroyed after too many."""
    if otp_matches(session.get("otp"), supplied):
        return True

    attempts = int(session.get("attempts") or 0) + 1
    remaining = _remaining_ttl(session, ttl_seconds)
    if attempts >= OTP_MAX_ATTEMPTS or remaining <= 0:
        await store.delete_key(key)
    else:
        await store.set_json(key=key, value={**session, "attempts": attempts}, ttl_seconds=remaining)
    return False
