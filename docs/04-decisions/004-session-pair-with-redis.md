# 004 Token pairs backed by a session store

[Docs](../README.md) › Decisions

## Status

Accepted.

## Context

Signed tokens alone cannot be revoked before they expire.

## Options

| Option | Result |
| --- | --- |
| Stateless tokens only | Simple, but logout cannot end a stolen session. |
| Tokens that carry a session identifier checked against a store | Logout and logout everywhere work. |

## Decision

Access and refresh tokens carry the username, a device identifier and a session identifier. Sessions live in Redis with a time to live, with an in-memory fallback when Redis is not available.

## Consequences

- **Positive:** a session can be ended on the server.
- **Negative:** the in-memory fallback is not safe with more than one API process.

## Revisit when

The service runs on more than one process without Redis.
