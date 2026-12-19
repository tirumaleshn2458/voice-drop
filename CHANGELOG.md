# Changelog

[Home](README.md) › Changelog

What changed while this project was prepared for publication. The project's earlier history is not part of this repository, so no earlier dates are claimed.

| When | Milestone |
|---|---|
| Dec 2026 | Repository published with an MIT license for the code and CC BY 4.0 for the documentation |
| Dec 2026 | Credentials and account identifiers removed from the project files before publication |
| Dec 2026 | Design documentation written: overview, architecture, data, API, systems, seven decisions, security, operations and known gaps |
| Dec 2026 | Setup guide added for Windows, macOS and Linux |
| Dec 2026 | The UI component library was renamed so it is separate from other projects, and files left over from them were removed |

## Security fixes before publication

A review of the code found four problems. They were fixed and covered by tests. See [Known gaps](docs/known-gaps.md) for the list and the decision records for the reasoning.

| Area | Change | Why |
|---|---|---|
| Scheduling | An open route that let any signed-in user create or update cloud schedules was removed | Nothing in the app used it |
| One-time codes | Codes are now emailed, use a cryptographic source, are compared in constant time and are destroyed after five wrong tries | They were never sent and could be guessed without limit ([ADR-006](docs/04-decisions/006-codes-delivery-and-attempt-limits.md)) |
| Rate limiting | Forwarded headers are trusted only from configured proxies, and idle counters are purged | A caller could dodge limits by lying about its address ([ADR-007](docs/04-decisions/007-trust-forwarded-headers-only-from-proxies.md)) |
| Uploads | Object keys carry a random segment, only audio types are accepted, and local upload routes work in development only with a size cap | Callers chose the key, so one person could overwrite another's audio ([audio upload](docs/05-systems/audio-upload-and-playback.md)) |
