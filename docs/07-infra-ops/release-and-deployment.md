# Release and deployment

[Docs](../README.md) › Infrastructure and operations

## Goals

- Make a release a checklist that fails loudly.

## Flow

A release runbook defines seven gates, run in order:

1. **Backend settings.** A preflight script checks the production settings, including mail delivery and the list of trusted proxies.
2. **App settings.** A preflight script checks runtime keys, that the API address is https and not local, map configuration, the push app identifier and release metadata.
3. **Automated tests.** Backend and app suites.
4. **Staging smoke test.** A script signs in against a deployed staging API and walks the main flows: health, sign-in, resume, nearby drops, settings, device registration and notifications.
5. **Native builds.** Signing values for Android and build settings and capabilities for iOS.
6. **Push provider setup.** Platform credentials and the API key stored as a secret.
7. **Release decision.**

Environments are development, staging and production, each with its own database address.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| A gate fails | The release does not proceed. |
| Unsafe production settings | The API refuses to start. See [002](../04-decisions/002-fail-fast-configuration.md). |

## Limits and known gaps

- No automated pipeline in the repository runs these gates. They are run by hand.
