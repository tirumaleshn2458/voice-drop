# 001 Enforce the listening radius on the server

[Docs](../README.md) › Decisions

## Status

Accepted.

## Context

A drop is meant to be heard where it was left. If only the app enforced that, a changed client could play any drop from anywhere.

## Options

| Option | Result |
| --- | --- |
| The app hides far drops | Simple, but a modified client ignores it. |
| The API checks distance on each listen | One rule for every client. |

## Decision

The API computes the distance between the viewer's reported position and the drop, and refuses the request outside the viewer's radius, which is between 100 and 1,000 meters.

## Consequences

- **Positive:** the rule is the same for every client.
- **Negative:** the position is still reported by the client, so a false position passes the check.

## Revisit when

False positions become a real problem and a stronger signal than a reported position is available.
