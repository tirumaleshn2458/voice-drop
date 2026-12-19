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

The code has no email sender. See [Known gaps](../known-gaps.md).

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Push provider down | In-app notifications still work. |
| CDN or storage down | Clips cannot play or upload. |

## Limits and known gaps

- The map key is a build setting in the iOS project and must be restricted to the app's bundle identifier at the provider.
