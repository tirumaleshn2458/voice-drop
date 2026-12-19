# Tech stack

[Docs](../README.md) › Overview

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../assets/readme/built-with-dark.svg">
  <img alt="Technologies used in Voice Drop" src="../../assets/readme/built-with-light.svg" width="100%">
</picture>

| Layer | Choice | Why it is here |
| --- | --- | --- |
| Mobile app | React Native 0.84, React Navigation, Zustand, Axios | One codebase for iOS and Android |
| Maps and location | react-native-maps and device location | The product is location-first |
| Push | OneSignal | One service for both platforms |
| API | FastAPI with Pydantic | Typed request and response models |
| Database | MongoDB through an async driver | Documents and geospatial queries |
| Sessions | Redis, with an in-memory fallback | Revocable sessions |
| Tokens | Signed JWT pairs | Short-lived access, longer refresh |
| Email | SMTP | One-time codes |
| Audio | S3 presigned uploads and a CDN | Audio never passes through the API |
| Website | Vite and React | A separate landing site |
| Tests | pytest on the API, Jest on the app | See [Testing strategy](../07-infra-ops/testing-strategy.md) |
