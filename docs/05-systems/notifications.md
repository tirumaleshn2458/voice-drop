# Notifications

[Docs](../README.md) › Systems

## Goals

- Tell people about activity they care about without flooding them.
- Let each person choose push, in-app or neither, per type.

## Types

| Type | Behaviour |
| --- | --- |
| New followers | Grouped. Several followers become one notification with a count. |
| Listen milestones | Sent when a drop reaches 100, 500, 1,000, 5,000 or 10,000 listens. |
| Nearby activity digest | Sent when someone opens the app near activity. One digest per place and period. |

## Flow

1. An event creates a notification for the recipient.
2. The service checks the recipient's preferences for that type and picks the channels: push, in-app, both or none.
3. A grouping key merges repeats into the existing notification.
4. The push provider delivers to the devices the recipient registered.
5. The app reads the list, shows an unread count and marks notifications read.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Push provider not configured | Production refuses to start. |
| Device token expired | The device stops receiving push. In-app notifications remain. |
| Digest sent twice | A unique digest key per place and period prevents it. |

## Limits and known gaps

- Digest timing depends on someone opening the app near the activity. There is no schedule.
