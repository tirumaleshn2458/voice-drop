# Known gaps

[Docs](README.md) › Gaps

What is unfinished or limited, written as plainly as what works.

## Privacy

- Drops store the exact coordinates the app sends. They are not rounded or blurred.

## Integrity

- Distance rules rely on the position the app reports, which the API cannot verify.
- The API does not inspect uploaded audio. The content type is what the client declared.

## Security

- **One-time schedule route.** Any signed-in user can ask the API to create or update a cloud schedule, choosing its name, time, target and input. The only checks are that the scheduler is configured and the user is signed in. The permissions of the scheduler role limit the damage, but the route has no per-user or admin check and no list of allowed targets. It should be restricted or removed before real use.
- **Verification codes are not delivered.** The API generates and stores a six-digit code for registration, password reset and email change, and returns it in the response only in development. The code contains no email sender, so these flows need a delivery step before production use.
- **Code generation.** The codes come from a general-purpose random generator, not a cryptographic one.
- **Client identity for rate limits.** See [Request protections](06-integrations-security/request-protections.md).

## Operations

- Without Redis, sessions live in process memory. They end on restart and are not shared between API processes.
- Moderation uses one shared token and has no audit trail.
- Counting drops in a radius is done on each request and is not cached.

## Build status

- The app, API and website are built. Release readiness is decided by the checks in the release runbook.
