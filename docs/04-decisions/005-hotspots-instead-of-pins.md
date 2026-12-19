# 005 Show hotspots instead of every drop on the map

[Docs](../README.md) › Decisions

## Status

Accepted.

## Context

A busy place can hold many drops. One pin each would cover the map and slow the app.

## Options

| Option | Result |
| --- | --- |
| A pin for every drop | Exact, but unreadable and heavy. |
| Clusters with a radius that grows with the count | Readable, with the list for detail. |

## Decision

The map asks for clusters inside its visible bounds. A cluster's circle grows with its count, between 60 and 350 meters. The list view pages through the individual drops.

## Consequences

- **Positive:** the map stays readable and the response stays small.
- **Negative:** the circle is a display hint, not a precise boundary.

## Revisit when

Users need to find a single drop on the map.
