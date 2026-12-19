# 007 Trust forwarded headers only from known proxies

[Docs](../README.md) › Decisions

## Status

Accepted.

## Context

The rate limiter needs to know who is calling. Behind a reverse proxy the socket address is the proxy, so the real address arrives in a forwarded header. Any caller can send that header.

## Options

| Option | Result |
| --- | --- |
| Always read the header | A caller picks a new identity on every request and never hits a limit. |
| Never read the header | Behind a proxy, every caller shares one counter. |
| Read it only when the direct peer is a configured proxy | Correct behind a known proxy and safe without one. |

## Decision

A list of trusted proxy addresses or networks is configured. The forwarded header is used only when the direct peer is in that list, and the client is the first address from the right that is not itself a trusted proxy. Otherwise the socket address is used.

## Consequences

- **Positive:** a caller cannot choose its own identity.
- **Negative:** the proxy list must be kept current, and an unlisted proxy makes all callers share one counter.

## Revisit when

Limits move to a shared store, or the platform supplies a verified client address.
