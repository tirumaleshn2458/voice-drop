# Voice Drop

Voice Drop is a mobile app where people leave short voice clips at real places. Anyone near a place can find the clips dropped there and listen to them.

This repository holds the full stack: the mobile app, the API behind it, and a marketing website.

## Repository layout

| Folder | What it is |
| --- | --- |
| `projectKfrontend` | The mobile app, built with React Native. It handles recording, the map, playback, sign-in and notifications. |
| `projectKBackend` | The API, built with FastAPI. It handles accounts, profiles, the nearby-drops feed, audio uploads and notifications. |
| `website` | A standalone landing site, built with Vite and React. |

## How the pieces fit

- The app signs users in with email, Google or Apple and keeps a short-lived access token with a refresh token.
- Audio is uploaded to object storage and streamed back through a CDN. The API stores only the object key.
- MongoDB holds accounts and drops, and Redis supports rate limiting and sessions.
- Push and in-app notifications go through OneSignal, with grouping rules to avoid spam.
- The API starts in development, staging or production mode and refuses to start in staging or production if secrets are missing or left at unsafe defaults.

## Running it locally

1. Backend: follow `projectKBackend/README.md`. Copy `.env.example` to `.env` and fill in your own values.
2. App: follow `projectKfrontend/README.md`.
3. Website: run `npm install` and `npm run dev` inside `website`.

## Configuration and secrets

No keys, tokens or credentials are included. Every secret is read from an environment file or a build setting.

- Backend: copy `projectKBackend/.env.example` to `.env`. The real file is git-ignored.
- Google Maps on iOS: set the `GOOGLE_MAPS_IOS_API_KEY` build setting in Xcode. It is empty in the project file on purpose. Restrict your own key to the app's bundle ID in Google Cloud.
- Google Maps on Android: provide `GOOGLE_MAPS_ANDROID_API_KEY` as described in the app README.

`RELEASE_RUNBOOK.md` lists the checks to pass before a production release.

## License

MIT. See `LICENSE`.

## Setup

Step-by-step instructions for Windows, macOS and Linux are in [SETUP.md](SETUP.md).

## Documentation and license

Design documentation (architecture, data, systems, decisions and known gaps) is in [docs/](docs/README.md) and is licensed under CC BY 4.0. The source code is licensed under MIT, see [LICENSE](LICENSE).
