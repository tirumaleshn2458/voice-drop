# What Voice Drop is

[Docs](../README.md) › Overview

## Summary

Voice Drop is a mobile app where people leave short voice clips at real places. Someone who is near a place can find the clips dropped there and listen to them. The distance is part of the product: a drop is meant to be heard where it was left.

## What people can do

- Record a clip and drop it at their location.
- See nearby drops on a map and in a list, and see where clips are concentrated.
- Listen, like, react, save and pin a clip.
- Follow, mute or block another person, hide a clip, and report a clip or a person.
- Get push and in-app notifications, with per-type controls.

## Parts

| Part | Stack |
| --- | --- |
| Mobile app | React Native, a map view, device location, an audio API, OneSignal push |
| API | FastAPI, MongoDB, Redis, S3 and a CDN for audio |
| Website | Vite and React, a standalone landing site |

## Status

The app, the API and the website are built. A release runbook defines the checks to pass before a production release. See [Known gaps](../known-gaps.md).
