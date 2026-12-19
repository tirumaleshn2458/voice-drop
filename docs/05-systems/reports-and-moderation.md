# Reports and moderation

[Docs](../README.md) › Systems

## Goals

- Let people protect themselves immediately.
- Give moderators a way to act on reports.

## Tools for people

- Hide a drop, or mute or block a user. Hidden drops and muted or blocked users are removed from that person's feed.
- Report a drop or a user.

## Moderator actions

Two endpoints let a moderator change a drop's status and a report's status. Both require a shared token in the request. The API compares it in constant time and rejects an empty or wrong token.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Moderation token unset | Every moderation request is rejected. Production refuses to start without it. |
| Report on a removed drop | The report is kept with its status. |

## Limits and known gaps

- One shared token controls all moderator actions. Individual moderator accounts and an audit trail are not part of this design.
