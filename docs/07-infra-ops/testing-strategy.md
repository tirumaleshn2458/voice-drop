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
| Smoke | A script against staging | The main user path on a deployed API |

## Limits and known gaps

- The test files are organized around contracts, nearby counts, notifications and profile pinning. Moderation, uploads and account deletion are not the subject of any test file.
- Geographic filtering is tested through the nearby count, not at the edges of the radius.
