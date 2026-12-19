# Nearby feed

[Docs](../README.md) › Systems

## Goals

- Show a person the drops around them, quickly and in stable pages.
- Only let someone interact with a drop that is within reach.
- Show where clips are concentrated without listing every one.

## Data model

Each drop carries its coordinates. Nearby queries use a geospatial filter over a circle around the viewer. Drops from users the viewer has hidden, and drops the viewer has hidden, are left out.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../assets/readme/nearby-flow-dark.svg">
  <img alt="Four steps: send position and radius, filter and page, hotspots, listen with a distance check." src="../../assets/readme/nearby-flow-light.svg" width="100%">
</picture>

## Flow

1. **Nearby request.** The app sends its position, a radius between 100 and 1,000 meters, a page size up to 100 and an optional cursor. The default radius is 100 meters and the default page size is 12.
2. **Modes.** A request states why it is being made: a full refresh, a hard refresh, an incremental refresh, a map bounds change, loading more, or after an upload. The API uses the mode to decide how much to return.
3. **Paging.** Pages use a cursor built from the creation time and the identifier of the last drop, so new drops do not shift later pages.
4. **Hotspots.** The map asks for clusters inside its visible bounds. Each cluster has a circle whose radius grows with the number of drops in it, between 60 and 350.
5. **Listening.** The app reports a listen with its position and radius. The service computes the great-circle distance to the drop and refuses the request if the drop is outside the radius.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| Radius outside 100 to 1,000 | The request is rejected. |
| Viewer position missing on a listen | The distance check does not run. See Known gaps. |
| Cursor from an older query | A cursor that cannot be read is ignored and the first page is returned. |

## Limits and known gaps

- Distance is computed from the position the app reports. The API cannot tell a false position from a real one.
- Counting drops inside a radius is done for each request and is not cached.
