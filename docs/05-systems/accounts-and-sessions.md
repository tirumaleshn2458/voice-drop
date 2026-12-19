# Accounts and sessions

[Docs](../README.md) › Systems

## Goals

- Short-lived access, revocable sessions.
- One session per device.

## Flow

1. **Sign in.** Email and password, Google, or Apple. Registration, password reset and email change use a six-digit code, emailed to the person. See [006](../04-decisions/006-codes-delivery-and-attempt-limits.md).
2. **Tokens.** The API issues an access token and a refresh token. Both carry the username, a device identifier and a session identifier.
3. **Session store.** Sessions are held in Redis with a time to live.
4. **Refresh.** The app exchanges the refresh token for a new pair.
5. **Ending a session.** Logout ends the current session, logout everywhere ends them all. An account can be deactivated or deleted.
6. **Development login.** A development-only fallback login can be turned on in configuration. Staging and production refuse to start while it is on.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Redis unreachable or not configured | The session store keeps sessions in process memory. A restart ends them, and a second API process cannot see them. |
| Wrong code entered five times | The code is destroyed and a new one must be requested. |
| Email cannot be sent | Registration and email change report the failure and can be retried at once. Password reset reports success either way, so it does not reveal whether an account exists. |
| Weak or default signing secret | Staging and production refuse to start. Secrets must be at least 24 characters. |

## Limits and known gaps

- The in-memory fallback is not safe for more than one API process.
