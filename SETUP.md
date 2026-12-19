# Setup and run guide

Step by step for Windows, macOS and Linux. It covers the API first, then the mobile app, then the website.

Read this first: **signing in and browsing work with only the API and a database. Recording and posting a drop also needs an S3 bucket and a CDN**, because the API only hands out cloud upload addresses. Section 6 explains how to set that up.

## 1. What you need

| Tool | Version | Used for |
| --- | --- | --- |
| Git | any recent | Getting the code |
| Python | 3.10 or newer | API |
| Node.js | 22.11 or newer | Mobile app and website |
| MongoDB | a recent version | Database |
| Redis | optional | Session store. Without it, sessions are kept in memory and end when the API restarts |
| Android Studio and a JDK | current | Android builds (Windows, macOS, Linux) |
| Xcode, CocoaPods and Ruby | current | iOS builds (macOS only) |

Install hints:

| Tool | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Python | python.org installer, tick "Add python.exe to PATH" | `brew install python` | package manager |
| Node.js | nodejs.org installer | `brew install node` | nvm or package manager |
| MongoDB | Docker, or MongoDB Community installer | Docker, or `brew install mongodb-community` | Docker, or MongoDB's repository |

Start MongoDB with Docker on any system:

```sh
docker run -d --name voicedrop-mongo -p 27017:27017 mongo:7
```

The API expects it at `127.0.0.1:27017` in development.

## 2. Get the code

```sh
git clone https://github.com/tirumaleshn2458/voice-drop.git voice-drop
cd voice-drop
```

## 3. Run the API

macOS and Linux:

```sh
cd projectKBackend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python -m uvicorn app.main:app --host 0.0.0.0 --port 4000 --reload
```

Windows (PowerShell):

```powershell
cd projectKBackend
py -3 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -m uvicorn app.main:app --host 0.0.0.0 --port 4000 --reload
```

If PowerShell blocks the activation script, run `Set-ExecutionPolicy -Scope Process Bypass` and activate again.

Check it: open http://127.0.0.1:4000/health.

In development the API starts without cloud settings. Useful development settings in `.env`:

| Setting | Meaning |
| --- | --- |
| `SERVER_MODE` | `development` (default), `staging` or `production`. The last two refuse to start with unsafe or missing settings |
| `ALLOW_DEV_FALLBACK_LOGIN` | Turns on a built-in development account. It is refused outside development |
| `MONGODB_URI_DEVELOPMENT` | Database address. Default is the local one |
| `REDIS_URL_DEVELOPMENT` | Leave empty to use the in-memory session store |

**Sign-up codes.** Registration, password reset and email change use a six-digit code. With no mail settings in development, the API puts the code in its response (`dev_otp`). To send real email, set `SMTP_HOST` and `SMTP_FROM_EMAIL` (and `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`). Staging and production require them.

## 4. Check the API

With the virtual environment active, from `projectKBackend`:

macOS and Linux:

```sh
PYTHONPATH=. python -m pytest -q
```

Windows (PowerShell):

```powershell
$env:PYTHONPATH = "."
python -m pytest -q
```

## 5. Run the mobile app

From the repository root:

```sh
cd projectKfrontend
npm ci
```

**Point the app at your API.** The app's API address is empty by default. Set it in the app's configuration module (the `eApiBaseUrl` constant near the top of `src/config/appConfig.js`) to:

| Where the app runs | API address |
| --- | --- |
| iOS simulator | `http://127.0.0.1:4000` |
| Android emulator | `http://10.0.2.2:4000` |
| A physical phone | `http://<your computer's address on the local network>:4000` |

Debug builds allow plain `http` for local development. Release builds require `https`.

**Android (any system).** Install Android Studio, create and start an emulator, then:

```sh
npm start
```

In a second terminal:

```sh
npm run android
```

The map needs a Google Maps key for Android. Put it in your Gradle properties file as `GOOGLE_MAPS_ANDROID_API_KEY=<your key>`. That file is `~/.gradle/gradle.properties` on macOS and Linux and `%USERPROFILE%\.gradle\gradle.properties` on Windows. Do not commit it.

**iOS (macOS only).**

```sh
bundle install
cd ios
bundle exec pod install
cd ..
npm run ios
```

In Xcode, set the build setting `GOOGLE_MAPS_IOS_API_KEY` to your own key for the app target. It is empty in this repository on purpose. Restrict the key to the app's bundle identifier in Google Cloud.

Push notifications need a OneSignal app. Set `VOICE_DROP_ONESIGNAL_APP_ID` the same way as the API address, and on the API set `ONESIGNAL_APP_ID` and `ONESIGNAL_REST_API_KEY`. Without them the app runs but cannot send push.

Run the app's checks with `npm test`.

## 6. Recording and posting drops

Audio goes straight from the phone to cloud storage, so the API needs these in `.env`, all together:

| Setting | Meaning |
| --- | --- |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | An AWS identity allowed to write to the bucket |
| `AWS_S3_UPLOAD_BUCKET` | The bucket for audio |
| `AWS_CLOUDFRONT_BASE_URL` | An `https://` CDN address in front of that bucket, used for playback |

Without them, the upload route answers that the service is not configured, and the app cannot post. Use a private test bucket and an identity limited to it.

## 7. Run the website

```sh
cd website
npm ci
npm run dev
```

The address it prints (usually http://localhost:5173) opens the landing site.

## 8. Before a real deployment

Follow the release runbook in `RELEASE_RUNBOOK.md`. In short: set strong JWT secrets, a real database address, explicit allowed origins, mail settings, the moderation token and the push provider's keys; set `TRUSTED_PROXY_IPS` if the API is behind a reverse proxy; and run the preflight script, `python scripts/release_preflight.py --mode production`, from `projectKBackend`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `python` is not found on Windows | Use `py -3`, or reinstall Python with "Add to PATH" ticked |
| The API exits at startup in staging or production | Read the logged list of missing or unsafe settings |
| The app cannot reach the API on Android | Use `10.0.2.2`, not `localhost`, and check the API runs on `0.0.0.0` |
| The map is blank | The Maps key for that platform is missing or restricted to another app |
| Posting a drop fails with "not configured" | Section 6 |
| Sessions end on every API restart | Redis is not configured. Set `REDIS_URL_DEVELOPMENT` |
| `pod install` fails | Run it with `bundle exec` from the `ios` folder, and make sure Xcode is installed |
