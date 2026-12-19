# Request protections

[Docs](../README.md) › Integrations and security

## Goals

- Slow down abuse of sign-in and uploads.
- Trace each request across logs.

## Flow

| Layer | Behaviour |
| --- | --- |
| Rate limit | A sliding window of 60 seconds. Sign-in routes allow 120 requests and upload routes allow 80, per client. Limits are configurable and can be turned off. |
| Request identifier | Each request gets an identifier, taken from the caller's header or generated, and returned in the response. |
| Logging | Logs are written as JSON. |
| Client identity | See below. |
| Cross-origin | An explicit origin list. Staging and production refuse a wildcard. |
| Response envelope | Every endpoint returns the same success and error shape. |

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Limit exceeded | The request is refused with a wait time. |
| Process restart | Counters reset. |

## Client identity

Forwarded headers are chosen by the caller, so they are trusted only when the direct peer is a configured reverse proxy. Walking the forwarded chain from the right, the first address that is not itself a trusted proxy is the client. With no trusted proxies configured, the socket address is used. See [007](../04-decisions/007-trust-forwarded-headers-only-from-proxies.md).

## Limits and known gaps

- Counters are in process memory, so several API processes each keep their own. Idle counters are purged periodically so the table cannot grow without bound.
- Behind a proxy that is not listed, every caller shares the proxy's address.
