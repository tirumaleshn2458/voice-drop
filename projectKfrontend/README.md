This is a new [**React Native**](https://reactnative.dev) project, bootstrapped using [`@react-native-community/cli`](https://github.com/react-native-community/cli).

# Voice Drop Central Config

Frontend runtime config is centralized under `src/config/`:

- `appConfig.js`: branding, URLs, environment, API/media endpoints, auth provider flags, map defaults, media limits, app behavior
- `themeConfig.js`: light/dark semantic color tokens + compatibility mappings
- `runtimeConfig.js`: runtime env/global readers
- `index.js`: shared exports

Use environment/runtime variables instead of hardcoding values in screens/components.

Primary runtime variables:

- Environment/API:
  - `VOICE_DROP_ENV` (`development`, `staging`, `production`)
  - `VOICE_DROP_API_BASE_URL` (or `PROJECTK_API_BASE_URL` / `API_BASE_URL`)
  - `VOICE_DROP_API_TIMEOUT_MS`
- Branding/URLs:
  - `VOICE_DROP_APP_NAME`, `VOICE_DROP_APP_TITLE`, `VOICE_DROP_TAGLINE`
  - `VOICE_DROP_SUPPORT_EMAIL`
  - `VOICE_DROP_TERMS_URL`, `VOICE_DROP_PRIVACY_URL`
- Theme:
  - `VOICE_DROP_DEFAULT_THEME_MODE` (`system`, `dark`, `light`)
  - `VOICE_DROP_PRIMARY_COLOR`, `VOICE_DROP_ACCENT_COLOR`
- Providers:
  - `VOICE_DROP_GOOGLE_WEB_CLIENT_ID` (or `GOOGLE_WEB_CLIENT_ID`)
  - `VOICE_DROP_APPLE_CLIENT_AUDIENCE`
- Notifications:
  - `VOICE_DROP_ONESIGNAL_APP_ID` (or `PROJECTK_ONESIGNAL_APP_ID`)
- Map:
  - `GOOGLE_MAPS_ANDROID_API_KEY` (native)
  - `GOOGLE_MAPS_IOS_API_KEY` (native / `Info.plist` `GMSApiKey`)
  - `VOICE_DROP_DEFAULT_LAT`, `VOICE_DROP_DEFAULT_LNG`

Release preflight example:

```sh
VOICE_DROP_ENV=production \
VOICE_DROP_API_BASE_URL=https://api.example.com \
VOICE_DROP_ONESIGNAL_APP_ID=... \
VOICE_DROP_GOOGLE_WEB_CLIENT_ID=... \
GOOGLE_MAPS_ANDROID_API_KEY=... \
GOOGLE_MAPS_IOS_API_KEY=... \
npm run preflight:release
```

## OneSignal Native Setup Notes

- Frontend uses only OneSignal App ID via `VOICE_DROP_ONESIGNAL_APP_ID` or `PROJECTK_ONESIGNAL_APP_ID`.
- Never place OneSignal REST API keys in frontend runtime variables.
- Android 13+ permission is declared in `AndroidManifest.xml` as `POST_NOTIFICATIONS`.
- iOS native push still requires manual Xcode capabilities:
  - enable **Push Notifications**
  - enable **Background Modes** -> **Remote notifications**
- Configure APNs in OneSignal dashboard (Auth Key) and FCM for Android app package `com.projectk`.

# Getting Started

> **Note**: Make sure you have completed the [Set Up Your Environment](https://reactnative.dev/docs/set-up-your-environment) guide before proceeding.

## Step 1: Start Metro

First, you will need to run **Metro**, the JavaScript build tool for React Native.

To start the Metro dev server, run the following command from the root of your React Native project:

```sh
# Using npm
npm start

# OR using Yarn
yarn start
```

## Step 2: Build and run your app

With Metro running, open a new terminal window/pane from the root of your React Native project, and use one of the following commands to build and run your Android or iOS app:

### Android

```sh
# Using npm
npm run android

# OR using Yarn
yarn android
```

### iOS

For iOS, remember to install CocoaPods dependencies (this only needs to be run on first clone or after updating native deps).

The first time you create a new project, run the Ruby bundler to install CocoaPods itself:

```sh
bundle install
```

Then, and every time you update your native dependencies, run:

```sh
bundle exec pod install
```

For more information, please visit [CocoaPods Getting Started guide](https://guides.cocoapods.org/using/getting-started.html).

```sh
# Using npm
npm run ios

# OR using Yarn
yarn ios
```

If everything is set up correctly, you should see your new app running in the Android Emulator, iOS Simulator, or your connected device.

This is one way to run your app — you can also build it directly from Android Studio or Xcode.

## Step 3: Modify your app

Now that you have successfully run the app, let's make changes!

Open `App.tsx` in your text editor of choice and make some changes. When you save, your app will automatically update and reflect these changes — this is powered by [Fast Refresh](https://reactnative.dev/docs/fast-refresh).

When you want to forcefully reload, for example to reset the state of your app, you can perform a full reload:

- **Android**: Press the <kbd>R</kbd> key twice or select **"Reload"** from the **Dev Menu**, accessed via <kbd>Ctrl</kbd> + <kbd>M</kbd> (Windows/Linux) or <kbd>Cmd ⌘</kbd> + <kbd>M</kbd> (macOS).
- **iOS**: Press <kbd>R</kbd> in iOS Simulator.

## Congratulations! :tada:

You've successfully run and modified your React Native App. :partying_face:

### Now what?

- If you want to add this new React Native code to an existing application, check out the [Integration guide](https://reactnative.dev/docs/integration-with-existing-apps).
- If you're curious to learn more about React Native, check out the [docs](https://reactnative.dev/docs/getting-started).

# Troubleshooting

If you're having issues getting the above steps to work, see the [Troubleshooting](https://reactnative.dev/docs/troubleshooting) page.

# Learn More

To learn more about React Native, take a look at the following resources:

- [React Native Website](https://reactnative.dev) - learn more about React Native.
- [Getting Started](https://reactnative.dev/docs/environment-setup) - an **overview** of React Native and how setup your environment.
- [Learn the Basics](https://reactnative.dev/docs/getting-started) - a **guided tour** of the React Native **basics**.
- [Blog](https://reactnative.dev/blog) - read the latest official React Native **Blog** posts.
- [`@facebook/react-native`](https://github.com/facebook/react-native) - the Open Source; GitHub **repository** for React Native.
