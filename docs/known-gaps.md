# Known gaps

[Docs](README.md) › Gaps

What is unfinished or limited, written as plainly as what works.

## Privacy

- Drops store the exact coordinates the app sends. They are not rounded or blurred.

## Integrity

- Distance rules rely on the position the app reports, which the API cannot verify.
- The API does not inspect uploaded audio. The content type is what the client declared.

## Operations

- Without Redis, sessions live in process memory. They end on restart and are not shared between API processes.
- Moderation uses one shared token and has no audit trail.
- Counting drops in a radius is done on each request and is not cached.

## Build status

- The app, API and website are built. Release readiness is decided by the checks in the release runbook.
