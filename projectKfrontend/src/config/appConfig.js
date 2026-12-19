import {
  getRuntimeBoolean,
  getRuntimeNumber,
  getRuntimeValue,
} from './runtimeConfig';

const normalizeEnvironment = (value) => {
  const normalized = `${value || ''}`.trim().toLowerCase();
  if (normalized === 'staging' || normalized === 'test' || normalized === 'testing') {
    return 'staging';
  }
  if (normalized === 'production' || normalized === 'prod' || normalized === 'release') {
    return 'production';
  }
  return 'development';
};

const environment = normalizeEnvironment(
  getRuntimeValue(['VOICE_DROP_ENV', 'PROJECTK_ENV', 'APP_ENV'], __DEV__ ? 'development' : 'production')
);

const eApiBaseUrl = '';
const deepLinkScheme = getRuntimeValue(['VOICE_DROP_DEEP_LINK_SCHEME'], 'projectk').trim().toLowerCase() || 'projectk';
const deepLinkHost = getRuntimeValue(['VOICE_DROP_DEEP_LINK_HOST'], 'projectk.app').trim().toLowerCase() || 'projectk.app';
const deepLinkWebBaseUrl = `https://${deepLinkHost}`;
const deepLinkProfilePath = getRuntimeValue(['VOICE_DROP_PROFILE_DEEP_LINK_PATH'], 'profile').trim() || 'profile';
const deepLinkDropPath = getRuntimeValue(['VOICE_DROP_DROP_DEEP_LINK_PATH'], 'drop').trim() || 'drop';

const apiBaseUrl = getRuntimeValue([
  'VOICE_DROP_API_BASE_URL',
  'PROJECTK_API_BASE_URL',
  'API_BASE_URL',
  '__PROJECTK_API_BASE_URL',
], eApiBaseUrl);

const supportEmail = getRuntimeValue(['VOICE_DROP_SUPPORT_EMAIL', 'PROJECTK_SUPPORT_EMAIL'], 'support@projectk.app');
const requestedHomeMapMode = getRuntimeValue(
  ['VOICE_DROP_HOME_MAP_MODE'],
  'sticky_snapshot',
).trim().toLowerCase();
const homeMapMode = requestedHomeMapMode === 'scrollable_map'
  ? 'scrollable_map'
  : 'sticky_snapshot';

