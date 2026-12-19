# Documentation map

[Home](README.md) › Map

Every document, grouped by section.

```mermaid
flowchart LR
  S00["00 Overview"] --> S01["01 Architecture"]
  S01 --> S02["02 Data"]
  S01 --> S03["03 API"]
  S01 --> S05["05 Core systems"]
  S05 --> S04["04 Decisions"]
  S05 --> S06["06 Security"]
  S05 --> S07["07 Operations"]
  S00 --> S08["08 Product"]
```

| Section | Documents |
|---|---|
| **00 Overview** | [What Voice Drop is](docs/00-overview/what-voice-drop-is.md) · [Tech stack](docs/00-overview/tech-stack.md) |
| **01 Architecture** | [System architecture](docs/01-architecture/system-architecture.md) |
| **02 Data** | [Data model](docs/02-data/data-model.md) |
| **03 API** | [API reference](docs/03-api/api-reference.md) |
| **04 Decisions** | [001 Server-side radius](docs/04-decisions/001-server-side-radius.md) · [002 Fail-fast configuration](docs/04-decisions/002-fail-fast-configuration.md) · [003 Presigned direct uploads](docs/04-decisions/003-presigned-direct-uploads.md) · [004 Session pair with Redis](docs/04-decisions/004-session-pair-with-redis.md) · [005 Hotspots](docs/04-decisions/005-hotspots-instead-of-pins.md) · [006 Codes](docs/04-decisions/006-codes-delivery-and-attempt-limits.md) · [007 Forwarded headers](docs/04-decisions/007-trust-forwarded-headers-only-from-proxies.md) |
| **05 Core systems** | [Nearby feed](docs/05-systems/nearby-feed.md) · [Audio upload and playback](docs/05-systems/audio-upload-and-playback.md) · [Accounts and sessions](docs/05-systems/accounts-and-sessions.md) · [Notifications](docs/05-systems/notifications.md) · [Reports and moderation](docs/05-systems/reports-and-moderation.md) |
| **06 Integrations and security** | [Request protections](docs/06-integrations-security/request-protections.md) · [Third-party services](docs/06-integrations-security/third-party-services.md) |
| **07 Infrastructure and operations** | [Release and deployment](docs/07-infra-ops/release-and-deployment.md) · [Testing strategy](docs/07-infra-ops/testing-strategy.md) · [Observability](docs/07-infra-ops/observability.md) |
| **08 Product** | [Features](docs/08-product/features.md) |
| **Reference** | [Known gaps](docs/known-gaps.md) · [Documentation standard](docs/STYLE.md) · [Glossary](GLOSSARY.md) · [Changelog](CHANGELOG.md) · [Setup](SETUP.md) · [Release runbook](RELEASE_RUNBOOK.md) |
