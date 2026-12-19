# Testing strategy

[Docs](../README.md) › Infrastructure and operations

## Goals

- Protect the contracts the app depends on.

## Layers

| Layer | Tooling | Covers |
| --- | --- | --- |
| API | pytest | Response contracts, nearby counts, notification flow, profile pinning and highlights |
| App | Jest | Layout, timestamps, deep links, notification payloads, waveform preview, form behaviour |
| Static checks | ESLint and a custom check on the app's UI component props | Style and misuse |
| API security | pytest | Code generation and attempt limits, mail delivery and failure, client identity behind proxies, upload keys and types, local upload routes, startup checks |
| Smoke | A script against staging | The main user path on a deployed API |

## Limits and known gaps

- Moderation and account deletion are not the subject of any test file.
- Geographic filtering is tested through the nearby count, not at the edges of the radius.
