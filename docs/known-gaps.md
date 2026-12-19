# Known gaps

[Docs](README.md) › Gaps

What is unfinished or limited, written as plainly as what works.

## Privacy

- Drops store the exact coordinates the app sends. They are not rounded or blurred.

## Integrity

- Distance rules rely on the position the app reports, which the API cannot verify.
- The API does not inspect uploaded audio. The content type is what the client declared.

## Security

- Codes are stored in the session store in plain form for their short lifetime, not hashed.
- The API creates a drop from any audio object key it is given and does not check who uploaded that key. New keys carry a random segment, so they cannot be guessed, but ownership is not recorded.
- Presigned uploads do not cap file size at the storage layer.
- The system information route needs no sign-in and reports the server mode and whether the development login is on.
- Rate limit counters are in process memory. See [Request protections](06-integrations-security/request-protections.md).

## Resolved before publication

Review of the code found four problems. They are fixed and covered by tests, and the reasoning is in [006](04-decisions/006-codes-delivery-and-attempt-limits.md) and [007](04-decisions/007-trust-forwarded-headers-only-from-proxies.md).

- A route let any signed-in user create or update cloud schedules with a target and input of their choosing. It was removed, because nothing in the app used it.
- One-time codes were generated and stored but never sent. They are now emailed, and staging and production refuse to start without mail settings.
- Codes came from a general-purpose random generator and could be guessed without limit. They now use a cryptographic source, are compared in constant time, and are destroyed after five wrong tries.
- Upload keys were chosen by the caller, so one person could overwrite another's audio by asking for the same name, and any content type was accepted. Keys now carry a random segment, only audio types are accepted, and the local disk upload routes work in development only, with a size cap.

## Operations

- Without Redis, sessions live in process memory. They end on restart and are not shared between API processes.
- Moderation uses one shared token and has no audit trail.
- Counting drops in a radius is done on each request and is not cached.

## Build status

- The app, API and website are built. Release readiness is decided by the checks in the release runbook.
