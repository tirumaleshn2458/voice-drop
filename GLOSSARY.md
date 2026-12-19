# Glossary

[Home](README.md) › Glossary

| Term | Meaning |
|---|---|
| **Drop** | A short voice clip left at a place. It carries a title, coordinates, a duration and a waveform. |
| **Radius** | The distance around a person inside which drops are found and can be heard. Between 100 and 1,000 meters. |
| **Hotspot** | A cluster of drops shown on the map as a circle. The circle grows with the number of drops, between 60 and 350 meters. |
| **Listen** | Playing a drop. The server checks the distance before it counts. |
| **Object key** | The name of an audio file in object storage. The API stores only this, never the audio. |
| **Presigned address** | A temporary address the app uploads one file to, issued by the API. |
| **CDN address** | Where playback is served from. The playback address is the CDN address plus the object key. |
| **Waveform** | Up to 256 values from 0 to 100, used to draw the clip. |
| **Cursor** | A marker built from the creation time and the identifier of the last drop, so paging stays stable. |
| **Access token** | A short-lived signed token that proves who is calling. |
| **Refresh token** | A longer-lived token exchanged for a new pair. |
| **Session** | One signed-in device. Held in Redis with a time to live. |
| **One-time code** | A six-digit code, emailed, for registration, password reset and email change. Five wrong tries destroy it. |
| **Listen milestone** | A notification sent when a drop reaches 100, 500, 1,000, 5,000 or 10,000 listens. |
| **Nearby digest** | One notification per place and period when someone opens the app near activity. |
| **Hide, mute, block** | Ways to remove a drop or a person from your own feed. |
| **Moderation token** | The shared token a moderator request must carry. |
| **Mode** | Development, staging or production. Staging and production check their settings at startup. |
| **Trusted proxy** | An address allowed to say who the real caller is through forwarded headers. |
