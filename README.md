<div align="center">

# Voice Drop

### How a location-based voice app was designed, built and secured

**Leave a voice clip where you are. Hear the clips others left nearby.**

Short voice clips at real places · distance enforced by the server<br/>
Map and list of nearby drops · push and in-app notifications

<br/>

<a href="docs/00-overview/tech-stack.md">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/built-with-dark.svg">
  <img alt="Technologies used: React Native, JavaScript, React Navigation, Zustand, Axios, Maps, OneSignal, iOS, Android, Python, FastAPI, Pydantic, JWT, Motor, SMTP, MongoDB, Redis, Amazon S3, CDN, Vite, React, pytest, Jest" src="assets/readme/built-with-light.svg" width="100%">
</picture>
</a>

<sub>Status: built &nbsp;·&nbsp; Code: MIT &nbsp;·&nbsp; Docs: CC BY 4.0 &nbsp;·&nbsp; <a href="docs/known-gaps.md">Known gaps</a></sub>

</div>

---

## <img src="assets/icons/lightbulb.svg" width="22" height="22" align="top"> What this is

Voice Drop is a mobile app where people leave short voice clips at real places. Anyone near a place can find the clips dropped there and listen to them. The distance is part of the product: a clip is meant to be heard where it was left.

This repository holds the full stack: the React Native app, the FastAPI service behind it and a standalone marketing website. The documentation in [docs](docs/README.md) explains how it was designed and why, and says plainly what is still limited.

## <img src="assets/icons/map.svg" width="22" height="22" align="top"> Architecture

<a href="docs/01-architecture/system-architecture.md">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/architecture-dark.svg">
  <img alt="System architecture. The mobile app calls one FastAPI service. The service uses MongoDB, Redis, OneSignal, SMTP email, and object storage with a CDN. The app uploads and plays audio directly with object storage." src="assets/readme/architecture-light.svg" width="100%">
</picture>
</a>

One API service handles accounts, the nearby feed, engagement, uploads, notifications and moderation. Audio never passes through it: the app uploads to object storage with a temporary address and plays from the CDN. Read more: [system architecture](docs/01-architecture/system-architecture.md) · [data model](docs/02-data/data-model.md) · [API reference](docs/03-api/api-reference.md).

## <img src="assets/icons/workflow.svg" width="22" height="22" align="top"> How a drop works

<a href="docs/05-systems/audio-upload-and-playback.md">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/drop-flow-dark.svg">
  <img alt="Four steps: ask for an upload address, upload straight to object storage, create the drop with the object key and coordinates, and play from the CDN." src="assets/readme/drop-flow-light.svg" width="100%">
</picture>
</a>

## <img src="assets/icons/map.svg" width="22" height="22" align="top"> How nearby drops are found

<a href="docs/05-systems/nearby-feed.md">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/nearby-flow-dark.svg">
  <img alt="Four steps: send position and radius, filter and page the drops, show hotspots on the map, and refuse a listen when the drop is outside the radius." src="assets/readme/nearby-flow-light.svg" width="100%">
</picture>
</a>

## <img src="assets/icons/graduation-cap.svg" width="22" height="22" align="top"> Key engineering problems

| &nbsp;&nbsp;&nbsp; | The problem | How it was solved | Read |
|---|---|---|---|
| <img src="assets/icons/map.svg" width="20" height="20" align="top"> | Making distance a rule | The API computes the distance to a drop and refuses a listen outside the radius. The app is not trusted to decide. | [Nearby feed](docs/05-systems/nearby-feed.md) · [ADR-001](docs/04-decisions/001-server-side-radius.md) |
| <img src="assets/icons/send.svg" width="20" height="20" align="top"> | Keeping audio off the API | Presigned uploads straight to object storage, playback from a CDN, and only the object key stored. | [Audio upload](docs/05-systems/audio-upload-and-playback.md) · [ADR-003](docs/04-decisions/003-presigned-direct-uploads.md) |
| <img src="assets/icons/rocket.svg" width="20" height="20" align="top"> | Weak settings in production | Staging and production refuse to start with missing or default secrets. | [ADR-002](docs/04-decisions/002-fail-fast-configuration.md) · [Release](docs/07-infra-ops/release-and-deployment.md) |
| <img src="assets/icons/key-round.svg" width="20" height="20" align="top"> | Sessions | Short-lived access tokens, a refresh token, one session per device, revocable in Redis. | [Accounts and sessions](docs/05-systems/accounts-and-sessions.md) · [ADR-004](docs/04-decisions/004-session-pair-with-redis.md) |
| <img src="assets/icons/lock.svg" width="20" height="20" align="top"> | One-time codes | Emailed, from a cryptographic source, compared in constant time, destroyed after five wrong tries. | [ADR-006](docs/04-decisions/006-codes-delivery-and-attempt-limits.md) |
| <img src="assets/icons/shield-check.svg" width="20" height="20" align="top"> | Who the client is | Forwarded headers are trusted only from known proxies, so a caller cannot dodge a rate limit by lying. | [ADR-007](docs/04-decisions/007-trust-forwarded-headers-only-from-proxies.md) |
| <img src="assets/icons/triangle-alert.svg" width="20" height="20" align="top"> | Known limits | Exact coordinates, a client-reported position and uncapped uploads are written down, not hidden. | [Known gaps](docs/known-gaps.md) |

