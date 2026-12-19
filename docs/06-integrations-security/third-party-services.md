# Third-party services

[Docs](../README.md) › Integrations and security

## Goals

- Know what each outside service receives.

## Services

| Service | Receives | Used for |
| --- | --- | --- |
| Object storage and CDN | Audio files | Storing and streaming clips |
| Push provider | A device token and the notification text | Push notifications |
| Google and Apple sign-in | Provider tokens verified by the API | Social sign-in |
| Map provider | Map tile and location requests from the app | The map view |
| Mail server (SMTP) | The recipient address and the one-time code | Sign-up, password reset and email change codes |

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Push provider down | In-app notifications still work. |
| Mail server down | Codes cannot be delivered. See [Accounts and sessions](../05-systems/accounts-and-sessions.md). |
| CDN or storage down | Clips cannot play or upload. |

## Limits and known gaps

- The map key is a build setting in the iOS project and must be restricted to the app's bundle identifier at the provider.
