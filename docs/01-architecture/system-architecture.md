# System architecture

[Docs](../README.md) › Architecture

## Goals

- Keep audio off the API servers.
- Make distance a rule the server enforces, not a hint the client follows.
- Make staging and production refuse to start with weak or missing settings.

## Diagram

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../assets/readme/architecture-dark.svg">
  <img alt="System architecture. The mobile app calls one FastAPI service. The service uses MongoDB, Redis, OneSignal, SMTP email and object storage with a CDN." src="../../assets/readme/architecture-light.svg" width="100%">
</picture>

## Parts

| Part | Role |
| --- | --- |
| Mobile app | Records audio, reads location, calls the API, plays audio from the CDN. |
| API | One FastAPI service. Handles accounts, the nearby feed, engagement, uploads, notifications and moderation. |
| MongoDB | Accounts, drops and every engagement and notification record. |
| Redis | Session store. |
| Object storage and CDN | Audio files. The API stores only the object key. |
| Push provider | Delivers push notifications. |

## Request path

1. The app signs in and holds an access token and a refresh token.
2. To drop a clip, the app asks the API for an upload URL, uploads the audio directly to object storage, then creates the drop with the object key and its coordinates.
3. To browse, the app sends its position and a radius. The API returns drops inside that radius, in pages.
4. To listen, the app plays the audio from the CDN and tells the API, sending its position and radius.

## Modes

The API runs in development, staging or production. Each mode has its own database address. Development accepts missing settings. Staging and production check them at startup. See [002 Refuse unsafe configuration at startup](../04-decisions/002-fail-fast-configuration.md).

## Request protections

- Rate limits on sign-in and upload requests, each with its own window and count.
- Explicit allowed origins, and no wildcard origin in staging or production.
- Structured request logging and one response envelope for every endpoint.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Redis unreachable | The session store falls back to process memory. See [Accounts and sessions](../05-systems/accounts-and-sessions.md). |
| Object storage not configured | Uploads fail. |
| Database unavailable | The API starts without it in development. Staging and production require it. |

## Limits and known gaps

See [Known gaps](../known-gaps.md).
