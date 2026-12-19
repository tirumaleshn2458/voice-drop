# 002 Refuse unsafe configuration at startup

[Docs](../README.md) › Decisions

## Status

Accepted.

## Context

A service that starts with a default secret, an open origin list or a half-configured storage account looks healthy and fails later, or worse, runs insecurely.

## Options

| Option | Result |
| --- | --- |
| Start and log a warning | The service runs with the weak setting. |
| Refuse to start | The problem is found before traffic arrives. |

## Decision

In staging and production the API validates its settings at startup and exits with a list of problems. It checks for a database address, signing secrets that are not defaults and are at least 24 characters long, the development login turned off, an explicit origin list without a wildcard, storage settings that are all present or all absent, https for the CDN and push provider addresses, a push app identifier, and mail settings so one-time codes can be sent. A separate preflight script runs the same checks before a release.

## Consequences

- **Positive:** unsafe settings are found at deploy time.
- **Negative:** a missing optional setting can block a deploy, and every environment must be configured fully.

## Revisit when

The list of required settings grows long enough that the preflight needs its own documentation.
