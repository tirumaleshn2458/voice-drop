#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const rootDir = process.cwd();
const errors = [];
const warnings = [];

const firstEnv = (keys) => {
  for (const key of keys) {
    const value = `${process.env[key] || ''}`.trim();
    if (value) {
      return { key, value };
    }
  }
  return null;
};

const ensure = (condition, message) => {
  if (!condition) {
    errors.push(message);
  }
};

const warn = (condition, message) => {
  if (!condition) {
    warnings.push(message);
  }
};

const readText = (relativePath) => {
  const absolutePath = path.join(rootDir, relativePath);
  return fs.readFileSync(absolutePath, 'utf8');
};

const hasPattern = (text, pattern) => pattern.test(text);

const isHttpsUrl = (value) => /^https:\/\//i.test(value);
const isLocalLikeUrl = (value) => /localhost|127\.0\.0\.1|10\.0\.2\.2/i.test(value);

const apiBase = firstEnv(['VOICE_DROP_API_BASE_URL', 'PROJECTK_API_BASE_URL', 'API_BASE_URL']);
if (!apiBase) {
  errors.push('Missing API base URL. Set VOICE_DROP_API_BASE_URL, PROJECTK_API_BASE_URL, or API_BASE_URL.');
} else {
  ensure(
    isHttpsUrl(apiBase.value),
    `API base URL must be https for release (got ${apiBase.key}=${apiBase.value}).`
  );
  ensure(
    !isLocalLikeUrl(apiBase.value),
    `API base URL cannot point to localhost/emulator for release (got ${apiBase.key}=${apiBase.value}).`
  );
}

const googleWebClient = firstEnv([
  'VOICE_DROP_GOOGLE_WEB_CLIENT_ID',
  'PROJECTK_GOOGLE_WEB_CLIENT_ID',
  'GOOGLE_WEB_CLIENT_ID',
]);
ensure(
  Boolean(googleWebClient),
  'Missing Google web client ID. Set VOICE_DROP_GOOGLE_WEB_CLIENT_ID, GOOGLE_WEB_CLIENT_ID, or PROJECTK_GOOGLE_WEB_CLIENT_ID.'
);

const androidMapsKey = `${process.env.GOOGLE_MAPS_ANDROID_API_KEY || ''}`.trim();
const iosMapsKey = `${process.env.GOOGLE_MAPS_IOS_API_KEY || ''}`.trim();
ensure(Boolean(androidMapsKey), 'Missing GOOGLE_MAPS_ANDROID_API_KEY for Android release build.');
ensure(Boolean(iosMapsKey), 'Missing GOOGLE_MAPS_IOS_API_KEY for iOS release build.');

const oneSignalAppId = firstEnv(['VOICE_DROP_ONESIGNAL_APP_ID', 'PROJECTK_ONESIGNAL_APP_ID']);
ensure(
  Boolean(oneSignalAppId),
  'Missing OneSignal App ID. Set VOICE_DROP_ONESIGNAL_APP_ID or PROJECTK_ONESIGNAL_APP_ID.'
);

const appJsonRaw = readText('app.json');
let appJson = {};
try {
  appJson = JSON.parse(appJsonRaw);
} catch (_error) {
  errors.push('app.json is not valid JSON.');
}
if (appJson && typeof appJson === 'object') {
  ensure(appJson.displayName === 'Voice Drop', 'app.json displayName must be "Voice Drop".');
}

const androidManifest = readText('android/app/src/main/AndroidManifest.xml');
ensure(
  hasPattern(androidManifest, /android\.permission\.ACCESS_FINE_LOCATION/),
  'AndroidManifest.xml is missing ACCESS_FINE_LOCATION permission.'
);
ensure(
  hasPattern(androidManifest, /android\.permission\.POST_NOTIFICATIONS/),
  'AndroidManifest.xml is missing POST_NOTIFICATIONS permission for Android 13+.'
);
ensure(
  hasPattern(androidManifest, /android\.permission\.ACCESS_COARSE_LOCATION/),
  'AndroidManifest.xml is missing ACCESS_COARSE_LOCATION permission.'
);
ensure(
  hasPattern(androidManifest, /com\.google\.android\.geo\.API_KEY/),
  'AndroidManifest.xml is missing Google Maps API metadata (com.google.android.geo.API_KEY).'
);

const iosInfoPlist = readText('ios/projectK/Info.plist');
ensure(
  hasPattern(iosInfoPlist, /<key>GMSApiKey<\/key>/),
  'Info.plist is missing GMSApiKey entry.'
);
ensure(
  hasPattern(iosInfoPlist, /GOOGLE_MAPS_IOS_API_KEY/),
  'Info.plist GMSApiKey must reference GOOGLE_MAPS_IOS_API_KEY.'
);
ensure(
  hasPattern(iosInfoPlist, /NSLocationWhenInUseUsageDescription/),
  'Info.plist is missing NSLocationWhenInUseUsageDescription.'
);
ensure(
  hasPattern(iosInfoPlist, /NSMicrophoneUsageDescription/),
  'Info.plist is missing NSMicrophoneUsageDescription.'
);

const readme = readText('README.md');
warn(
  readme.includes('Voice Drop Central Config'),
  'README.md should include runtime config instructions for release.'
);

if (errors.length > 0) {
  console.error('Voice Drop frontend release preflight failed:\n');
  for (const item of errors) {
    console.error(`- ${item}`);
  }
  if (warnings.length > 0) {
    console.error('\nWarnings:');
    for (const item of warnings) {
      console.error(`- ${item}`);
    }
  }
  process.exit(1);
}

console.log('Voice Drop frontend release preflight passed.');
if (warnings.length > 0) {
  console.log('\nWarnings:');
  for (const item of warnings) {
    console.log(`- ${item}`);
  }
}
