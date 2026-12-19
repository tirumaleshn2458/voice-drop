# Voice Drop documentation

How a location-based voice app was designed, and why. These documents describe the reasoning, the data and the known gaps. The source code is in the rest of this repository.

## Contents

| Section | Document | What it covers |
| --- | --- | --- |
| Overview | [What Voice Drop is](00-overview/what-voice-drop-is.md) | The product and its three parts |
| Architecture | [System architecture](01-architecture/system-architecture.md) | Parts, modes, request protections |
| Data | [Data model](02-data/data-model.md) | What is stored and what location data it holds |
| Systems | [Nearby feed](05-systems/nearby-feed.md) | How drops are found and why distance is enforced |
| Systems | [Audio upload and playback](05-systems/audio-upload-and-playback.md) | How audio gets from a phone to a listener |
| Systems | [Accounts and sessions](05-systems/accounts-and-sessions.md) | Sign-in, tokens, session store |
| Systems | [Notifications](05-systems/notifications.md) | Push and in-app rules |
| Systems | [Reports and moderation](05-systems/reports-and-moderation.md) | Reports, blocking, moderation actions |
| Decisions | [001 Enforce the listening radius on the server](04-decisions/001-server-side-radius.md) | Why distance is checked by the API |
| Decisions | [002 Refuse unsafe configuration at startup](04-decisions/002-fail-fast-configuration.md) | Why staging and production will not start with weak settings |
| Overview | [Tech stack](00-overview/tech-stack.md) | Choices |
| API | [API reference](03-api/api-reference.md) | Routes by job |
| Security | [Request protections](06-integrations-security/request-protections.md) | Rate limits, logging, origins |
| Security | [Third-party services](06-integrations-security/third-party-services.md) | What each service receives |
| Operations | [Release and deployment](07-infra-ops/release-and-deployment.md) | The release gates |
| Operations | [Testing strategy](07-infra-ops/testing-strategy.md) | Layers and gaps |
| Operations | [Observability](07-infra-ops/observability.md) | What can be seen |
| Decisions | [003](04-decisions/003-presigned-direct-uploads.md), [004](04-decisions/004-session-pair-with-redis.md), [005](04-decisions/005-hotspots-instead-of-pins.md), [006](04-decisions/006-codes-delivery-and-attempt-limits.md), [007](04-decisions/007-trust-forwarded-headers-only-from-proxies.md) | Uploads, sessions, hotspots, codes, client identity |
| Product | [Features](08-product/features.md) | What a person can do, by job |
| Style | [Documentation standard](STYLE.md) | Rules for these documents |
| Gaps | [Known gaps](known-gaps.md) | What is unfinished or limited |

## Conventions

- Claims point to the system or decision document that backs them.
- Numbers appear only where they are fixed in the code or configuration.
- No keys, hostnames, account identifiers or file names appear in these documents.
- Gaps are written as plainly as strengths.

## License

The documentation is licensed under CC BY 4.0, see [LICENSE](LICENSE.md). The source code is licensed under MIT, see the license file at the repository root.
