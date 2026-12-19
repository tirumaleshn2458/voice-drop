# Audio upload and playback

[Docs](../README.md) › Systems

## Goals

- Keep audio traffic away from the API servers.
- Make the stored reference independent of where the audio is served from.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../assets/readme/drop-flow-dark.svg">
  <img alt="Four steps: ask for an upload address, upload to object storage, create the drop, play from the CDN." src="../../assets/readme/drop-flow-light.svg" width="100%">
</picture>

## Flow

1. **Request an upload address.** The app sends a file name, a content type and a folder. Only audio content types are accepted. The API sanitizes the name, aligns the file extension with the content type and builds an object key with a random segment, so the key is new every time.
2. **Upload.** The API returns a presigned address. The app uploads the file straight to object storage.
3. **Create the drop.** The app creates the drop with the object key, the coordinates, the duration and the waveform. The waveform is a list of up to 256 values from 0 to 100. A drop holds either an object key or a legacy audio address, and one of them is required.
4. **Play.** The playback address is the CDN address plus the object key. When no CDN is configured, the storage address is used.
5. **Development.** Without cloud storage, the API accepts uploads on a local route and serves them back from a local folder. These routes answer not found outside development, and uploads there are capped at 25 MB.

## Limits

- A clip can be up to 7,200 seconds long in the request schema.
- Upload requests are rate limited separately from sign-in requests.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Storage settings partly configured | Staging and production refuse to start. |
| CDN address not https | Staging and production refuse to start. |
| Storage not configured | Uploads fail. |

## Limits and known gaps

- The API does not inspect the uploaded file. The content type is what the client declared.
- Storage does not cap file size on presigned uploads.
- Creating a drop does not check who uploaded the object key. See [Known gaps](../known-gaps.md).
