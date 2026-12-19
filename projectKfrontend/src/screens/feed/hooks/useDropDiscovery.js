import { useCallback, useMemo, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import {
  retrieveDropHotspots,
  retrieveNearbyDrops,
} from '../services/audioDropDiscoveryApi';
import {
  formatDistanceLabel,
  getDistanceMeters,
  getLocationFromDrop,
} from '../utils/geo';
import { resolveAuthoritativeNearbyTotal } from '../utils/nearbyTotal';
import { APP_CONFIG } from '../../../config';
import { appLogger } from '../../../utils/logger';

export const NEARBY_DISCOVERY_RADIUS_METERS = Math.max(
  100,
  Number(APP_CONFIG?.map?.nearbyRadiusMetersDefault || 100)
);
const DEFAULT_NEARBY_LIMIT = Math.max(1, Number(APP_CONFIG?.behavior?.feedPaginationLimit || 12));
const WIFI_NEARBY_LIMIT = Math.max(DEFAULT_NEARBY_LIMIT, Number(APP_CONFIG?.behavior?.feedWifiPaginationLimit || 20));
const DATASAVER_NEARBY_LIMIT = Math.max(1, Number(APP_CONFIG?.behavior?.feedDataSaverLimit || 6));
const NETWORK_STATE_CACHE_TTL_MS = Math.max(1000, Number(APP_CONFIG?.behavior?.networkStateCacheTtlMs || 8000));
const HOTSPOT_CACHE_TTL_MS = Math.max(1000, Number(APP_CONFIG?.behavior?.hotspotCacheTtlMs || 45000));
const HOTSPOT_CACHE_MAX_ENTRIES = Math.max(10, Number(APP_CONFIG?.behavior?.hotspotCacheMaxEntries || 40));
const HOTSPOT_REQUEST_BOUNDS_DECIMALS = 3;
const HOTSPOT_CACHE_BOUNDS_DECIMALS = 3;
const DISCOVERY_VERBOSE_LOGS_ENABLED = Boolean(APP_CONFIG?.behavior?.enableVerboseDiscoveryLogs);
const RADIUS_APPLY_COOLDOWN_MS = Math.max(
  600,
  Number(APP_CONFIG?.behavior?.radiusApplyCooldownMs || 1800),
);
const UPLOAD_INCREMENTAL_LIMIT = Math.max(
  1,
  Number(APP_CONFIG?.behavior?.uploadIncrementalLimit || 4),
);

const buildFeedSessionId = () => {
  return `feed-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
};

const normalizeDropId = (drop, index = 0) => {
  return `${drop?._id || drop?.id || drop?.drop_id || `drop-${index}`}`;
};

const mergeUniqueDrops = (existingDrops, incomingDrops) => {
  const existing = Array.isArray(existingDrops) ? existingDrops : [];
  const incoming = Array.isArray(incomingDrops) ? incomingDrops : [];
  if (incoming.length === 0) {
    return existing;
  }

  const seenIds = new Set(existing.map((drop, index) => normalizeDropId(drop, index)));
  const appended = [];
  incoming.forEach((drop, index) => {
    const dropId = normalizeDropId(drop, index);
    if (seenIds.has(dropId)) {
      return;
    }
    seenIds.add(dropId);
    appended.push(drop);
  });

  if (appended.length === 0) {
    return existing;
  }

  return [...existing, ...appended];
};

const mergePrependUniqueDrops = (existingDrops, incomingDrops) => {
  const existing = Array.isArray(existingDrops) ? existingDrops : [];
  const incoming = Array.isArray(incomingDrops) ? incomingDrops : [];
  if (incoming.length === 0) {
    return existing;
  }

  const existingIdSet = new Set(existing.map((drop, index) => normalizeDropId(drop, index)));
  const uniqueIncoming = [];
  incoming.forEach((drop, index) => {
    const dropId = normalizeDropId(drop, index);
    if (existingIdSet.has(dropId)) {
      return;
    }
    existingIdSet.add(dropId);
    uniqueIncoming.push(drop);
  });

  if (uniqueIncoming.length === 0) {
    return existing;
  }

  return [...uniqueIncoming, ...existing];
};

const parseIsoDateMs = (value) => {
  if (!value) {
    return 0;
  }
  const nextDate = new Date(value);
  const timestamp = nextDate.getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const buildIncrementalContext = (drops, extraExcludeIds = [], excludeCap = 30) => {
  const normalizedDrops = Array.isArray(drops) ? drops : [];
  let latestLoadedDropTime = null;
  let latestLoadedDropTimestampMs = 0;

  for (const drop of normalizedDrops) {
    const createdAt = `${drop?.created_at || ''}`.trim();
    if (!createdAt) {
      continue;
    }
    const createdAtMs = parseIsoDateMs(createdAt);
    if (createdAtMs > latestLoadedDropTimestampMs) {
      latestLoadedDropTimestampMs = createdAtMs;
      latestLoadedDropTime = createdAt;
    }
  }

  const excludeSet = new Set(
    normalizedDrops
      .map((drop) => `${drop?._id || ''}`.trim())
      .filter(Boolean),
  );
  (Array.isArray(extraExcludeIds) ? extraExcludeIds : []).forEach((dropId) => {
    const nextId = `${dropId || ''}`.trim();
    if (nextId) {
      excludeSet.add(nextId);
    }
  });

  return {
    latestLoadedDropTime,
    excludeIds: Array.from(excludeSet).slice(0, excludeCap),
  };
};

const normalizeErrorMessage = (error, fallback) => {
  return error?.response?.data?.message || error?.message || fallback;
};

const buildBoundsKey = (bounds, decimals) => {
  if (!bounds?.northEast || !bounds?.southWest) {
    return '';
  }

  return [
    bounds.northEast.lat.toFixed(decimals),
    bounds.northEast.lng.toFixed(decimals),
    bounds.southWest.lat.toFixed(decimals),
    bounds.southWest.lng.toFixed(decimals),
  ].join(':');
};

const getCachedHotspots = (cacheStore, cacheKey) => {
  if (!cacheStore || !cacheKey) {
    return null;
  }

  const cachedEntry = cacheStore.get(cacheKey);
  if (!cachedEntry) {
    return null;
  }

  if ((Date.now() - cachedEntry.timestamp) > HOTSPOT_CACHE_TTL_MS) {
    cacheStore.delete(cacheKey);
    return null;
  }

  cacheStore.delete(cacheKey);
  cacheStore.set(cacheKey, cachedEntry);
  return cachedEntry.hotspots;
};

const setCachedHotspots = (cacheStore, cacheKey, hotspots) => {
  if (!cacheStore || !cacheKey || !Array.isArray(hotspots)) {
    return;
  }

  if (cacheStore.has(cacheKey)) {
    cacheStore.delete(cacheKey);
  }

  cacheStore.set(cacheKey, {
    timestamp: Date.now(),
    hotspots,
  });

  while (cacheStore.size > HOTSPOT_CACHE_MAX_ENTRIES) {
    const firstKey = cacheStore.keys().next().value;
    if (!firstKey) {
      break;
    }
    cacheStore.delete(firstKey);
  }
};

export const useDropDiscovery = ({
  location,
  radiusMeters = NEARBY_DISCOVERY_RADIUS_METERS,
  distanceUnit = 'mi',
  dataSaver = false,
  preloadOnWifi = true,
}) => {
  const [hotspots, setHotspots] = useState([]);
  const [hotspotsLoading, setHotspotsLoading] = useState(false);
  const [hotspotsError, setHotspotsError] = useState('');

  const [drops, setDrops] = useState([]);
  const [nearbyTotalCount, setNearbyTotalCount] = useState(0);
  const [nextCursor, setNextCursor] = useState(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyRefreshing, setNearbyRefreshing] = useState(false);
  const [nearbyLoadingMore, setNearbyLoadingMore] = useState(false);
  const [nearbyRadiusApplying, setNearbyRadiusApplying] = useState(false);
  const [nearbyUploadProcessing, setNearbyUploadProcessing] = useState(false);
  const [nearbyError, setNearbyError] = useState('');

  const hotspotRequestIdRef = useRef(0);
  const hotspotCacheRef = useRef(new Map());
  const nearbyRequestIdRef = useRef(0);
  const lastRadiusApplyAtMsRef = useRef(0);
  const feedSessionIdRef = useRef(buildFeedSessionId());
  const lastHotspotBoundsKeyRef = useRef(null);
  const networkStateCacheRef = useRef({
    value: null,
    fetchedAtMs: 0,
    pendingPromise: null,
  });

  const resolveNetworkState = useCallback(async () => {
    const nowMs = Date.now();
    const cache = networkStateCacheRef.current;
    const ageMs = nowMs - Number(cache?.fetchedAtMs || 0);
    if (cache?.value && ageMs >= 0 && ageMs <= NETWORK_STATE_CACHE_TTL_MS) {
      return cache.value;
    }

    if (cache?.pendingPromise) {
      return cache.pendingPromise;
    }

    const pendingPromise = NetInfo.fetch()
      .then((netState) => {
        networkStateCacheRef.current = {
          value: netState || null,
          fetchedAtMs: Date.now(),
          pendingPromise: null,
        };
        return netState;
      })
      .catch((error) => {
        networkStateCacheRef.current = {
          value: cache?.value || null,
          fetchedAtMs: cache?.fetchedAtMs || 0,
          pendingPromise: null,
        };
        throw error;
      });

    networkStateCacheRef.current = {
      value: cache?.value || null,
      fetchedAtMs: cache?.fetchedAtMs || 0,
      pendingPromise,
    };
    return pendingPromise;
  }, []);

  const fetchDropHotspots = useCallback(async (bounds, options = {}) => {
    if (!bounds?.northEast || !bounds?.southWest) {
      return;
    }
    const force = Boolean(options?.force);

    const requestBoundsKey = buildBoundsKey(bounds, HOTSPOT_REQUEST_BOUNDS_DECIMALS);
    const cacheBoundsKey = buildBoundsKey(bounds, HOTSPOT_CACHE_BOUNDS_DECIMALS);

    if (!force && requestBoundsKey === lastHotspotBoundsKeyRef.current) {
      return;
    }
    lastHotspotBoundsKeyRef.current = requestBoundsKey;

    const requestId = hotspotRequestIdRef.current + 1;
    hotspotRequestIdRef.current = requestId;

    if (!force) {
      const cachedHotspots = getCachedHotspots(hotspotCacheRef.current, cacheBoundsKey);
      if (cachedHotspots) {
        setHotspots(cachedHotspots);
        setHotspotsError('');
        setHotspotsLoading(false);
        if (DISCOVERY_VERBOSE_LOGS_ENABLED) {
          appLogger.info('hotspots_cache_hit', {
            count: cachedHotspots.length,
          });
        }
        return;
      }
    }

    setHotspotsLoading(true);
    setHotspotsError('');

    try {
      const response = await retrieveDropHotspots(bounds);
      if (requestId !== hotspotRequestIdRef.current) {
        return;
      }

      const resolvedHotspots = Array.isArray(response?.hotspots) ? response.hotspots : [];
      setCachedHotspots(hotspotCacheRef.current, cacheBoundsKey, resolvedHotspots);
      setHotspots(resolvedHotspots);
      if (DISCOVERY_VERBOSE_LOGS_ENABLED) {
        appLogger.info('hotspots_fetch_success', {
          count: resolvedHotspots.length,
        });
      }
    } catch (error) {
      if (requestId !== hotspotRequestIdRef.current) {
        return;
      }

      const message = normalizeErrorMessage(error, 'Unable to load hotspots');
      setHotspotsError(message);
      setHotspots([]);
      appLogger.error('hotspots_fetch_failed', { message });
    } finally {
      if (requestId === hotspotRequestIdRef.current) {
        setHotspotsLoading(false);
      }
    }
  }, []);

  const fetchNearby = useCallback(
    async ({ mode, cursor, locationOverride, modePayload = null }) => {
      const activeLocation = locationOverride || location;
      if (!activeLocation) {
        return;
      }

      if (mode === 'loadMore' && (nearbyLoadingMore || nearbyLoading || nearbyRefreshing || nearbyRadiusApplying || nearbyUploadProcessing)) {
        return;
      }
      if (
        (mode === 'fullRefresh' || mode === 'hardRefresh' || mode === 'incrementalRefresh' || mode === 'boundsDelta') &&
        nearbyRefreshing
      ) {
        return;
      }
      if (mode === 'radiusApply' && (nearbyRadiusApplying || nearbyRefreshing || nearbyUploadProcessing)) {
        return;
      }
      if (mode === 'uploadIncremental' && (nearbyUploadProcessing || nearbyRefreshing || nearbyLoadingMore)) {
        return;
      }
      if (mode === 'initial' && (nearbyLoading || nearbyRefreshing)) {
        return;
      }

      const requestId = nearbyRequestIdRef.current + 1;
      nearbyRequestIdRef.current = requestId;

      if (mode === 'initial' || mode === 'fullRefresh' || mode === 'hardRefresh') {
        feedSessionIdRef.current = buildFeedSessionId();
      }

      if (
        mode === 'incrementalRefresh' ||
        mode === 'boundsDelta' ||
        mode === 'fullRefresh' ||
        mode === 'hardRefresh'
      ) {
        setNearbyRefreshing(true);
      } else if (mode === 'uploadIncremental') {
        setNearbyUploadProcessing(true);
      } else if (mode === 'radiusApply') {
        setNearbyRadiusApplying(true);
      } else if (mode === 'loadMore') {
        setNearbyLoadingMore(true);
      } else {
        setNearbyLoading(true);
      }

      if (mode !== 'loadMore') {
        setNearbyError('');
      }

      try {
        const netState = await resolveNetworkState();
        const isWifi = netState?.type === 'wifi' && netState?.isConnected;
        const resolvedLimit = dataSaver
          ? DATASAVER_NEARBY_LIMIT
          : preloadOnWifi && isWifi
            ? WIFI_NEARBY_LIMIT
            : DEFAULT_NEARBY_LIMIT;

        const response = await retrieveNearbyDrops({
          latitude: activeLocation.latitude,
          longitude: activeLocation.longitude,
          radius: radiusMeters,
          cursor: cursor || null,
          limit: resolvedLimit,
          ...(modePayload && typeof modePayload === 'object' ? modePayload : {}),
        });

        if (requestId !== nearbyRequestIdRef.current) {
          return;
        }

        const responseDrops = Array.isArray(response?.drops) ? response.drops : [];
        const authoritativeTotal = resolveAuthoritativeNearbyTotal(
          mode,
          response?.total_count,
        );
        if (authoritativeTotal !== null) {
          setNearbyTotalCount(authoritativeTotal);
        }
        setDrops((prev) => {
          if (mode === 'loadMore') {
            return mergeUniqueDrops(prev, responseDrops);
          }
          if (mode === 'incrementalRefresh' || mode === 'uploadIncremental') {
            return mergePrependUniqueDrops(prev, responseDrops);
          }
          if (mode === 'boundsDelta') {
            return mergeUniqueDrops(prev, responseDrops);
          }
          return responseDrops;
        });
        setNextCursor((previousCursor) => {
          if (
            mode === 'incrementalRefresh' ||
            mode === 'boundsDelta' ||
            mode === 'uploadIncremental'
          ) {
            return previousCursor;
          }
          return response?.next_cursor || null;
        });

        if (DISCOVERY_VERBOSE_LOGS_ENABLED) {
          appLogger.info('nearby_fetch_success', {
            mode,
            count: responseDrops.length,
            hasNextCursor: Boolean(response?.next_cursor),
          });
        }
      } catch (error) {
        if (requestId !== nearbyRequestIdRef.current) {
          return;
        }

        const message = normalizeErrorMessage(error, 'Unable to load nearby drops');
        setNearbyError(message);
        if (
          mode !== 'loadMore' &&
          mode !== 'radiusApply' &&
          mode !== 'incrementalRefresh' &&
          mode !== 'boundsDelta' &&
          mode !== 'uploadIncremental'
        ) {
          setDrops([]);
          setNearbyTotalCount(0);
          setNextCursor(null);
        }
        appLogger.error('nearby_fetch_failed', { mode, message });
      } finally {
        if (requestId === nearbyRequestIdRef.current) {
          setNearbyLoading(false);
          setNearbyRefreshing(false);
          setNearbyLoadingMore(false);
          setNearbyRadiusApplying(false);
          setNearbyUploadProcessing(false);
        }
      }
    },
    [
      dataSaver,
      location,
      nearbyLoading,
      nearbyLoadingMore,
      nearbyRadiusApplying,
      nearbyRefreshing,
      nearbyUploadProcessing,
      preloadOnWifi,
      radiusMeters,
      resolveNetworkState,
    ]
  );

  const fetchInitialNearbyDrops = useCallback((locationOverride) => {
    return fetchNearby({
      mode: 'initial',
      cursor: null,
      locationOverride,
      modePayload: {
        mode: 'full_refresh',
      },
    });
  }, [fetchNearby]);

  const refreshNearbyDrops = useCallback((locationOverride, options = {}) => {
    const hardRefresh = Boolean(options?.hardRefresh);
    return fetchNearby({
      mode: hardRefresh ? 'hardRefresh' : 'fullRefresh',
      cursor: null,
      locationOverride,
      modePayload: {
        mode: hardRefresh ? 'hard_refresh' : 'full_refresh',
      },
    });
  }, [fetchNearby]);

  const refreshNearbyIncremental = useCallback((locationOverride) => {
    const { latestLoadedDropTime, excludeIds } = buildIncrementalContext(drops);

    return fetchNearby({
      mode: 'incrementalRefresh',
      cursor: null,
      locationOverride,
      modePayload: {
        mode: 'incremental_refresh',
        latest_loaded_drop_time: latestLoadedDropTime,
        feed_session_id: feedSessionIdRef.current,
        exclude_ids: excludeIds,
      },
    });
  }, [drops, fetchNearby]);

  const refreshNearbyBoundsDelta = useCallback(({
    locationOverride,
    previousBounds,
    newBounds,
  }) => {
    if (!previousBounds?.northEast || !previousBounds?.southWest) {
      return;
    }
    if (!newBounds?.northEast || !newBounds?.southWest) {
      return;
    }

    const { latestLoadedDropTime, excludeIds } = buildIncrementalContext(drops);

    return fetchNearby({
      mode: 'boundsDelta',
      cursor: null,
      locationOverride,
      modePayload: {
        mode: 'bounds_delta',
        latest_loaded_drop_time: latestLoadedDropTime,
        feed_session_id: feedSessionIdRef.current,
        exclude_ids: excludeIds,
        previous_bounds: previousBounds,
        new_bounds: newBounds,
      },
    });
  }, [drops, fetchNearby]);

  const refreshNearbyUploadIncremental = useCallback(({
    locationOverride,
    excludeDropIds = [],
    latestDropTime = null,
  } = {}) => {
    const context = buildIncrementalContext(drops, excludeDropIds, 40);
    const latestLoadedDropTime = latestDropTime || context.latestLoadedDropTime;

    return fetchNearby({
      mode: 'uploadIncremental',
      cursor: null,
      locationOverride,
      modePayload: {
        mode: 'upload_incremental',
        limit: UPLOAD_INCREMENTAL_LIMIT,
        latest_loaded_drop_time: latestLoadedDropTime,
        feed_session_id: feedSessionIdRef.current,
        exclude_ids: context.excludeIds,
      },
    });
  }, [drops, fetchNearby]);

  const applyNearbyRadius = useCallback((locationOverride) => {
    if (nearbyRefreshing || nearbyLoadingMore || nearbyUploadProcessing || nearbyRadiusApplying) {
      return;
    }

    const nowMs = Date.now();
    const elapsedMs = nowMs - Number(lastRadiusApplyAtMsRef.current || 0);
    if (elapsedMs >= 0 && elapsedMs < RADIUS_APPLY_COOLDOWN_MS) {
      return;
    }
    lastRadiusApplyAtMsRef.current = nowMs;
    return fetchNearby({
      mode: 'radiusApply',
      cursor: null,
      locationOverride,
      modePayload: {
        mode: 'full_refresh',
      },
    });
  }, [fetchNearby, nearbyLoadingMore, nearbyRadiusApplying, nearbyRefreshing, nearbyUploadProcessing]);

  const loadMoreNearbyDrops = useCallback(() => {
    if (
      !nextCursor ||
      nearbyLoadingMore ||
      nearbyLoading ||
      nearbyRefreshing ||
      nearbyRadiusApplying ||
      nearbyUploadProcessing
    ) {
      return;
    }

    fetchNearby({
      mode: 'loadMore',
      cursor: nextCursor,
      modePayload: {
        mode: 'load_more',
      },
    });
  }, [fetchNearby, nearbyLoading, nearbyLoadingMore, nearbyRadiusApplying, nearbyRefreshing, nearbyUploadProcessing, nextCursor]);

  const feedDrops = useMemo(() => {
    if (!location) {
      return drops;
    }

    return drops.map((drop) => {
      const dropLocation = getLocationFromDrop(drop);
      if (!dropLocation) {
        return drop;
      }

      const distanceMeters = getDistanceMeters(
        location.latitude,
        location.longitude,
        dropLocation.latitude,
        dropLocation.longitude
      );
      const distanceLabel = formatDistanceLabel(distanceMeters, distanceUnit);
      if (
        Number(drop?.distanceMeters) === Number(distanceMeters) &&
        `${drop?.distanceLabel || ''}` === distanceLabel
      ) {
        return drop;
      }

      return {
        ...drop,
        distanceMeters,
        distanceLabel,
      };
    });
  }, [distanceUnit, drops, location]);

  const prependOptimisticDrop = useCallback((drop) => {
    if (!drop) {
      return;
    }

    const optimisticId = `${drop?._id || ''}`;
    if (!optimisticId) {
      return;
    }

    setDrops((previousDrops) => {
      const filtered = previousDrops.filter((item) => `${item?._id || ''}` !== optimisticId);
      return [drop, ...filtered];
    });
  }, []);

  const replaceDropById = useCallback((sourceId, nextDrop) => {
    const normalizedSourceId = `${sourceId || ''}`;
    if (!normalizedSourceId) {
      return;
    }

    setDrops((previousDrops) => {
      const index = previousDrops.findIndex((item) => `${item?._id || ''}` === normalizedSourceId);
      if (index === -1) {
        return nextDrop ? [nextDrop, ...previousDrops] : previousDrops;
      }

      if (!nextDrop) {
        return previousDrops.filter((_, itemIndex) => itemIndex !== index);
      }

      const nextDrops = [...previousDrops];
      nextDrops[index] = nextDrop;
      return nextDrops;
    });
  }, []);

  const removeDropById = useCallback((dropId) => {
    const normalizedDropId = `${dropId || ''}`;
    if (!normalizedDropId) {
      return;
    }

    setDrops((previousDrops) => {
      return previousDrops.filter((item) => `${item?._id || ''}` !== normalizedDropId);
    });
  }, []);

  const removeDropsByUsername = useCallback((username) => {
    const normalizedUsername = `${username || ''}`.trim().toLowerCase();
    if (!normalizedUsername) {
      return;
    }

    setDrops((previousDrops) => {
      return previousDrops.filter((item) => {
        const ownerUsername = `${item?.user?.username || item?.username || ''}`.trim().toLowerCase();
        return ownerUsername !== normalizedUsername;
      });
    });
  }, []);

  const setDropEngagement = useCallback((dropId, updates = {}) => {
    const normalizedDropId = `${dropId || ''}`;
    if (!normalizedDropId) {
      return;
    }

    const likesInput = Number(updates?.likes);
    const listensInput = Number(updates?.listens);
    const reactionCountInput = Number(updates?.reactionCount);
    const likes = Number.isFinite(likesInput) ? Math.max(0, Math.round(likesInput)) : null;
    const listens = Number.isFinite(listensInput) ? Math.max(0, Math.round(listensInput)) : null;
    const reactionCount = Number.isFinite(reactionCountInput)
      ? Math.max(0, Math.round(reactionCountInput))
      : null;
    const hasLiked = typeof updates?.isLiked === 'boolean';
    const hasSaved = typeof updates?.isSaved === 'boolean';
    const hasUserReaction = Object.prototype.hasOwnProperty.call(updates || {}, 'userReaction');
    const hasTopReactions = Array.isArray(updates?.topReactions);

    if (
      likes === null &&
      listens === null &&
      reactionCount === null &&
      !hasLiked &&
      !hasSaved &&
      !hasUserReaction &&
      !hasTopReactions
    ) {
      return;
    }

    setDrops((previousDrops) => {
      let changed = false;
      const nextDrops = previousDrops.map((item) => {
        if (`${item?._id || ''}` !== normalizedDropId) {
          return item;
        }

        changed = true;
        const nextEngagement = {
          ...(item?.engagement && typeof item.engagement === 'object' ? item.engagement : {}),
          ...(likes !== null ? { likes } : {}),
          ...(listens !== null ? { listens } : {}),
        };

        return {
          ...item,
          ...(likes !== null ? { likes } : {}),
          ...(likes !== null ? { like_count: likes } : {}),
          ...(listens !== null ? { listens_n: listens } : {}),
          ...(reactionCount !== null ? { reaction_count: reactionCount } : {}),
          ...(hasLiked ? { is_liked: updates.isLiked, user_liked: updates.isLiked } : {}),
          ...(hasSaved ? { is_saved: updates.isSaved, user_saved: updates.isSaved } : {}),
          ...(hasUserReaction ? { user_reaction: updates.userReaction || null } : {}),
          ...(hasTopReactions ? { top_reactions: updates.topReactions.slice(0, 5) } : {}),
          engagement: nextEngagement,
        };
      });

      return changed ? nextDrops : previousDrops;
    });
  }, []);

  return {
    hotspots,
    hotspotsLoading,
    hotspotsError,
    fetchDropHotspots,
    feedDrops,
    nearbyTotalCount,
    nearbyLoading,
    initialLoading: nearbyLoading,
    nearbyRefreshing,
    nearbyLoadingMore,
    nearbyRadiusApplying,
    nearbyUploadProcessing,
    nearbyError,
    fetchInitialNearbyDrops,
    refreshNearbyDrops,
    refreshNearbyIncremental,
    refreshNearbyBoundsDelta,
    refreshNearbyUploadIncremental,
    applyNearbyRadius,
    loadMoreNearbyDrops,
    hasMoreNearby: Boolean(nextCursor),
    prependOptimisticDrop,
    replaceDropById,
    removeDropById,
    removeDropsByUsername,
    setDropEngagement,
  };
};
