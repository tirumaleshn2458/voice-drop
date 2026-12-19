# 006 Email codes, generate them securely, limit guesses

[Docs](../README.md) › Decisions

## Status

Accepted.

## Context

Sign-up, password reset and email change each use a six-digit code. A six-digit code has a million possibilities, so it is only safe if guesses are limited and the code cannot be predicted. An earlier version generated the code with a general-purpose random generator, never sent it, and accepted unlimited guesses until it expired.

## Options

| Option | Result |
| --- | --- |
| Rely on the general rate limit | The limit is per caller and was easy to dodge, so it does not bound guesses against one code. |
| Limit guesses per code | The bound holds whoever is asking. |

## Decision

- Generate codes with the operating system's secure random source.
- Compare them in constant time.
- Count wrong guesses on the code itself. After five, destroy the code.
- Email the code. Staging and production refuse to start without mail settings.
- If delivery fails during sign-up or email change, tell the person and clear the cooldown so they can retry at once. During password reset, report success either way, so the response never reveals whether an account exists.
- In development with no mail settings, return the code in the response so the flows can be tried.

## Consequences

- **Positive:** guessing one code succeeds with probability at most five in a million.
- **Negative:** a person who mistypes five times must request a new code, and the app needs a mail server.

## Revisit when

Codes need to be stored hashed, or sign-in moves to a provider that sends its own codes.
