# Data model

[Docs](../README.md) › Data

## Goals

- Store only what the feed and the notification rules need.
- Keep audio out of the database.

## Records

| Record | Contents |
| --- | --- |
| User | Username, email, sign-in method, profile fields, settings. |
| Drop | Title, owner, latitude and longitude, duration, waveform peaks, audio object key, counts of likes and listens, creation time. |
| Engagement | Likes, reactions, saves, pins and hides, each a separate record tied to a user and a drop. |
| Relationship | Follows, blocks and mutes between users. |
| Report | The reporter, the target, a reason and a status. |
| Notification | Recipient, type, grouping key, read state. |
| Notification device and preference | The push subscription for a device, and the channels a user turned on or off per type. |
| Milestone and digest state | Which listen milestones and which nearby digests were already sent. |

## Location data

A drop stores the coordinates the app sends when the clip is created. Location queries use a geospatial index on those coordinates. A person's own position is used to answer a request and is not part of a drop.

## Audio

Audio files are not stored in the database. A drop holds the object key, and the playback address is built from the CDN address and the key.

## Failure modes

| Failure | Effect |
| --- | --- |
| Database index missing | Radius queries and notification deduplication slow down or repeat. Indexes are created at startup. |
| Object key points to a removed file | The drop exists, but playback fails. |

## Limits and known gaps

- Coordinates are stored as sent. The data model does not blur or round them.
