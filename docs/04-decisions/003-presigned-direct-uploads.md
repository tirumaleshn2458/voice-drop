# 003 Upload audio directly to object storage

[Docs](../README.md) › Decisions

## Status

Accepted.

## Context

Voice clips are large compared with API requests. Passing them through the API would tie up workers and bandwidth.

## Options

| Option | Result |
| --- | --- |
| Upload through the API | One path to check, but the API carries every byte. |
| Presigned upload to storage | The API issues a short-lived address and never sees the audio. |

## Decision

The API returns a presigned upload address and an object key. The app uploads straight to storage and then creates the drop with the key. Playback uses the CDN address plus the key.

## Consequences

- **Positive:** audio load does not touch the API, and the stored reference does not depend on a host name.
- **Negative:** the API cannot inspect the file, so it trusts the declared content type.

## Revisit when

Abuse of uploads needs content checks before a drop is created.
