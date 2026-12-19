# projectKBackend

FastAPI backend starter for projectK with development/production mode-aware initialization.

## Run

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 4000 --reload
```

## Features

- JWT access/refresh auth with session lifecycle
- Dev fallback login bootstrap (`new_project` / `123456`) gated by config
- Profile APIs
- Feed compatibility APIs (`/retrieve-drop-hotspots`, `/retrieve-nearby-drops`)
- AWS upload URL service (answers "not configured" until the storage settings are set)
- Structured request logging and uniform response envelopes
- OneSignal-backed notification system (in-app + push) with grouped anti-spam rules

## Environment Notes

- Copy `.env.example` to `.env` and provide environment-specific values.
- Staging/production startup now fails fast when required values are unsafe/missing:
  - `MONGODB_URI_STAGING` (or `MONGODB_URI_PRODUCTION` fallback) for staging
  - `MONGODB_URI_PRODUCTION` for production
  - Non-default `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
  - `ALLOW_DEV_FALLBACK_LOGIN=false`
  - Explicit `CORS_ALLOW_ORIGINS` (no `*`)
- Audio upload behavior:
  - S3 upload is required in all modes (`/api/aws/upload-url` returns `aws-not-configured` if AWS upload env is incomplete).
  - `AWS_CLOUDFRONT_BASE_URL` is required for upload URL generation (`cloudfront-not-configured` if missing).
- Audio stream URL behavior:
  - `AWS_CLOUDFRONT_BASE_URL` (recommended): stream URLs use `https://<cloudfront>/<object_key>`
  - Existing records may still fall back to direct S3 object URLs if they carry legacy URL data
- `GOOGLE_CLIENT_IDS` accepts JSON list or comma-separated values.
- `CORS_ALLOW_ORIGINS` accepts JSON list or comma-separated values.
- `ABOUT_OPEN_SOURCE_LICENSES_URL` controls the Settings > About open-source licenses destination.
- Notification config:
  - `ONESIGNAL_APP_ID`
  - `ONESIGNAL_REST_API_KEY`
  - `ONESIGNAL_API_BASE_URL` (optional, defaults to `https://api.onesignal.com`)
  - `MODERATION_API_TOKEN` for secure moderation status endpoints
  - `SMTP_HOST` and `SMTP_FROM_EMAIL` (required in staging and production; also `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS`) so one-time codes are emailed
  - `TRUSTED_PROXY_IPS` for the reverse proxies allowed to set `X-Forwarded-For`
  - `NOTIFICATION_FOLLOWER_GROUP_WINDOW_SECONDS` (default `900`)
  - `NOTIFICATION_NEARBY_DIGEST_WINDOW_SECONDS` (default `1800`)
- Lightweight request rate limiting is enabled by default for auth/upload-sensitive paths.
  - Configure with: `RATE_LIMIT_ENABLED`, `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_AUTH_MAX_REQUESTS`, `RATE_LIMIT_UPLOAD_MAX_REQUESTS`.

## Release Commands

- Backend preflight (production rules):
  - `python3 scripts/release_preflight.py --mode production`
- Backend preflight (staging rules):
  - `python3 scripts/release_preflight.py --mode staging`
- Backend preflight (dev rules):
  - `python3 scripts/release_preflight.py --mode development`
- Staging smoke (health + login + auto-login + nearby + settings + notifications + logout):
  - `python3 scripts/smoke_api.py --base-url https://<staging-api> --identity <test-user-or-email> --password <test-password>`

## Notification APIs

- `POST /notifications/device-token`
- `GET /notifications`
- `GET /notifications/unread-count`
- `POST /notifications/mark-read`
- `PUT /settings/notifications`

## Moderation Status APIs

- `POST /api/moderation/reports/{report_id}/status` with header `X-Moderation-Token`
- `POST /api/moderation/content/{drop_id}/status` with header `X-Moderation-Token`
