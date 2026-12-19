# Voice Drop Release Runbook

This runbook is the operational gate for Voice Drop release readiness across frontend and backend.

## 1) Backend Environment Gate

From `projectK/projectKBackend`:

```sh
python3 scripts/release_preflight.py --mode production
```

Required for pass:
- `SERVER_MODE=production`
- `MONGODB_URI_PRODUCTION` set
- strong `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
- `ALLOW_DEV_FALLBACK_LOGIN=false`
- explicit `CORS_ALLOW_ORIGINS` (no `*`)
- `ONESIGNAL_APP_ID`, `ONESIGNAL_REST_API_KEY`, and `MODERATION_API_TOKEN` configured
- `SMTP_HOST` and `SMTP_FROM_EMAIL` configured (one-time codes are sent by email)
- `TRUSTED_PROXY_IPS` set to the reverse proxies in front of the API, if any

Required for audio uploads/streaming:
- `AWS_CLOUDFRONT_BASE_URL=https://<your-distribution-domain>`
- backend stores `audio_object_key` and serves stream URLs as `<cloudfront_base>/<audio_object_key>`

## 2) Frontend Runtime Config Gate

From `projectK/projectKfrontend`:

```sh
API_BASE_URL=https://api.voice-drop.example \
VOICE_DROP_ONESIGNAL_APP_ID=... \
GOOGLE_WEB_CLIENT_ID=... \
GOOGLE_MAPS_ANDROID_API_KEY=... \
GOOGLE_MAPS_IOS_API_KEY=... \
npm run preflight:release
```

Checks include:
- required runtime keys present
- API URL is HTTPS and non-localhost
- Android/iOS map configuration present
- OneSignal App ID present
- release-facing app naming and permission metadata

## 3) Automated Test Gate

Backend:

```sh
cd projectK/projectKBackend
PYTHONPATH=. pytest -q
```

Frontend:

```sh
cd projectK/projectKfrontend
npx eslint src scripts __tests__
CI=1 npm test -- --runInBand --watchman=false
```

## 4) Staging API Smoke Gate

Run against deployed staging backend:

```sh
cd projectK/projectKBackend
python3 scripts/smoke_api.py \
  --base-url https://staging-api.voice-drop.example \
  --identity <staging_test_user_or_email> \
  --password <staging_test_password>
```

Flow covered:
- `/health`
- `/api/auth/login`
- `/api/auth/auto-login`
- `/retrieve-nearby-drops`
- `/api/settings`
- `/notifications/device-token`
- `/notifications`
- `/notifications/unread-count`
- `/settings/notifications`
- `/api/auth/logout`

## 5) Native Build Gate

Android:
- ensure `ANDROID_HOME` or `android/local.properties` configured
- provide release signing values:
  - `RELEASE_STORE_FILE`
  - `RELEASE_STORE_PASSWORD`
  - `RELEASE_KEY_ALIAS`
  - `RELEASE_KEY_PASSWORD`

iOS:
- set Xcode build setting `GOOGLE_MAPS_IOS_API_KEY`
- enable Push Notifications capability
- enable Background Modes > Remote notifications
- configure distribution signing profile/certificate

## 6) OneSignal Dashboard Gate

- Create OneSignal app and confirm App ID matches `VOICE_DROP_ONESIGNAL_APP_ID` / `ONESIGNAL_APP_ID`
- Configure Android FCM credentials
- Configure iOS APNs auth key
- Generate and store app REST API key in backend secret manager as `ONESIGNAL_REST_API_KEY`

## 7) Release Decision

Release only when all gates pass:
1. Backend preflight
2. Frontend preflight
3. Test gate
4. Staging smoke
5. Native build gate
6. OneSignal dashboard gate
