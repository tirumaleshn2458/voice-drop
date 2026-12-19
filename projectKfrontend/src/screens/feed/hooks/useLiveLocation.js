import { useCallback, useEffect, useMemo, useState } from 'react';
import { appLogger } from '../../../utils/logger';
import { getSmartLocation, SMART_LOCATION_PURPOSE } from '../location/smartLocationService';

export const DEFAULT_MAP_DELTA = {
  latitudeDelta: 0.02,
  longitudeDelta: 0.02,
};

const toLocationErrorMessage = (error, fallback = 'Unable to get location') => {
  if (error?.reason === 'location-disabled') {
    return 'Location access is disabled in Settings';
  }
  if (error?.reason === 'location-permission-denied') {
    return 'Location permission denied';
  }
  if (error?.reason === 'location-timeout') {
    return 'Location request timed out';
  }
  if (error?.reason === 'location-unavailable') {
    return 'Location unavailable';
  }
  return error?.message || fallback;
};

export const useLiveLocation = ({ enabled = true, precision = 'precise' } = {}) => {
  const [location, setLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (enabled) {
      setError('');
      return;
    }

    setLocation(null);
    setLoading(false);
    setError('Location access is disabled in Settings');
  }, [enabled]);

  const applyLocation = useCallback((resolved) => {
    if (!resolved) {
      return null;
    }

    const latitude = Number(resolved.latitude);
    const longitude = Number(resolved.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return null;
    }

    const nextLocation = {
      latitude,
      longitude,
      timestampMs: Number(resolved.timestampMs || Date.now()),
      ...DEFAULT_MAP_DELTA,
    };

    setLocation((previous) => {
      if (
        previous &&
        previous.latitude === nextLocation.latitude &&
        previous.longitude === nextLocation.longitude
      ) {
        return {
          ...previous,
          timestampMs: nextLocation.timestampMs,
        };
      }

      return nextLocation;
    });

    return nextLocation;
  }, []);

  const resolveLocationForPurpose = useCallback(
    async (purpose, options = {}) => {
      const shouldSetLoading = Boolean(options?.setLoading);
      const shouldExposeError = options?.exposeError !== false;

      if (shouldSetLoading) {
        setLoading(true);
      }

      try {
        if (!enabled) {
          const disabledError = new Error('Location access is disabled in Settings');
          disabledError.reason = 'location-disabled';
          throw disabledError;
        }

        const resolved = await getSmartLocation({ purpose, precision });
        const mapped = applyLocation(resolved);
        if (!mapped) {
          throw new Error('Invalid location response');
        }
        if (shouldExposeError) {
          setError('');
        }
        return mapped;
      } catch (locationError) {
        const message = toLocationErrorMessage(locationError);
        if (shouldExposeError) {
          setError(message);
        }
        appLogger.warn('location_resolve_failed', {
          purpose,
          reason: locationError?.reason,
          message: locationError?.message,
        });
        throw locationError;
      } finally {
        if (shouldSetLoading) {
          setLoading(false);
        }
      }
    },
    [applyLocation, enabled, precision]
  );

  const resolveFeedStartLocation = useCallback(
    () =>
      resolveLocationForPurpose(SMART_LOCATION_PURPOSE.FEED_START, {
        setLoading: true,
      }),
    [resolveLocationForPurpose]
  );

  const resolveRefreshLocation = useCallback(
    () =>
      resolveLocationForPurpose(SMART_LOCATION_PURPOSE.REFRESH, {
        setLoading: false,
        exposeError: true,
      }),
    [resolveLocationForPurpose]
  );

  const resolveRecenterLocation = useCallback(
    () =>
      resolveLocationForPurpose(SMART_LOCATION_PURPOSE.RECENTER, {
        setLoading: false,
        exposeError: true,
      }),
    [resolveLocationForPurpose]
  );

  const resolveUploadLocation = useCallback(
    () =>
      resolveLocationForPurpose(SMART_LOCATION_PURPOSE.UPLOAD, {
        setLoading: false,
        exposeError: false,
      }),
    [resolveLocationForPurpose]
  );

  return useMemo(
    () => ({
      location,
      loading,
      error,
      resolveFeedStartLocation,
      resolveRefreshLocation,
      resolveRecenterLocation,
      resolveUploadLocation,
    }),
    [
      error,
      loading,
      location,
      resolveFeedStartLocation,
      resolveRefreshLocation,
      resolveRecenterLocation,
      resolveUploadLocation,
    ]
  );
};
