import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from 'react-native-geolocation-service';

import { appLogger } from '../../../utils/logger';
import {
  LOCATION_ACCURACY_PROFILES,
  LOCATION_PERMISSION_CACHE_TTL_MS,
  LOCATION_PURPOSE,
  LOCATION_PURPOSE_CONFIG,
} from './config';

let cachedLocation = null;
let cachedPermission = {
  granted: null,
  checkedAtMs: 0,
};

const inFlightByProfile = new Map();

const toLocationError = (reason, message, extras = {}) => {
  const error = new Error(message);
  error.reason = reason;
  Object.assign(error, extras);
  return error;
};

const toReasonFromNativeError = (error) => {
  const code = Number(error?.code || 0);
  if (code === 1) {
    return 'location-permission-denied';
  }
  if (code === 2) {
    return 'location-unavailable';
  }
  if (code === 3) {
    return 'location-timeout';
  }
  return 'location-error';
};

const toMessageFromReason = (reason) => {
  if (reason === 'location-permission-denied') {
    return 'Location permission denied';
  }
  if (reason === 'location-timeout') {
    return 'Location request timed out';
  }
  if (reason === 'location-unavailable') {
    return 'Location unavailable';
  }
  return 'Unable to retrieve location';
};

const normalizeLocation = (value, timestampMs = Date.now()) => {
  const latitude = Number(value?.latitude);
  const longitude = Number(value?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return {
    latitude,
    longitude,
    timestampMs,
  };
};

const isCachedLocationFresh = (maxAgeMs) => {
  if (!cachedLocation) {
    return false;
  }

  const ageMs = Date.now() - Number(cachedLocation.timestampMs || 0);
  return Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= maxAgeMs;
};

const getCachedLocation = (maxAgeMs) => {
  if (!Number.isFinite(maxAgeMs) || maxAgeMs <= 0) {
    return null;
  }

  return isCachedLocationFresh(maxAgeMs) ? { ...cachedLocation } : null;
};

const setCachedLocation = (location) => {
  const normalized = normalizeLocation(location, Number(location?.timestampMs || Date.now()));
  if (!normalized) {
    return null;
  }

  cachedLocation = normalized;
  return { ...cachedLocation };
};

const requestPermissionNative = async () => {
  if (Platform.OS === 'ios') {
    const status = await Geolocation.requestAuthorization('whenInUse');
    return status === 'granted';
  }

  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
  );
  return granted === PermissionsAndroid.RESULTS.GRANTED;
};

const ensureLocationPermission = async () => {
  const nowMs = Date.now();
  const hasCachedPermission =
    typeof cachedPermission.granted === 'boolean' &&
    Number.isFinite(cachedPermission.checkedAtMs) &&
    (nowMs - cachedPermission.checkedAtMs) <= LOCATION_PERMISSION_CACHE_TTL_MS;

  if (hasCachedPermission) {
    return cachedPermission.granted;
  }

  const granted = await requestPermissionNative();
  cachedPermission = {
    granted,
    checkedAtMs: nowMs,
  };
  return granted;
};

const getCurrentPositionOnce = async (profileName) => {
  const options = LOCATION_ACCURACY_PROFILES[profileName] || LOCATION_ACCURACY_PROFILES.balanced;

  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      (position) => {
        const normalized = normalizeLocation(position?.coords, Date.now());
        if (!normalized) {
          reject(
            toLocationError('location-invalid', 'Invalid location payload received')
          );
          return;
        }
        resolve(normalized);
      },
      (nativeError) => {
        const reason = toReasonFromNativeError(nativeError);
        reject(
          toLocationError(reason, toMessageFromReason(reason), {
            code: nativeError?.code,
          })
        );
      },
      options
    );
  });
};

const shouldRetryWithStrongerAccuracy = (error) => {
  return (
    error?.reason === 'location-timeout' ||
    error?.reason === 'location-unavailable' ||
    error?.reason === 'location-error'
  );
};

const withInFlightDedup = (profileName, executor) => {
  const existing = inFlightByProfile.get(profileName);
  if (existing) {
    return existing;
  }

  const next = executor().finally(() => {
    if (inFlightByProfile.get(profileName) === next) {
      inFlightByProfile.delete(profileName);
    }
  });

  inFlightByProfile.set(profileName, next);
  return next;
};

const normalizePrecision = (precision) => {
  return `${precision || ''}`.trim().toLowerCase() === 'approximate' ? 'approximate' : 'precise';
};

const resolvePurposeConfig = (purpose, precision) => {
  const baseConfig = LOCATION_PURPOSE_CONFIG[purpose];
  if (!baseConfig) {
    return null;
  }

  if (normalizePrecision(precision) === 'approximate') {
    return {
      ...baseConfig,
      accuracyProfile: 'balanced',
      retryWithProfile: null,
    };
  }

  return baseConfig;
};

const fetchFreshLocation = async (purposeConfig) => {
  const profileName = purposeConfig?.accuracyProfile || 'balanced';
  const retryProfileName = purposeConfig?.retryWithProfile || null;

  return withInFlightDedup(profileName, async () => {
    const hasPermission = await ensureLocationPermission();
    if (!hasPermission) {
      throw toLocationError('location-permission-denied', 'Location permission denied');
    }

    try {
      const freshLocation = await getCurrentPositionOnce(profileName);
      return setCachedLocation(freshLocation);
    } catch (error) {
      const canRetry = retryProfileName && retryProfileName !== profileName && shouldRetryWithStrongerAccuracy(error);
      if (!canRetry) {
        throw error;
      }

      appLogger.warn('location_retry_stronger_accuracy', {
        reason: error?.reason,
        profile: profileName,
        retryProfile: retryProfileName,
      });

      const strongerLocation = await getCurrentPositionOnce(retryProfileName);
      return setCachedLocation(strongerLocation);
    }
  });
};

export const getSmartLocation = async ({ purpose, precision = 'precise' }) => {
  const purposeConfig = resolvePurposeConfig(purpose, precision);
  if (!purposeConfig) {
    throw toLocationError('location-purpose-invalid', 'Invalid location purpose');
  }

  const canUseCache = !purposeConfig.alwaysFresh;
  if (canUseCache) {
    const cached = getCachedLocation(purposeConfig.cacheMaxAgeMs);
    if (cached) {
      return {
        ...cached,
        source: 'cache',
        purpose,
      };
    }
  }

  const freshLocation = await fetchFreshLocation(purposeConfig);
  if (!freshLocation) {
    throw toLocationError('location-unavailable', 'Unable to retrieve location');
  }

  return {
    ...freshLocation,
    source: 'fresh',
    purpose,
  };
};

export const setLocationCache = (location) => {
  return setCachedLocation(location);
};

export const getLocationCache = () => {
  return cachedLocation ? { ...cachedLocation } : null;
};

export const clearLocationCache = () => {
  cachedLocation = null;
};

export const SMART_LOCATION_PURPOSE = LOCATION_PURPOSE;