## <img src="assets/icons/book-open.svg" width="22" height="22" align="top"> Where to start

| If you want to | Read, in this order |
|---|---|
| <img src="assets/icons/eye.svg" width="20" height="20" align="top"> **Get an overview in ten minutes** | [What Voice Drop is](docs/00-overview/what-voice-drop-is.md) → the table above → [Known gaps](docs/known-gaps.md) |
| <img src="assets/icons/smartphone.svg" width="20" height="20" align="top"> **See what it does** | [Features](docs/08-product/features.md) → [What Voice Drop is](docs/00-overview/what-voice-drop-is.md) |
| <img src="assets/icons/layers.svg" width="20" height="20" align="top"> **Understand the design** | [System architecture](docs/01-architecture/system-architecture.md) → [Core systems](docs/README.md) → [Decisions](docs/README.md) |
| <img src="assets/icons/rocket.svg" width="20" height="20" align="top"> **Run it** | [Setup](SETUP.md) → [Release runbook](RELEASE_RUNBOOK.md) |
| <img src="assets/icons/list-checks.svg" width="20" height="20" align="top"> **Look up a detail** | [Documentation map](MAP.md) → [API reference](docs/03-api/api-reference.md) → [Glossary](GLOSSARY.md) |

## <img src="assets/icons/layers.svg" width="22" height="22" align="top"> What is in the docs

<details open>
<summary><b>Section map</b></summary>

| Section | What you will find |
|---|---|
| <img src="assets/icons/lightbulb.svg" width="20" height="20" align="top"> Overview | The product and the tech stack, with reasons |
| <img src="assets/icons/map.svg" width="20" height="20" align="top"> Architecture | Parts, modes, request path and failure modes |
| <img src="assets/icons/database.svg" width="20" height="20" align="top"> Data and API | What is stored, including location data, and every route group |
| <img src="assets/icons/scale.svg" width="20" height="20" align="top"> Decisions | Seven decision records with the options weighed |
| <img src="assets/icons/workflow.svg" width="20" height="20" align="top"> Core systems | Nearby feed, uploads, sessions, notifications and moderation |
| <img src="assets/icons/shield-check.svg" width="20" height="20" align="top"> Security | Request protections and what each third party receives |
| <img src="assets/icons/cloud.svg" width="20" height="20" align="top"> Operations | Release gates, testing and observability |
| <img src="assets/icons/smartphone.svg" width="20" height="20" align="top"> Product | The feature list |

</details>

## <img src="assets/icons/folder.svg" width="22" height="22" align="top"> Repository layout

| Folder | What it is |
| --- | --- |
| `projectKfrontend` | The mobile app, built with React Native. It handles recording, the map, playback, sign-in and notifications. |
| `projectKBackend` | The API, built with FastAPI. It handles accounts, profiles, the nearby feed, audio uploads and notifications. |
| `website` | A standalone landing site, built with Vite and React. |
| `docs` | The design documentation. |

## <img src="assets/icons/lock.svg" width="22" height="22" align="top"> Configuration and secrets

No keys, tokens or credentials are included. Every secret is read from an environment file or a build setting.

- Backend: copy `projectKBackend/.env.example` to `.env`. The real file is git-ignored.
- Google Maps on iOS: set the `GOOGLE_MAPS_IOS_API_KEY` build setting in Xcode. It is empty in the project file on purpose. Restrict your own key to the app's bundle ID in Google Cloud.
- Google Maps on Android: provide `GOOGLE_MAPS_ANDROID_API_KEY` as described in the app README.

Step-by-step instructions for Windows, macOS and Linux are in [SETUP.md](SETUP.md). The checks to pass before a production release are in [RELEASE_RUNBOOK.md](RELEASE_RUNBOOK.md).

<div align="center">

---

Built by **Tirumalesh Nagothi**

<sub>Code licensed under [MIT](LICENSE) · Documentation licensed under [CC BY 4.0](docs/LICENSE.md) · [Map](MAP.md) · [Glossary](GLOSSARY.md) · [Changelog](CHANGELOG.md) · Technology logos belong to their owners and appear only to show what was used.</sub>

</div>
