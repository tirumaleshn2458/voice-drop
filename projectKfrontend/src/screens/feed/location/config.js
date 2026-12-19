import { APP_CONFIG } from '../../../config';

export const LOCATION_PURPOSE = Object.freeze({
  FEED_START: 'feedStart',
  REFRESH: 'refresh',
  UPLOAD: 'upload',
  RECENTER: 'recenter',
});

export const LOCATION_CACHE_MAX_AGE_MS = Math.max(
  1000,
  Number(APP_CONFIG?.map?.locationCacheMs || 10 * 1000)
);
export const LOCATION_TIMEOUT_MS = Math.max(
  3000,
  Number(APP_CONFIG?.map?.locationTimeoutMs || 9000)
);
export const LOCATION_PERMISSION_CACHE_TTL_MS = Math.max(
  1000,
  Number(APP_CONFIG?.map?.locationPermissionCacheMs || 12 * 1000)
);

export const REFRESH_ALWAYS_FRESH = true;
export const UPLOAD_ALWAYS_FRESH = true;
export const RECENTER_ALWAYS_FRESH = true;

export const LOCATION_ACCURACY_PROFILES = Object.freeze({
  balanced: Object.freeze({
    enableHighAccuracy: false,
    timeout: LOCATION_TIMEOUT_MS,
    maximumAge: 0,
    forceRequestLocation: true,
    showLocationDialog: false,
  }),
  precise: Object.freeze({
    enableHighAccuracy: true,
    timeout: LOCATION_TIMEOUT_MS + 3000,
    maximumAge: 0,
    forceRequestLocation: true,
    showLocationDialog: false,
  }),
});

export const LOCATION_PURPOSE_CONFIG = Object.freeze({
  [LOCATION_PURPOSE.FEED_START]: Object.freeze({
    alwaysFresh: false,
    cacheMaxAgeMs: LOCATION_CACHE_MAX_AGE_MS,
    accuracyProfile: 'balanced',
    retryWithProfile: 'precise',
  }),
  [LOCATION_PURPOSE.REFRESH]: Object.freeze({
    alwaysFresh: REFRESH_ALWAYS_FRESH,
    cacheMaxAgeMs: 0,
    accuracyProfile: 'balanced',
    retryWithProfile: 'precise',
  }),
  [LOCATION_PURPOSE.UPLOAD]: Object.freeze({
    alwaysFresh: UPLOAD_ALWAYS_FRESH,
    cacheMaxAgeMs: 0,
    accuracyProfile: 'precise',
    retryWithProfile: null,
  }),
  [LOCATION_PURPOSE.RECENTER]: Object.freeze({
    alwaysFresh: RECENTER_ALWAYS_FRESH,
    cacheMaxAgeMs: 0,
    accuracyProfile: 'precise',
    retryWithProfile: null,
  }),
});
