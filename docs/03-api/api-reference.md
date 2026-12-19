# API reference

[Docs](../README.md) › API

## Purpose

The routes the app calls, grouped by job. Every response uses one envelope. Request bodies are validated by typed models.

## Accounts and sessions

| Route | Job |
| --- | --- |
| POST register, register/email/request-code, register/email/verify-code | Create an account with a confirmed email |
| POST check-username, complete-setup | Claim a username and finish the profile |
| POST login, auto-login, refresh-token | Sign in, resume, and rotate tokens |
| POST social/google, social/apple | Sign in with a provider |
| POST forgot-password, forgot-password/verify, forgot-password/confirm | Reset a password |
| POST logout, logout-all | End this session, or every session |
| POST account/change-password, account/deactivate, account/email/request-code and verify-code, DELETE account/delete | Account changes |

## People

| Route | Job |
| --- | --- |
| GET me, PATCH me | The signed-in profile |
| GET and POST and DELETE for follow, mute and block on a username | Relationships |
| GET blocked-users, muted-users | Lists |
| GET a username, its drops, highlights and activity map | Another person's profile |
| POST report on a username | Report a person |

## Drops

| Route | Job |
| --- | --- |
| POST feed/create-voice-drop | Create a drop at a position |
| POST retrieve-nearby-drops | Drops inside a radius, in pages |
| POST retrieve-drop-hotspots | Clusters inside map bounds |
| POST feed/drops/{id}/listen | Record a listen from inside the radius |
| GET a drop, GET top reactions | Read one drop |
| POST and DELETE like, reaction, save, pin and hide | Engagement |
| POST report on a drop | Report a drop |
| DELETE a drop | Remove your own drop |
| GET me/saved | Saved drops |

## Audio

| Route | Job |
| --- | --- |
| POST aws/upload-url | A presigned upload address and object key |
| PUT and GET uploads/local/{key} | Local upload and playback for development |

## Notifications and settings

| Route | Job |
| --- | --- |
| GET notifications, unread-count | Read notifications |
| POST notifications/mark-read, notifications/device-token | Read state and push registration |
| PUT settings/notifications | Per-type controls |

## Moderation

| Route | Job |
| --- | --- |
| POST content/{id}/status | Change a drop's status, with the moderation token |
| POST reports/{id}/status | Change a report's status, with the moderation token |

## Operations

| Route | Job |
| --- | --- |
| GET health | Liveness |
| GET api/system/info | Mode, whether the development login is on, whether uploads and the scheduler are configured |
| POST scheduler/schedule | Create or update a one-time cloud schedule. See [Known gaps](../known-gaps.md) |

## Limits and known gaps

- This reference is written by hand and can drift from the code.