export const APP_CONFIG = Object.freeze({
  environment: Object.freeze({
    name: environment,
    isDevelopment: environment === 'development',
    isStaging: environment === 'staging',
    isProduction: environment === 'production',
  }),

  branding: Object.freeze({
    appName: getRuntimeValue(['VOICE_DROP_APP_NAME', 'PROJECTK_APP_NAME'], 'projectk'),
    appTitle: getRuntimeValue(['VOICE_DROP_APP_TITLE', 'PROJECTK_APP_TITLE'], 'projectk'),
    tagline: getRuntimeValue(['VOICE_DROP_TAGLINE', 'PROJECTK_TAGLINE'], 'Hear the city, one voice at a time'),
    supportEmail,
    companyLegalName: getRuntimeValue(['VOICE_DROP_COMPANY_NAME', 'PROJECTK_COMPANY_NAME'], 'projectk'),
    logoSource: require('../RivalarcUI/assets/media/logo/logo.png'),
  }),

  urls: Object.freeze({
    appWebBaseUrl: getRuntimeValue(['VOICE_DROP_WEB_BASE_URL'], deepLinkWebBaseUrl),
    helpCenterUrl: getRuntimeValue(['VOICE_DROP_HELP_CENTER_URL'], 'https://projectk.app/help'),
    contactSupportUrl: getRuntimeValue(['VOICE_DROP_SUPPORT_URL'], `mailto:${supportEmail}`),
    reportBugUrl: getRuntimeValue(['VOICE_DROP_REPORT_BUG_URL'], 'https://projectk.app/support/bug'),
    featureRequestUrl: getRuntimeValue(['VOICE_DROP_FEATURE_REQUEST_URL'], 'https://projectk.app/support/feature'),
    termsUrl: getRuntimeValue(['VOICE_DROP_TERMS_URL'], 'https://projectk.app/terms'),
    privacyUrl: getRuntimeValue(['VOICE_DROP_PRIVACY_URL'], 'https://projectk.app/privacy'),
    openSourceLicensesUrl: getRuntimeValue(['VOICE_DROP_OPEN_SOURCE_LICENSES_URL'], 'https://projectk.app/open-source-licenses'),
    moderationContact: getRuntimeValue(['VOICE_DROP_MODERATION_CONTACT'], `mailto:${supportEmail}`),
    profileShareBaseUrl: getRuntimeValue(
      ['VOICE_DROP_PROFILE_SHARE_BASE_URL'],
      `${deepLinkWebBaseUrl}/${deepLinkProfilePath}/`,
    ),
    dropShareBaseUrl: getRuntimeValue(
      ['VOICE_DROP_DROP_SHARE_BASE_URL'],
      `${deepLinkWebBaseUrl}/${deepLinkDropPath}/`,
    ),
  }),

  linking: Object.freeze({
    scheme: deepLinkScheme,
    host: deepLinkHost,
    webBaseUrl: getRuntimeValue(['VOICE_DROP_WEB_BASE_URL'], deepLinkWebBaseUrl),
    profilePath: deepLinkProfilePath,
    dropPath: deepLinkDropPath,
  }),

  api: Object.freeze({
    baseUrl: apiBaseUrl,
    mediaBaseUrl: getRuntimeValue(['VOICE_DROP_MEDIA_BASE_URL', 'PROJECTK_MEDIA_BASE_URL'], ''),
    cdnBaseUrl: getRuntimeValue(['VOICE_DROP_CDN_BASE_URL', 'PROJECTK_CDN_BASE_URL'], ''),
    timeoutMs: getRuntimeNumber(['VOICE_DROP_API_TIMEOUT_MS', 'PROJECTK_API_TIMEOUT_MS'], 15000),
    requestRetryCount: getRuntimeNumber(['VOICE_DROP_API_RETRY_COUNT'], 1),
    requestRetryBackoffMs: getRuntimeNumber(['VOICE_DROP_API_RETRY_BACKOFF_MS'], 800),
    defaultDevPort: getRuntimeNumber(['VOICE_DROP_API_DEV_PORT', 'PROJECTK_API_DEV_PORT'], 4000),
  }),

  notifications: Object.freeze({
    oneSignalAppId: getRuntimeValue(['VOICE_DROP_ONESIGNAL_APP_ID', 'PROJECTK_ONESIGNAL_APP_ID'], ''),
  }),

  auth: Object.freeze({
    providers: Object.freeze({
      google: Object.freeze({
        enabled: getRuntimeBoolean(['VOICE_DROP_GOOGLE_SIGNIN_ENABLED'], true),
        webClientId: getRuntimeValue([
          'VOICE_DROP_GOOGLE_WEB_CLIENT_ID',
          'PROJECTK_GOOGLE_WEB_CLIENT_ID',
          'GOOGLE_WEB_CLIENT_ID',
        ]),
      }),
      apple: Object.freeze({
        enabled: getRuntimeBoolean(['VOICE_DROP_APPLE_SIGNIN_ENABLED'], true),
        clientAudience: getRuntimeValue(['VOICE_DROP_APPLE_CLIENT_AUDIENCE', 'APPLE_CLIENT_AUDIENCE'], ''),
      }),
    }),
    oauth: Object.freeze({
      redirectUri: getRuntimeValue(['VOICE_DROP_OAUTH_REDIRECT_URI'], ''),
      callbackUri: getRuntimeValue(['VOICE_DROP_OAUTH_CALLBACK_URI'], ''),
    }),
  }),

  map: Object.freeze({
    provider: getRuntimeValue(['VOICE_DROP_MAP_PROVIDER'], 'google'),
    googleMapsAndroidApiKey: getRuntimeValue(['GOOGLE_MAPS_ANDROID_API_KEY'], ''),
    googleMapsIosApiKey: getRuntimeValue(['GOOGLE_MAPS_IOS_API_KEY'], ''),
    defaultRegion: Object.freeze({
      latitude: getRuntimeNumber(['VOICE_DROP_DEFAULT_LAT'], 41.8781),
      longitude: getRuntimeNumber(['VOICE_DROP_DEFAULT_LNG'], -87.6298),
      latitudeDelta: getRuntimeNumber(['VOICE_DROP_DEFAULT_LAT_DELTA'], 0.03),
      longitudeDelta: getRuntimeNumber(['VOICE_DROP_DEFAULT_LNG_DELTA'], 0.03),
    }),
    nearbyRadiusMetersDefault: getRuntimeNumber(['VOICE_DROP_NEARBY_RADIUS_METERS'], 100),
    locationCacheMs: getRuntimeNumber(['VOICE_DROP_LOCATION_CACHE_MS'], 10000),
    locationPermissionCacheMs: getRuntimeNumber(['VOICE_DROP_LOCATION_PERMISSION_CACHE_MS'], 12000),
    locationTimeoutMs: getRuntimeNumber(['VOICE_DROP_LOCATION_TIMEOUT_MS'], 9000),
    locationPrecisionDefault: getRuntimeValue(['VOICE_DROP_LOCATION_PRECISION_DEFAULT'], 'precise'),
  }),

  homeMap: Object.freeze({
    // scrollable_map: interactive live map that scrolls away with the feed.
    // sticky_snapshot: captured non-interactive map image pinned above the feed.
    mode: homeMapMode,
    minHeight: getRuntimeNumber(['VOICE_DROP_HOME_MAP_MIN_HEIGHT'], 300),
    maxHeight: getRuntimeNumber(['VOICE_DROP_HOME_MAP_MAX_HEIGHT'], 340),
    heightRatio: getRuntimeNumber(['VOICE_DROP_HOME_MAP_HEIGHT_RATIO'], 0.3),
    captureSettleMs: getRuntimeNumber(['VOICE_DROP_HOME_MAP_CAPTURE_SETTLE_MS'], 450),
  }),

  media: Object.freeze({
    audio: Object.freeze({
      maxDurationMs: getRuntimeNumber(['VOICE_DROP_MAX_AUDIO_DURATION_MS'], 60000),
      maxUploadBytes: getRuntimeNumber(['VOICE_DROP_MAX_AUDIO_UPLOAD_BYTES'], 25 * 1024 * 1024),
      allowedExtensions: Object.freeze(['m4a', 'mp4', 'mp3', 'aac', 'wav', 'caf']),
      allowedMimeTypes: Object.freeze(['audio/mp4', 'audio/m4a', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-caf']),
      uploadFolder: getRuntimeValue(['VOICE_DROP_AUDIO_UPLOAD_FOLDER'], 'voice-drops'),
      previewPeakLimit: getRuntimeNumber(['VOICE_DROP_PREVIEW_PEAK_LIMIT'], 256),
      cacheEnabled: getRuntimeBoolean(['VOICE_DROP_AUDIO_CACHE_ENABLED'], true),
    }),
  }),

  behavior: Object.freeze({
    feedPaginationLimit: getRuntimeNumber(['VOICE_DROP_FEED_PAGE_LIMIT'], 12),
    feedWifiPaginationLimit: getRuntimeNumber(['VOICE_DROP_FEED_WIFI_PAGE_LIMIT'], 20),
    feedDataSaverLimit: getRuntimeNumber(['VOICE_DROP_FEED_DATASAVER_PAGE_LIMIT'], 6),
    settingsFreshTtlMs: getRuntimeNumber(['VOICE_DROP_SETTINGS_FRESH_TTL_MS'], 60000),
    settingsFailureCooldownMs: getRuntimeNumber(['VOICE_DROP_SETTINGS_FAILURE_COOLDOWN_MS'], 15000),
    settingsBootstrapRetryDelayMs: getRuntimeNumber(['VOICE_DROP_SETTINGS_BOOTSTRAP_RETRY_DELAY_MS'], 2000),
    networkStateCacheTtlMs: getRuntimeNumber(['VOICE_DROP_NETWORK_STATE_CACHE_TTL_MS'], 8000),
    feedDedupeTtlMs: getRuntimeNumber(['VOICE_DROP_FEED_DEDUPE_TTL_MS'], 180000),
    feedDedupeMaxEntries: getRuntimeNumber(['VOICE_DROP_FEED_DEDUPE_MAX_ENTRIES'], 250),
    hotspotCacheTtlMs: getRuntimeNumber(['VOICE_DROP_HOTSPOT_CACHE_TTL_MS'], 45000),
    hotspotCacheMaxEntries: getRuntimeNumber(['VOICE_DROP_HOTSPOT_CACHE_MAX_ENTRIES'], 40),
    boundsDebounceMs: getRuntimeNumber(['VOICE_DROP_BOUNDS_DEBOUNCE_MS'], 1200),
    searchDebounceMs: getRuntimeNumber(['VOICE_DROP_SEARCH_DEBOUNCE_MS'], 350),
    playbackProgressPollIntervalMs: getRuntimeNumber(['VOICE_DROP_PLAYBACK_PROGRESS_POLL_MS'], 850),
    // Lightweight recorder mode: slower UI ticks cut JS churn while the mic is active.
    recordingUiUpdateIntervalMs: getRuntimeNumber(['VOICE_DROP_RECORDING_UI_UPDATE_MS'], 220),
    recordingDurationUpdateStepMs: getRuntimeNumber(['VOICE_DROP_RECORDING_DURATION_STEP_MS'], 220),
    // Keep full frequency bins disabled by default. Re-enable this env only if a future UX
    // truly needs frequency-shape data badly enough to justify the extra device heat.
    recordingEmitFrequencyBins: getRuntimeBoolean(['VOICE_DROP_RECORDING_EMIT_FREQUENCY_BINS'], false),
    previewSubscriptionSeconds: getRuntimeNumber(['VOICE_DROP_PREVIEW_SUBSCRIPTION_SECONDS'], 0.12),
    listenDedupeWindowMs: getRuntimeNumber(['VOICE_DROP_LISTEN_DEDUPE_WINDOW_MS'], 30000),
    streamProbeTimeoutMs: getRuntimeNumber(['VOICE_DROP_STREAM_PROBE_TIMEOUT_MS'], 8000),
    streamProbeDedupeWindowMs: getRuntimeNumber(['VOICE_DROP_STREAM_PROBE_DEDUPE_WINDOW_MS'], 15000),
    enableFeedAudioLoop: getRuntimeBoolean(['VOICE_DROP_ENABLE_FEED_AUDIO_LOOP'], false),
    enablePreplayStreamProbe: getRuntimeBoolean(['VOICE_DROP_ENABLE_PREPLAY_STREAM_PROBE'], false),
    enableVerboseFeedLogs: getRuntimeBoolean(['VOICE_DROP_ENABLE_VERBOSE_FEED_LOGS'], false),
    enableVerboseDiscoveryLogs: getRuntimeBoolean(['VOICE_DROP_ENABLE_VERBOSE_DISCOVERY_LOGS'], false),
    enableProductionLogs: getRuntimeBoolean(['VOICE_DROP_ENABLE_PRODUCTION_LOGS'], false),
  }),

  features: Object.freeze({
    enableGoogleSignIn: getRuntimeBoolean(['VOICE_DROP_FEATURE_GOOGLE_SIGNIN'], true),
    enableAppleSignIn: getRuntimeBoolean(['VOICE_DROP_FEATURE_APPLE_SIGNIN'], true),
    enableLocalUploadFallback: getRuntimeBoolean(['VOICE_DROP_FEATURE_LOCAL_UPLOAD_FALLBACK'], false),
  }),
});

export const APP_THEME_DEFAULT_MODE = getRuntimeValue(['VOICE_DROP_DEFAULT_THEME_MODE'], 'system').toLowerCase() === 'light'
  ? 'light'
  : getRuntimeValue(['VOICE_DROP_DEFAULT_THEME_MODE'], 'system').toLowerCase() === 'dark'
    ? 'dark'
    : 'system';
