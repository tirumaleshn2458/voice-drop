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
| Cross-origin | An explicit origin list. Staging and production refuse a wildcard. |
| Response envelope | Every endpoint returns the same success and error shape. |

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Limit exceeded | The request is refused with a wait time. |
| Process restart | Counters reset. |

## Limits and known gaps

- The client identifier is the first address in the forwarded-for header, and then the real-address header, then the socket address. A caller can set those headers, so a caller can choose its own identity and avoid the limit unless a trusted proxy overwrites them.
- Counters are in process memory, so several API processes each keep their own.
