import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  LayoutAnimation,
  Platform,
  RefreshControl,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import { APP_ROUTES } from '../../navigation/routes';
import {
  hideDrop,
  blockUser,
  fetchMyProfile,
  fetchProfileActivityMap,
  fetchProfileByUsername,
  fetchProfileDrops,
  fetchProfileHighlights,
  fetchSavedDrops,
  followUser,
  muteUser,
  pinDrop,
  reportDrop,
  reportUser,
  saveDrop,
  unblockUser,
  unfollowUser,
  unmuteUser,
  unpinDrop,
  unsaveDrop,
} from '../../services/profile/profileApi';
import {
  deleteDrop,
  fetchTopDropReactions,
  incrementDropListen,
  likeDrop,
  reactToDrop,
  removeDropReaction,
  unlikeDrop,
} from '../../services/engagement/engagementApi';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useRecordingSheetStore } from '../../features/recording/recordingSheetStore';
import { RAvatar } from '../../RivalarcUI/components/RAvatar';
import { RHeader } from '../../RivalarcUI/components/RHeader';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RGradient } from '../../RivalarcUI/components/RGradient';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import {
  CompactVoiceDropCard,
  VoiceDropCard,
} from '../../RivalarcUI/features/feed/audioDrop';
import { SafetyActionSheet } from '../../RivalarcUI/features/safety/SafetyActionSheet';
import { useTheme } from '../../customStyles/main';
import { shouldUseGoogleMapsProvider } from '../../utils/mapProvider';
import { VOICE_DROP_GOOGLE_DARK_STYLE } from '../../config/googleMapStyle';
import { showErrorToast } from '../../utils/toast';
import { APP_CONFIG } from '../../config';
import { buildProfileShareUrl } from '../../navigation/deepLinking';
import { useLiveLocation } from '../feed/hooks/useLiveLocation';
import { formatDistanceLabel, getDistanceMeters, getLocationFromDrop } from '../feed/utils/geo';
import {
  audioPlayback,
  selectPlaybackProgress,
  useAudioPlaybackStore,
} from '../../services/audio/audioPlayback';

const DEFAULT_REGION = {
  latitude: Number(APP_CONFIG?.map?.defaultRegion?.latitude || 41.8781),
  longitude: Number(APP_CONFIG?.map?.defaultRegion?.longitude || -87.6298),
  latitudeDelta: 0.22,
  longitudeDelta: 0.22,
};
const METERS_PER_LAT_DEGREE = 111320;
const MIN_REGION_DELTA = 0.0012;
const MIN_RADIUS_METERS = 30;
const RADIUS_PADDING_MULTIPLIER = 1.18;
const RADIUS_PADDING_METERS = 24;
const MINI_MAP_EDGE_PADDING_RATIO = 0.16;
const PROFILE_REFRESH_TTL_MS = 45000;
const PROFILE_LISTEN_DEDUPE_WINDOW_MS = Math.max(
  1000,
  Number(APP_CONFIG?.behavior?.listenDedupeWindowMs || 30 * 1000),
);
const PROFILE_DEDUPE_TTL_MS = 10 * 60 * 1000;
const PROFILE_DEDUPE_MAX_ENTRIES = 500;
const PROFILE_VISIBLE_CONTENT_CONFIG = Object.freeze({
  minIndexForVisible: 0,
  autoscrollToTopThreshold: 80,
});
const PROFILE_REPORT_REASON_OPTIONS = [
  { value: 'Harassment', icon: 'user-remove', iconColor: 'error' },
  { value: 'Spam', icon: 'mail', iconColor: 'warning' },
  { value: 'Impersonation', icon: 'users', iconColor: 'warning' },
  { value: 'Hate Speech', icon: 'info-circle', iconColor: 'error' },
  { value: 'Inappropriate Content', icon: 'document', iconColor: 'warning' },
  { value: 'Threats / Safety Concern', icon: 'shield-check', iconColor: 'error' },
  { value: 'Other', icon: 'info-circle', iconColor: 'iconHigh' },
];
const toFiniteNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const normalizeUsername = (value) => `${value || ''}`.trim().toLowerCase();

const pruneTimestampMap = (map, nowMs, ttlMs, maxEntries) => {
  if (!(map instanceof Map)) {
    return;
  }
  if (map.size <= maxEntries) {
    return;
  }
  for (const [key, timestamp] of map.entries()) {
    if (nowMs - Number(timestamp || 0) > ttlMs) {
      map.delete(key);
    }
  }
  if (map.size <= maxEntries) {
    return;
  }
  const sortedEntries = [...map.entries()].sort((a, b) => Number(a[1] || 0) - Number(b[1] || 0));
  const overflow = map.size - maxEntries;
  for (let index = 0; index < overflow; index += 1) {
    map.delete(sortedEntries[index][0]);
  }
};

const getLongitudeDeltaForMeters = (meters, latitude) => {
  const latitudeFactor = Math.cos((latitude * Math.PI) / 180);
  const safeFactor = Math.max(Math.abs(latitudeFactor), 0.01);
  return meters / (METERS_PER_LAT_DEGREE * safeFactor);
};

const normalizeActivityHotspots = (activityMap) => {
  if (!Array.isArray(activityMap)) {
    return [];
  }

  return activityMap
    .map((hotspot, index) => {
      const latitude = toFiniteNumber(hotspot?.latitude);
      const longitude = toFiniteNumber(hotspot?.longitude);
      if (latitude === null || longitude === null) {
        return null;
      }

      const radius = Math.max(
        MIN_RADIUS_METERS,
        toFiniteNumber(hotspot?.radius) || 0,
      );

      return {
        id: hotspot?.id || `hotspot-${index}`,
        latitude,
        longitude,
        radius,
      };
    })
    .filter(Boolean);
};

const buildHotspotBounds = (hotspots) => {
  if (!Array.isArray(hotspots) || hotspots.length === 0) {
    return null;
  }

  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  const fitCoordinates = [];

  hotspots.forEach((hotspot) => {
    const paddedRadius = (hotspot.radius * RADIUS_PADDING_MULTIPLIER) + RADIUS_PADDING_METERS;
    const latDelta = paddedRadius / METERS_PER_LAT_DEGREE;
    const lngDelta = getLongitudeDeltaForMeters(paddedRadius, hotspot.latitude);

    const north = hotspot.latitude + latDelta;
    const south = hotspot.latitude - latDelta;
    const east = hotspot.longitude + lngDelta;
    const west = hotspot.longitude - lngDelta;

    minLat = Math.min(minLat, south);
    maxLat = Math.max(maxLat, north);
    minLng = Math.min(minLng, west);
    maxLng = Math.max(maxLng, east);

    fitCoordinates.push(
      { latitude: north, longitude: hotspot.longitude },
      { latitude: south, longitude: hotspot.longitude },
      { latitude: hotspot.latitude, longitude: east },
      { latitude: hotspot.latitude, longitude: west },
    );
  });

  if (!fitCoordinates.length) {
    return null;
  }

  return {
    minLat,
    maxLat,
    minLng,
    maxLng,
    fitCoordinates,
  };
};

const buildRegionFromBounds = (bounds, aspectRatio = 1) => {
  if (!bounds) {
    return DEFAULT_REGION;
  }

  const safeAspectRatio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  let latitudeDelta = Math.max(bounds.maxLat - bounds.minLat, MIN_REGION_DELTA);
  let longitudeDelta = Math.max(bounds.maxLng - bounds.minLng, MIN_REGION_DELTA);

  const expectedLongitudeDelta = latitudeDelta * safeAspectRatio;
  if (longitudeDelta < expectedLongitudeDelta) {
    longitudeDelta = expectedLongitudeDelta;
  } else {
    latitudeDelta = longitudeDelta / safeAspectRatio;
  }

  return {
    latitude: (bounds.minLat + bounds.maxLat) / 2,
    longitude: (bounds.minLng + bounds.maxLng) / 2,
    latitudeDelta,
    longitudeDelta,
  };
};

const createInitialTabState = () => ({
  drops: { items: [], cursor: null, loading: false, loaded: false },
  highlights: { items: [], cursor: null, loading: false, loaded: false },
  saved: { items: [], cursor: null, loading: false, loaded: false },
});

const mergeUniqueProfileItems = (existingItems, incomingItems, reset = false) => {
  const source = reset
    ? (Array.isArray(incomingItems) ? incomingItems : [])
    : [
      ...(Array.isArray(existingItems) ? existingItems : []),
      ...(Array.isArray(incomingItems) ? incomingItems : []),
    ];
  const seen = new Set();
  return source.filter((item, index) => {
    const stableId = `${
      item?._id ||
      item?.id ||
      item?.drop_id ||
      item?.audio_url ||
      `profile-row-${index}`
    }`;
    if (seen.has(stableId)) {
      return false;
    }
    seen.add(stableId);
    return true;
  });
};

const formatJoinedDate = (value) => {
  if (!value) {
    return 'Unknown';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Unknown';
  }

  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
  });
};

const formatMetric = (value) => {
  const number = Number(value || 0);
  if (number >= 1000000) {
    return `${(number / 1000000).toFixed(1)}m`;
  }
  if (number >= 1000) {
    return `${(number / 1000).toFixed(1)}k`;
  }
  return `${Math.round(number)}`;
};

const EmptyTabState = ({ title, subtitle, iconName, showStrike = false, styles }) => {
  return (
    <RView
      mt="sm"
      px="md"
      py="xl"
      br={14}
      mx={'lg'}
      
      center
      gap="xs"
    >
      {iconName ? (
        <RView center>
          <RIcon name={iconName} size={30} color="textMuted" />
          {showStrike ? <RView style={styles.emptyStateStrike} bg={'textMuted'} /> : null}
        </RView>
      ) : null}
      <RText type="T3_M" color='textMuted'>{title}</RText>
      <RText type="T4" color="textMuted" center>
        {subtitle}
      </RText>
    </RView>
  );
};

const ProfileExpandedDropCard = React.memo(({
  item,
  index,
  dropId,
  isPlaying,
  isLoading,
  onPressPlay,
  onPressUser,
  onPressLike,
  onPressReactionPickerOpen,
  onPressReact,
  onPressSave,
  onPressMore,
  likePending,
  reactionPending,
  savePending,
  interactionsDisabled,
}) => {
  const progress = useAudioPlaybackStore((state) => (
    state.ownerId === `voice-drop:${dropId}`
      ? selectPlaybackProgress(state)
      : 0
  ));

  return (
    <VoiceDropCard
      item={item}
      index={index}
      isFocused
      isPlaying={isPlaying}
      isLoading={isLoading}
      progress={progress}
      onPressPlay={onPressPlay}
      onPressUser={onPressUser}
      onPressLike={onPressLike}
      onPressReactionPickerOpen={onPressReactionPickerOpen}
      onPressReact={onPressReact}
      onPressSave={onPressSave}
      onPressMore={onPressMore}
      likePending={likePending}
      reactionPending={reactionPending}
      savePending={savePending}
      interactionsDisabled={interactionsDisabled}
    />
  );
});

ProfileExpandedDropCard.displayName = 'ProfileExpandedDropCard';

const ProfileScreen = () => {
  const screenIsFocused = useIsFocused();
  const navigation = useNavigation();
  const route = useRoute();
  const session = useAuthStore((state) => state.session);
  const theme = useTheme();
  const colors = theme?.themeColors;
  const appName = `${APP_CONFIG?.branding?.appName || 'Voice Drop'}`;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const routeUsername = `${route?.params?.username || ''}`.trim().toLowerCase();
  const sessionUsername = `${session?.username || ''}`.trim().toLowerCase();
  const currentUsername = sessionUsername;
  const targetUsername = routeUsername || sessionUsername;
  const isOwnProfile = !routeUsername || routeUsername === sessionUsername;
  const settings = useSettingsStore((state) => state.settings);
  const publishRevision = useRecordingSheetStore((state) => state.publishRevision);
  const publishedDrop = useRecordingSheetStore((state) => state.publishedDrop);
  const exploreRadiusMeters = Math.max(
    100,
    Number(settings?.location?.explore_radius_meters || 100),
  );
  const distanceUnit = settings?.location?.distance_unit || 'mi';
  const locationAccessEnabled = settings?.location?.location_access !== false;
  const locationPrecision = settings?.location?.precision === 'approximate' ? 'approximate' : 'precise';
  const reduceMotionEnabled = Boolean(settings?.appearance?.reduce_motion);
  const {
    location,
    resolveFeedStartLocation,
  } = useLiveLocation({
    enabled: locationAccessEnabled,
    precision: locationPrecision,
  });

  const [profileLoading, setProfileLoading] = useState(true);
  const [profileRefreshing, setProfileRefreshing] = useState(false);
  const [profile, setProfile] = useState(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityMap, setActivityMap] = useState([]);
  const [miniMapReady, setMiniMapReady] = useState(false);
  const [miniMapSize, setMiniMapSize] = useState({ width: 0, height: 0 });
  const [activeTab, setActiveTab] = useState('drops');
  const [tabState, setTabState] = useState(createInitialTabState);
  const miniMapRef = useRef(null);
  const profileListRef = useRef(null);
  const handledPublishRevisionRef = useRef(0);
  const lastMiniMapFitSignatureRef = useRef('');
  const tabStateRef = useRef(tabState);
  const didHydrateCurrentTargetRef = useRef(false);
  const hydratedTargetRef = useRef('');
  const isMountedRef = useRef(true);
  const isFocusedRef = useRef(false);
  const profileRequestIdRef = useRef(0);
  const activityRequestIdRef = useRef(0);
  const tabRequestIdRef = useRef({ drops: 0, highlights: 0, saved: 0 });
  const profileLastLoadedAtRef = useRef(0);
  const activityLastLoadedAtRef = useRef(0);
  const [likingDropId, setLikingDropId] = useState('');
  const [savingDropId, setSavingDropId] = useState('');
  const [reactingDropId, setReactingDropId] = useState('');
  const [pinningDropId, setPinningDropId] = useState('');
  const [ownerSafetyState, setOwnerSafetyState] = useState({});
  const [playingDropId, setPlayingDropId] = useState(null);
  const [expandedDropId, setExpandedDropId] = useState(null);
  const playbackOwnerId = useAudioPlaybackStore((state) => state.ownerId);
  const playbackStatus = useAudioPlaybackStore((state) => state.status);
  const [activeDropForSafety, setActiveDropForSafety] = useState(null);
  const profileSafetySheetRef = useRef(null);
  const profileSafetyPostDismissTaskRef = useRef(null);
  const dropSafetySheetRef = useRef(null);
  const dropSafetyPostDismissTaskRef = useRef(null);
  const listenDedupRef = useRef(new Map());
  const pendingListenDropIdsRef = useRef(new Set());
  const pendingReactionFetchDropIdsRef = useRef(new Set());
  const playingDropIdRef = useRef(null);
  const playbackRequestRef = useRef(0);

  const viewerInteractionContext = useMemo(() => {
    const latitude = Number(location?.latitude);
    const longitude = Number(location?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return null;
    }
    return {
      viewerLatitude: latitude,
      viewerLongitude: longitude,
      viewerRadiusMeters: exploreRadiusMeters,
    };
  }, [exploreRadiusMeters, location?.latitude, location?.longitude]);

  useEffect(() => {
    tabStateRef.current = tabState;
  }, [tabState]);

  useEffect(() => {
    if (
      !publishRevision ||
      handledPublishRevisionRef.current === publishRevision ||
      !publishedDrop ||
      !isOwnProfile
    ) {
      return;
    }
    handledPublishRevisionRef.current = publishRevision;
    const publishedId = `${publishedDrop?._id || ''}`.trim();
    if (!publishedId) {
      return;
    }
    const prependPublishedDrop = (state) => {
      const dropsState = state?.drops || createInitialTabState().drops;
      return {
        ...state,
        drops: {
          ...dropsState,
          items: [
            publishedDrop,
            ...(dropsState.items || []).filter(
              (drop) => `${drop?._id || ''}`.trim() !== publishedId,
            ),
          ],
          loaded: true,
        },
      };
    };
    tabStateRef.current = prependPublishedDrop(tabStateRef.current);
    setTabState(prependPublishedDrop);

    if (screenIsFocused && activeTab === 'drops') {
      const frameId = requestAnimationFrame(() => {
        profileListRef.current?.scrollToIndex?.({
          index: 0,
          animated: true,
          viewPosition: 0,
        });
      });
      return () => cancelAnimationFrame(frameId);
    }
    return undefined;
  }, [
    activeTab,
    isOwnProfile,
    publishRevision,
    publishedDrop,
    screenIsFocused,
  ]);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      isFocusedRef.current = false;
      profileRequestIdRef.current += 1;
      activityRequestIdRef.current += 1;
      tabRequestIdRef.current = {
        drops: tabRequestIdRef.current.drops + 1,
        highlights: tabRequestIdRef.current.highlights + 1,
        saved: tabRequestIdRef.current.saved + 1,
      };
    };
  }, []);

  useEffect(() => {
    if (hydratedTargetRef.current === targetUsername) {
      return;
    }

    hydratedTargetRef.current = targetUsername;
    didHydrateCurrentTargetRef.current = false;
    setProfile(null);
    setProfileLoading(Boolean(targetUsername));
    setActivityMap([]);
    setActivityLoading(Boolean(targetUsername));
    setMiniMapReady(false);
    setMiniMapSize({ width: 0, height: 0 });
    lastMiniMapFitSignatureRef.current = '';
    profileLastLoadedAtRef.current = 0;
    activityLastLoadedAtRef.current = 0;
    profileRequestIdRef.current += 1;
    activityRequestIdRef.current += 1;
    tabRequestIdRef.current = {
      drops: tabRequestIdRef.current.drops + 1,
      highlights: tabRequestIdRef.current.highlights + 1,
      saved: tabRequestIdRef.current.saved + 1,
    };
    setActiveTab('drops');
    setTabState(createInitialTabState());
  }, [targetUsername]);

  useEffect(() => {
    if (!screenIsFocused || !locationAccessEnabled) {
      return;
    }
    resolveFeedStartLocation().catch(() => {});
  }, [
    locationAccessEnabled,
    resolveFeedStartLocation,
    screenIsFocused,
    targetUsername,
  ]);

  const loadProfile = useCallback(async ({
    withLoader = true,
    showError = true,
    force = false,
  } = {}) => {
    if (!targetUsername) {
      return;
    }

    const nowMs = Date.now();
    if (!force && profileLastLoadedAtRef.current > 0 && nowMs - profileLastLoadedAtRef.current < PROFILE_REFRESH_TTL_MS) {
      return;
    }

    const requestId = profileRequestIdRef.current + 1;
    profileRequestIdRef.current = requestId;

    if (withLoader) {
      setProfileLoading(true);
    }
    try {
      const data = isOwnProfile
        ? await fetchMyProfile()
        : await fetchProfileByUsername(targetUsername);
      if (!isMountedRef.current || requestId !== profileRequestIdRef.current) {
        return;
      }
      profileLastLoadedAtRef.current = Date.now();
      setProfile(data);
    } catch (error) {
      if (showError && isMountedRef.current && requestId === profileRequestIdRef.current) {
        Alert.alert('Profile', error?.message || 'Unable to load profile');
      }
    } finally {
      if (withLoader && isMountedRef.current && requestId === profileRequestIdRef.current) {
        setProfileLoading(false);
      }
    }
  }, [isOwnProfile, targetUsername]);

  const loadActivityMap = useCallback(async ({
    withLoader = true,
    force = false,
  } = {}) => {
    if (!targetUsername) {
      return;
    }

    const nowMs = Date.now();
    if (!force && activityLastLoadedAtRef.current > 0 && nowMs - activityLastLoadedAtRef.current < PROFILE_REFRESH_TTL_MS) {
      return;
    }

    const requestId = activityRequestIdRef.current + 1;
    activityRequestIdRef.current = requestId;

    if (withLoader) {
      setActivityLoading(true);
    }
    try {
      const payload = await fetchProfileActivityMap(targetUsername);
      if (!isMountedRef.current || requestId !== activityRequestIdRef.current) {
        return;
      }
      activityLastLoadedAtRef.current = Date.now();
      setActivityMap(Array.isArray(payload?.hotspots) ? payload.hotspots : []);
    } catch {
      if (isMountedRef.current && requestId === activityRequestIdRef.current) {
        setActivityMap([]);
      }
    } finally {
      if (withLoader && isMountedRef.current && requestId === activityRequestIdRef.current) {
        setActivityLoading(false);
      }
    }
  }, [targetUsername]);

  const loadTab = useCallback(
    async (tabKey, { reset = false, force = false } = {}) => {
      if (!targetUsername) {
        return;
      }

      if (tabKey === 'saved' && !isOwnProfile) {
        return;
      }

      const current = tabStateRef.current[tabKey] || {
        items: [],
        cursor: null,
        loaded: false,
        loading: false,
      };
      if (current.loading && !force) {
        return;
      }

      const cursor = reset ? null : current.cursor;
      const requestId = Number(tabRequestIdRef.current?.[tabKey] || 0) + 1;
      tabRequestIdRef.current = {
        ...tabRequestIdRef.current,
        [tabKey]: requestId,
      };
      tabStateRef.current = {
        ...tabStateRef.current,
        [tabKey]: {
          ...current,
          loading: true,
        },
      };

      setTabState((state) => ({
        ...state,
        [tabKey]: {
          ...state[tabKey],
          loading: true,
        },
      }));

      try {
        let response;
        if (tabKey === 'drops') {
          response = await fetchProfileDrops(targetUsername, { cursor, limit: 20 });
        } else if (tabKey === 'highlights') {
          response = await fetchProfileHighlights(targetUsername, { cursor, limit: 20 });
        } else {
          response = await fetchSavedDrops({ cursor, limit: 20 });
        }

        const incoming = Array.isArray(response?.items) ? response.items : [];
        const nextCursor = response?.next_cursor || null;
        if (!isMountedRef.current || Number(tabRequestIdRef.current?.[tabKey] || 0) !== requestId) {
          return;
        }
        tabStateRef.current = {
          ...tabStateRef.current,
          [tabKey]: {
            ...(tabStateRef.current?.[tabKey] || current),
            items: mergeUniqueProfileItems(
              tabStateRef.current?.[tabKey]?.items,
              incoming,
              reset,
            ),
            cursor: nextCursor,
            loading: false,
            loaded: true,
          },
        };

        setTabState((state) => ({
          ...state,
          [tabKey]: {
            items: mergeUniqueProfileItems(state[tabKey].items, incoming, reset),
            cursor: nextCursor,
            loading: false,
            loaded: true,
          },
        }));
      } catch (error) {
        if (!isMountedRef.current || Number(tabRequestIdRef.current?.[tabKey] || 0) !== requestId) {
          return;
        }
        tabStateRef.current = {
          ...tabStateRef.current,
          [tabKey]: {
            ...(tabStateRef.current?.[tabKey] || current),
            loading: false,
            loaded: true,
          },
        };
        setTabState((state) => ({
          ...state,
          [tabKey]: {
            ...state[tabKey],
            loading: false,
            loaded: true,
          },
        }));
        Alert.alert('Profile', error?.message || 'Unable to load list');
      }
    },
    [isOwnProfile, targetUsername],
  );

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      const hasHydrated = didHydrateCurrentTargetRef.current;
      if (!hasHydrated) {
        didHydrateCurrentTargetRef.current = true;
        loadProfile({ withLoader: true, showError: true });
        loadActivityMap({ withLoader: true });
        const initialTab = activeTab === 'saved' && isOwnProfile ? 'saved' : activeTab;
        loadTab(initialTab, { reset: true });
      } else {
        loadProfile({ withLoader: false, showError: false });
        loadActivityMap({ withLoader: false });
      }
      return () => {
        isFocusedRef.current = false;
        profileRequestIdRef.current += 1;
        activityRequestIdRef.current += 1;
        tabRequestIdRef.current = {
          drops: tabRequestIdRef.current.drops + 1,
          highlights: tabRequestIdRef.current.highlights + 1,
          saved: tabRequestIdRef.current.saved + 1,
        };
      };
    }, [activeTab, isOwnProfile, loadActivityMap, loadProfile, loadTab]),
  );

  const viewer = profile?.viewer_context || {};
  const canShowSaved = isOwnProfile;
  const canViewContent = viewer?.can_view_content !== false;
  const isFollowing = Boolean(viewer?.is_following);
  const dropsTabItemsCount = Array.isArray(tabState?.drops?.items) ? tabState.drops.items.length : 0;
  const hasProfileDrops = Number(profile?.stats?.total_drops || 0) > 0 || dropsTabItemsCount > 0;
  const showActivitySection = (isOwnProfile || canViewContent) && hasProfileDrops;

  useEffect(() => {
    if (activeTab === 'saved' && !isOwnProfile) {
      setActiveTab('drops');
      return;
    }
    if (activeTab === 'highlights' && !hasProfileDrops) {
      setActiveTab('drops');
      return;
    }

    const active = tabState[activeTab];
    if (!active?.loaded && !active?.loading) {
      loadTab(activeTab, { reset: true });
    }
  }, [activeTab, hasProfileDrops, isOwnProfile, loadTab, tabState]);

  const handlePrimaryProfileAction = useCallback(async () => {
    if (isOwnProfile) {
      navigation.navigate(APP_ROUTES.EDIT_PROFILE);
      return;
    }

    try {
      const response = isFollowing
        ? await unfollowUser(targetUsername)
        : await followUser(targetUsername);

      setProfile((prev) => ({
        ...(prev || {}),
        viewer_context: {
          ...(prev?.viewer_context || {}),
          is_following: Boolean(response?.is_following),
        },
        stats: {
          ...(prev?.stats || {}),
          followers: response?.followers ?? prev?.stats?.followers ?? 0,
          following: response?.following ?? prev?.stats?.following ?? 0,
        },
      }));
    } catch (error) {
      Alert.alert('Profile', error?.message || 'Unable to update follow status');
    }
  }, [isFollowing, isOwnProfile, navigation, targetUsername]);

  const profileStatsItems = useMemo(
    () => ([
      {
        key: 'drops',
        icon: 'audio-wave',
        iconColor: colors?.textSecondary || colors?.textMedium,
        label: 'DROPS',
        value: formatMetric(profile?.stats?.total_drops),
      },
      {
        key: 'listeners',
        icon: 'listens',
        iconColor: colors?.info,
        label: 'LISTENERS',
        value: formatMetric(profile?.stats?.total_listens),
      },
      {
        key: 'likes',
        icon: 'liked',
        iconColor: colors?.like,
        label: 'LIKES',
        value: formatMetric(profile?.stats?.total_likes),
      },
      {
        key: 'followers',
        icon: 'users',
        iconColor: colors?.warning || colors?.highlight,
        label: 'FOLLOWERS',
        value: formatMetric(profile?.stats?.followers),
      },
    ]),
    [
      profile?.stats?.followers,
      profile?.stats?.total_drops,
      profile?.stats?.total_likes,
      profile?.stats?.total_listens,
      colors?.highlight,
      colors?.info,
      colors?.like,
      colors?.textMedium,
      colors?.textSecondary,
      colors?.warning,
    ],
  );

  const handleShareProfile = useCallback(async () => {
    if (!targetUsername) {
      return;
    }

    const url = buildProfileShareUrl(targetUsername);
    if (!url) {
      return;
    }
    try {
      await Share.share({
        message: `Check out @${targetUsername} on ${appName}: ${url}`,
        url,
      });
    } catch {
      // Intentionally silent.
    }
  }, [appName, targetUsername]);

  const setProfileSafetyPostDismissTask = useCallback((task) => {
    profileSafetyPostDismissTaskRef.current = typeof task === 'function' ? task : null;
  }, []);

  const handleProfileSafetyDismiss = useCallback(() => {
    const postDismissTask = profileSafetyPostDismissTaskRef.current;
    profileSafetyPostDismissTaskRef.current = null;
    if (typeof postDismissTask === 'function') {
      postDismissTask();
    }
  }, []);

  const handleMoreOptions = useCallback(() => {
    if (isOwnProfile || !targetUsername) {
      return;
    }
    setProfileSafetyPostDismissTask(null);
    profileSafetySheetRef.current?.open?.();
  }, [isOwnProfile, setProfileSafetyPostDismissTask, targetUsername]);

  const handleProfileMuteToggle = useCallback(async () => {
    if (!targetUsername) {
      return null;
    }
    try {
      if (viewer?.is_muted) {
        await unmuteUser(targetUsername);
      } else {
        await muteUser(targetUsername);
      }
      const nextMuted = !viewer?.is_muted;
      setProfileSafetyPostDismissTask(() => {
        loadProfile({ withLoader: false, showError: false, force: true });
      });
      return { nextMuted };
    } catch (error) {
      showErrorToast(error?.message || 'Unable to update mute state');
      throw error;
    }
  }, [loadProfile, setProfileSafetyPostDismissTask, targetUsername, viewer?.is_muted]);

  const handleProfileBlockToggle = useCallback(async () => {
    if (!targetUsername) {
      return null;
    }
    try {
      if (viewer?.is_blocked) {
        await unblockUser(targetUsername);
      } else {
        await blockUser(targetUsername);
      }
      const nextBlocked = !viewer?.is_blocked;
      if (nextBlocked) {
        setProfileSafetyPostDismissTask(() => {
          navigation.goBack();
        });
      } else {
        setProfileSafetyPostDismissTask(() => {
          loadProfile({ withLoader: false, showError: false, force: true });
        });
      }
      return { nextBlocked };
    } catch (error) {
      showErrorToast(error?.message || 'Unable to update block state');
      throw error;
    }
  }, [
    loadProfile,
    navigation,
    setProfileSafetyPostDismissTask,
    targetUsername,
    viewer?.is_blocked,
  ]);

  const handleSubmitProfileUserReport = useCallback(async ({ reason, notes }) => {
    if (!targetUsername) {
      return;
    }
    try {
      await reportUser(targetUsername, {
        category: 'safety',
        reason: `${reason || PROFILE_REPORT_REASON_OPTIONS[0]?.value || 'Other'}`.trim(),
        note: notes?.trim?.() || '',
        source: 'profile',
      });
    } catch (error) {
      showErrorToast(error?.message || 'Unable to submit report');
      throw error;
    }
  }, [targetUsername]);

  const visibleTabs = useMemo(() => {
    const base = [{ key: 'drops', label: 'My Drops' }];

    if (hasProfileDrops) {
      base.push({ key: 'highlights', label: 'Highlights' });
    }

    if (canShowSaved) {
      base.push({ key: 'saved', label: 'Saved' });
    }

    return base;
  }, [canShowSaved, hasProfileDrops]);

  const activityHotspots = useMemo(
    () => normalizeActivityHotspots(activityMap),
    [activityMap],
  );

  const activityBounds = useMemo(
    () => buildHotspotBounds(activityHotspots),
    [activityHotspots],
  );

  const miniMapAspectRatio = useMemo(() => {
    if (!miniMapSize.width || !miniMapSize.height) {
      return 1;
    }
    return miniMapSize.width / miniMapSize.height;
  }, [miniMapSize.height, miniMapSize.width]);

  const miniMapRegion = useMemo(
    () => buildRegionFromBounds(activityBounds, miniMapAspectRatio),
    [activityBounds, miniMapAspectRatio],
  );

  const miniMapFitSignature = useMemo(() => {
    if (!activityHotspots.length) {
      return '';
    }

    const hotspotSignature = activityHotspots
      .map((hotspot) => (
        `${hotspot.id}:${hotspot.latitude.toFixed(6)}:${hotspot.longitude.toFixed(6)}:${Math.round(hotspot.radius)}`
      ))
      .join('|');

    return `${hotspotSignature}::${Math.round(miniMapSize.width)}x${Math.round(miniMapSize.height)}`;
  }, [activityHotspots, miniMapSize.height, miniMapSize.width]);

  const activeSectionTitle = useMemo(() => {
    if (activeTab === 'highlights') {
      return 'HIGHLIGHTS';
    }
    if (activeTab === 'saved') {
      return 'SAVED DROPS';
    }
    return 'MY VOICE DROPS';
  }, [activeTab]);

  const fitMiniMapToActivity = useCallback(() => {
    if (!miniMapReady || !miniMapRef.current || !activityBounds) {
      return;
    }
    if (!miniMapSize.width || !miniMapSize.height) {
      return;
    }
    if (lastMiniMapFitSignatureRef.current === miniMapFitSignature) {
      return;
    }

    const horizontalPadding = Math.max(14, Math.round(miniMapSize.width * MINI_MAP_EDGE_PADDING_RATIO));
    const verticalPadding = Math.max(14, Math.round(miniMapSize.height * MINI_MAP_EDGE_PADDING_RATIO));

    miniMapRef.current.fitToCoordinates(activityBounds.fitCoordinates, {
      edgePadding: {
        top: verticalPadding,
        right: horizontalPadding,
        bottom: verticalPadding,
        left: horizontalPadding,
      },
      animated: false,
    });

    lastMiniMapFitSignatureRef.current = miniMapFitSignature;
  }, [activityBounds, miniMapFitSignature, miniMapReady, miniMapSize.height, miniMapSize.width]);

  useEffect(() => {
    if (!activityHotspots.length) {
      lastMiniMapFitSignatureRef.current = '';
      return;
    }

    fitMiniMapToActivity();
  }, [activityHotspots.length, fitMiniMapToActivity]);

  const activeTabState = tabState[activeTab] || { items: [], cursor: null, loading: false, loaded: false };
  const activeTabItems = useMemo(() => {
    const tabItems = Array.isArray(activeTabState.items) ? activeTabState.items : [];
    if (!tabItems.length) {
      return [];
    }

    const viewerLatitude = Number(location?.latitude);
    const viewerLongitude = Number(location?.longitude);
    if (!Number.isFinite(viewerLatitude) || !Number.isFinite(viewerLongitude)) {
      return tabItems;
    }

    return tabItems.map((item) => {
      const dropLocation = getLocationFromDrop(item);
      if (!dropLocation) {
        return item;
      }

      const distanceMeters = getDistanceMeters(
        viewerLatitude,
        viewerLongitude,
        Number(dropLocation.latitude),
        Number(dropLocation.longitude),
      );
      if (!Number.isFinite(distanceMeters)) {
        return item;
      }

      const distanceLabel = formatDistanceLabel(distanceMeters, distanceUnit);
      if (
        Number(item?.distanceMeters) === distanceMeters &&
        `${item?.distanceLabel || ''}` === `${distanceLabel || ''}`
      ) {
        return item;
      }

      return {
        ...item,
        distanceMeters,
        distanceLabel,
      };
    });
  }, [activeTabState.items, distanceUnit, location?.latitude, location?.longitude]);

  const getDropId = useCallback((item) => `${item?._id || ''}`.trim(), []);

  const getDropOwnerUsername = useCallback((item) => (
    normalizeUsername(item?.user?.username || item?.username || '')
  ), []);

  const getOwnerSafetySnapshot = useCallback((item) => {
    const ownerUsername = getDropOwnerUsername(item);
    const localState = ownerSafetyState[ownerUsername] || {};
    return {
      ownerUsername,
      isMuted: typeof localState?.isMuted === 'boolean'
        ? localState.isMuted
        : Boolean(item?.user_muted_owner),
      isBlocked: typeof localState?.isBlocked === 'boolean'
        ? localState.isBlocked
        : Boolean(item?.user_blocked_owner),
    };
  }, [getDropOwnerUsername, ownerSafetyState]);

  const getItemEngagementSnapshot = useCallback((item) => {
    const likes = Number(item?.engagement?.likes ?? item?.like_count ?? item?.likes ?? 0);
    const listens = Number(item?.engagement?.listens ?? item?.listens_n ?? 0);
    const reactionCount = Number(item?.reaction_count ?? 0);
    return {
      likes: Number.isFinite(likes) ? Math.max(0, Math.round(likes)) : 0,
      listens: Number.isFinite(listens) ? Math.max(0, Math.round(listens)) : 0,
      reactionCount: Number.isFinite(reactionCount) ? Math.max(0, Math.round(reactionCount)) : 0,
      isLiked: Boolean(item?.user_liked ?? item?.is_liked),
      isSaved: Boolean(item?.user_saved ?? item?.is_saved),
      userReaction: `${item?.user_reaction || ''}`.trim() || null,
      topReactions: Array.isArray(item?.top_reactions) ? item.top_reactions : [],
    };
  }, []);

  const applyDropUpdateAcrossTabs = useCallback((dropId, updater) => {
    const normalizedDropId = `${dropId || ''}`.trim();
    if (!normalizedDropId || typeof updater !== 'function') {
      return;
    }
    setTabState((state) => {
      const next = { ...state };
      Object.keys(next).forEach((tabKey) => {
        const tab = next[tabKey];
        if (!tab || !Array.isArray(tab.items)) {
          return;
        }
        next[tabKey] = {
          ...tab,
          items: tab.items.map((item) => (
            getDropId(item) === normalizedDropId
              ? updater(item)
              : item
          )),
        };
      });
      tabStateRef.current = next;
      return next;
    });
  }, [getDropId]);

  const removeDropById = useCallback((dropId) => {
    const normalizedDropId = `${dropId || ''}`.trim();
    if (!normalizedDropId) {
      return;
    }
    setTabState((state) => {
      const next = { ...state };
      Object.keys(next).forEach((tabKey) => {
        const tab = next[tabKey];
        if (!tab || !Array.isArray(tab.items)) {
          return;
        }
        next[tabKey] = {
          ...tab,
          items: tab.items.filter((item) => getDropId(item) !== normalizedDropId),
        };
      });
      tabStateRef.current = next;
      return next;
    });
  }, [getDropId]);

  const removeDropsByUsername = useCallback((ownerUsername) => {
    const normalizedOwner = normalizeUsername(ownerUsername);
    if (!normalizedOwner) {
      return;
    }
    setTabState((state) => {
      const next = { ...state };
      Object.keys(next).forEach((tabKey) => {
        const tab = next[tabKey];
        if (!tab || !Array.isArray(tab.items)) {
          return;
        }
        next[tabKey] = {
          ...tab,
          items: tab.items.filter((item) => getDropOwnerUsername(item) !== normalizedOwner),
        };
      });
      tabStateRef.current = next;
      return next;
    });
  }, [getDropOwnerUsername]);

  const applyEngagementResponseAcrossTabs = useCallback((dropId, payload, fallback = {}) => {
    const likes = Number(payload?.like_count ?? payload?.engagement?.likes ?? payload?.likes ?? fallback?.likes ?? 0);
    const listens = Number(payload?.engagement?.listens ?? payload?.listens_n ?? fallback?.listens ?? 0);
    const reactionCount = Number(payload?.reaction_count ?? fallback?.reactionCount ?? 0);
    const isLiked = typeof payload?.user_liked === 'boolean'
      ? payload.user_liked
      : typeof payload?.is_liked === 'boolean'
        ? payload.is_liked
        : fallback?.isLiked;
    const isSaved = typeof payload?.user_saved === 'boolean'
      ? payload.user_saved
      : typeof payload?.is_saved === 'boolean'
        ? payload.is_saved
        : fallback?.isSaved;
    const topReactions = Array.isArray(payload?.top_reactions)
      ? payload.top_reactions
      : Array.isArray(fallback?.topReactions)
        ? fallback.topReactions
        : null;
    const hasUserReaction = Object.prototype.hasOwnProperty.call(payload || {}, 'user_reaction')
      || Object.prototype.hasOwnProperty.call(fallback || {}, 'userReaction');
    const userReaction = payload?.user_reaction ?? fallback?.userReaction ?? null;

    applyDropUpdateAcrossTabs(dropId, (item) => {
      const nextLikes = Number.isFinite(likes) ? Math.max(0, Math.round(likes)) : Number(item?.engagement?.likes ?? item?.likes ?? 0);
      const nextListens = Number.isFinite(listens) ? Math.max(0, Math.round(listens)) : Number(item?.engagement?.listens ?? item?.listens_n ?? 0);
      const nextReactionCount = Number.isFinite(reactionCount)
        ? Math.max(0, Math.round(reactionCount))
        : Number(item?.reaction_count ?? 0);
      return {
        ...item,
        likes: nextLikes,
        like_count: nextLikes,
        listens_n: nextListens,
        reaction_count: nextReactionCount,
        ...(typeof isLiked === 'boolean' ? { user_liked: isLiked, is_liked: isLiked } : {}),
        ...(typeof isSaved === 'boolean' ? { user_saved: isSaved, is_saved: isSaved } : {}),
        ...(topReactions ? { top_reactions: topReactions } : {}),
        ...(hasUserReaction ? { user_reaction: userReaction || null } : {}),
        engagement: {
          ...(item?.engagement && typeof item.engagement === 'object' ? item.engagement : {}),
          likes: nextLikes,
          listens: nextListens,
        },
      };
    });
  }, [applyDropUpdateAcrossTabs]);

  const buildReactionOptimisticPayload = useCallback((snapshot, nextReaction) => {
    const countMap = new Map();
    (snapshot?.topReactions || []).forEach((entry) => {
      const emoji = `${entry?.emoji || ''}`.trim();
      const count = Number(entry?.count || 0);
      if (!emoji) {
        return;
      }
      countMap.set(emoji, Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0);
    });

    let nextReactionCount = Number(snapshot?.reactionCount || 0);
    const previousReaction = `${snapshot?.userReaction || ''}`.trim() || null;
    if (previousReaction) {
      countMap.set(previousReaction, Math.max(0, Number(countMap.get(previousReaction) || 0) - 1));
      nextReactionCount = Math.max(0, nextReactionCount - 1);
    }

    const normalizedNextReaction = `${nextReaction || ''}`.trim() || null;
    if (normalizedNextReaction) {
      countMap.set(normalizedNextReaction, Math.max(0, Number(countMap.get(normalizedNextReaction) || 0) + 1));
      nextReactionCount += 1;
    }

    const topReactions = Array.from(countMap.entries())
      .map(([emoji, count]) => ({ emoji, count: Math.max(0, Number(count || 0)) }))
      .filter((entry) => entry.count > 0)
      .sort((a, b) => {
        if (b.count !== a.count) {
          return b.count - a.count;
        }
        return a.emoji.localeCompare(b.emoji);
      })
      .slice(0, 5);

    return {
      reactionCount: Math.max(0, nextReactionCount),
      userReaction: normalizedNextReaction,
      topReactions,
    };
  }, []);

  const stopPlayback = useCallback(() => {
    playbackRequestRef.current += 1;
    audioPlayback.stop().catch(() => {});
    playingDropIdRef.current = null;
    setPlayingDropId(null);
  }, []);

  const animateDropLayout = useCallback(() => {
    if (reduceMotionEnabled) {
      return;
    }
    LayoutAnimation.configureNext({
      duration: 200,
      create: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
      update: {
        type: LayoutAnimation.Types.easeInEaseOut,
      },
      delete: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
    });
  }, [reduceMotionEnabled]);

  useEffect(() => {
    const owner = `${playbackOwnerId || ''}`;
    const dropId = owner.startsWith('voice-drop:')
      ? owner.slice('voice-drop:'.length)
      : null;
    playingDropIdRef.current = dropId;
    setPlayingDropId(dropId);
  }, [playbackOwnerId, playbackStatus]);

  useEffect(() => {
    const listenDedupMap = listenDedupRef.current;
    const pendingListenDropIds = pendingListenDropIdsRef.current;
    const pendingReactionFetchDropIds = pendingReactionFetchDropIdsRef.current;
    return () => {
      stopPlayback();
      listenDedupMap.clear();
      pendingListenDropIds.clear();
      pendingReactionFetchDropIds.clear();
    };
  }, [stopPlayback]);

  const handleIncrementListen = useCallback(async (item) => {
    const dropId = getDropId(item);
    if (!dropId) {
      return;
    }
    const nowMs = Date.now();
    pruneTimestampMap(
      listenDedupRef.current,
      nowMs,
      PROFILE_DEDUPE_TTL_MS,
      PROFILE_DEDUPE_MAX_ENTRIES,
    );
    const previousSentMs = Number(listenDedupRef.current.get(dropId) || 0);
    if (nowMs - previousSentMs < PROFILE_LISTEN_DEDUPE_WINDOW_MS) {
      return;
    }
    if (pendingListenDropIdsRef.current.has(dropId)) {
      return;
    }
    const previous = getItemEngagementSnapshot(item);
    pendingListenDropIdsRef.current.add(dropId);
    listenDedupRef.current.set(dropId, nowMs);
    applyEngagementResponseAcrossTabs(dropId, null, { ...previous, listens: previous.listens + 1 });

    try {
      const payload = await incrementDropListen(dropId, viewerInteractionContext || undefined);
      applyEngagementResponseAcrossTabs(dropId, payload, {
        ...previous,
        listens: previous.listens + 1,
      });
    } catch (error) {
      applyEngagementResponseAcrossTabs(dropId, null, previous);
      listenDedupRef.current.delete(dropId);
      showErrorToast(error?.message || 'Unable to update listens right now.');
    } finally {
      pendingListenDropIdsRef.current.delete(dropId);
    }
  }, [applyEngagementResponseAcrossTabs, getDropId, getItemEngagementSnapshot, viewerInteractionContext]);

  const startPlayback = useCallback(async (item) => {
    const requestId = playbackRequestRef.current + 1;
    playbackRequestRef.current = requestId;
    const dropId = getDropId(item);
    const audioUrl = `${item?.audio_url || ''}`.trim();
    if (!dropId || !audioUrl) {
      return;
    }
    try {
      const accepted = await audioPlayback.play({
        ownerId: `voice-drop:${dropId}`,
        source: audioUrl,
        durationSeconds: Number(
          item?.duration_seconds || item?.duration_sec || item?.audio?.durationSec || 0,
        ),
      });
      if (!accepted || requestId !== playbackRequestRef.current) {
        return;
      }
      playingDropIdRef.current = dropId;
      setPlayingDropId(dropId);
      handleIncrementListen(item);
    } catch (error) {
      if (requestId === playbackRequestRef.current) {
        showErrorToast(error?.message || 'Unable to play this drop right now.');
        stopPlayback();
      }
    }
  }, [getDropId, handleIncrementListen, stopPlayback]);

  const handlePlayPress = useCallback((item) => {
    const dropId = getDropId(item);
    const audioUrl = `${item?.audio_url || ''}`.trim();
    if (!dropId || !audioUrl) {
      showErrorToast('This voice drop has no playable audio.');
      return;
    }
    const playbackState = audioPlayback.getState();
    const ownsPlayback = playbackState.ownerId === `voice-drop:${dropId}`;
    if (ownsPlayback && playbackState.status === 'playing') {
      audioPlayback.pause();
      return;
    }
    if (ownsPlayback && playbackState.status === 'loading') {
      return;
    }
    if (ownsPlayback && playbackState.status === 'paused') {
      audioPlayback.resume();
      return;
    }
    animateDropLayout();
    setExpandedDropId(dropId);
    startPlayback(item);
  }, [animateDropLayout, getDropId, startPlayback]);

  useEffect(() => {
    if (!screenIsFocused) {
      stopPlayback();
    }
  }, [screenIsFocused, stopPlayback]);

  useEffect(() => {
    setExpandedDropId(null);
    stopPlayback();
  }, [stopPlayback, targetUsername]);

  useEffect(() => {
    if (!expandedDropId) {
      return;
    }
    const expandedStillExists = activeTabItems.some(
      (drop) => getDropId(drop) === expandedDropId,
    );
    if (!expandedStillExists) {
      setExpandedDropId(null);
      if (playingDropIdRef.current === expandedDropId) {
        stopPlayback();
      }
    }
  }, [activeTabItems, expandedDropId, getDropId, stopPlayback]);

  const handleUserPress = useCallback((username) => {
    navigation.navigate(APP_ROUTES.PROFILE, {
      username: `${username || ''}`.trim().toLowerCase(),
    });
  }, [navigation]);

  const isDropInteractable = useCallback((item) => {
    if (isOwnProfile) {
      return true;
    }
    if (!viewerInteractionContext) {
      return false;
    }
    const dropLocation = getLocationFromDrop(item);
    if (!dropLocation) {
      return false;
    }
    const distanceMeters = getDistanceMeters(
      Number(viewerInteractionContext.viewerLatitude),
      Number(viewerInteractionContext.viewerLongitude),
      Number(dropLocation.latitude),
      Number(dropLocation.longitude),
    );
    if (!Number.isFinite(distanceMeters)) {
      return false;
    }
    return distanceMeters <= exploreRadiusMeters;
  }, [exploreRadiusMeters, isOwnProfile, viewerInteractionContext]);

  const handleToggleLike = useCallback(async (item) => {
    const dropId = getDropId(item);
    if (!dropId || likingDropId === dropId) {
      return;
    }
    const previous = getItemEngagementSnapshot(item);
    const nextIsLiked = !previous.isLiked;
    const optimisticLikes = Math.max(0, previous.likes + (nextIsLiked ? 1 : -1));
    setLikingDropId(dropId);
    applyEngagementResponseAcrossTabs(dropId, null, {
      ...previous,
      likes: optimisticLikes,
      isLiked: nextIsLiked,
    });
    try {
      const payload = nextIsLiked
        ? await likeDrop(dropId, viewerInteractionContext || undefined)
        : await unlikeDrop(dropId, viewerInteractionContext || undefined);
      applyEngagementResponseAcrossTabs(dropId, payload, {
        ...previous,
        likes: optimisticLikes,
        isLiked: nextIsLiked,
      });
    } catch (error) {
      applyEngagementResponseAcrossTabs(dropId, null, previous);
      showErrorToast(error?.message || 'Unable to update like right now.');
    } finally {
      setLikingDropId((current) => (current === dropId ? '' : current));
    }
  }, [applyEngagementResponseAcrossTabs, getDropId, getItemEngagementSnapshot, likingDropId, viewerInteractionContext]);

  const handleToggleSave = useCallback(async (item) => {
    const dropId = getDropId(item);
    if (!dropId || savingDropId === dropId) {
      return;
    }
    const previous = getItemEngagementSnapshot(item);
    const nextIsSaved = !previous.isSaved;
    setSavingDropId(dropId);
    applyEngagementResponseAcrossTabs(dropId, null, {
      ...previous,
      isSaved: nextIsSaved,
    });
    try {
      const payload = nextIsSaved
        ? await saveDrop(dropId, viewerInteractionContext || undefined)
        : await unsaveDrop(dropId, viewerInteractionContext || undefined);
      applyEngagementResponseAcrossTabs(dropId, payload, {
        ...previous,
        isSaved: nextIsSaved,
      });
    } catch (error) {
      applyEngagementResponseAcrossTabs(dropId, null, previous);
      showErrorToast(error?.message || 'Unable to update save right now.');
    } finally {
      setSavingDropId((current) => (current === dropId ? '' : current));
    }
  }, [applyEngagementResponseAcrossTabs, getDropId, getItemEngagementSnapshot, savingDropId, viewerInteractionContext]);

  const handleOpenReactionPicker = useCallback(async (item) => {
    const dropId = getDropId(item);
    if (!dropId || pendingReactionFetchDropIdsRef.current.has(dropId)) {
      return;
    }
    pendingReactionFetchDropIdsRef.current.add(dropId);
    try {
      const payload = await fetchTopDropReactions(dropId);
      applyEngagementResponseAcrossTabs(dropId, payload, getItemEngagementSnapshot(item));
    } catch (_error) {
      // Keep optimistic interaction behavior.
    } finally {
      pendingReactionFetchDropIdsRef.current.delete(dropId);
    }
  }, [applyEngagementResponseAcrossTabs, getDropId, getItemEngagementSnapshot]);

  const handleReactPress = useCallback(async (item, _index, emoji) => {
    const dropId = getDropId(item);
    const selectedEmoji = `${emoji || ''}`.trim();
    if (!dropId || !selectedEmoji || reactingDropId === dropId) {
      return;
    }
    const previous = getItemEngagementSnapshot(item);
    const nextReaction = previous.userReaction === selectedEmoji ? null : selectedEmoji;
    const optimistic = buildReactionOptimisticPayload(previous, nextReaction);
    setReactingDropId(dropId);
    applyEngagementResponseAcrossTabs(dropId, null, {
      ...previous,
      ...optimistic,
    });
    try {
      const payload = nextReaction
        ? await reactToDrop(dropId, nextReaction, viewerInteractionContext || undefined)
        : await removeDropReaction(dropId, viewerInteractionContext || undefined);
      applyEngagementResponseAcrossTabs(dropId, payload, {
        ...previous,
        ...optimistic,
      });
    } catch (error) {
      applyEngagementResponseAcrossTabs(dropId, null, previous);
      showErrorToast(error?.message || 'Unable to update reaction right now.');
    } finally {
      setReactingDropId((current) => (current === dropId ? '' : current));
    }
  }, [
    applyEngagementResponseAcrossTabs,
    buildReactionOptimisticPayload,
    getDropId,
    getItemEngagementSnapshot,
    reactingDropId,
    viewerInteractionContext,
  ]);

  const handleTogglePin = useCallback(async (dropId, isPinned) => {
    setPinningDropId(dropId);
    try {
      if (isPinned) {
        await unpinDrop(dropId);
      } else {
        await pinDrop(dropId);
      }
      await loadTab('drops', { reset: true });
    } catch (error) {
      Alert.alert('Pin', error?.message || 'Unable to update pin state');
    } finally {
      setPinningDropId('');
    }
  }, [loadTab]);

  const setDropSafetyPostDismissTask = useCallback((task) => {
    dropSafetyPostDismissTaskRef.current = typeof task === 'function' ? task : null;
  }, []);

  const handleDropSafetyDismiss = useCallback(() => {
    const postDismissTask = dropSafetyPostDismissTaskRef.current;
    dropSafetyPostDismissTaskRef.current = null;
    setActiveDropForSafety(null);
    if (typeof postDismissTask === 'function') {
      postDismissTask();
    }
  }, []);

  const handleOpenDropMore = useCallback((item) => {
    if (!item) {
      return;
    }
    setActiveDropForSafety(item);
    setDropSafetyPostDismissTask(null);
    dropSafetySheetRef.current?.open?.();
  }, [setDropSafetyPostDismissTask]);

  const activeDropOwnerSafetySnapshot = useMemo(
    () => getOwnerSafetySnapshot(activeDropForSafety),
    [activeDropForSafety, getOwnerSafetySnapshot],
  );
  const activeDropOwnerUsername = activeDropOwnerSafetySnapshot.ownerUsername;
  const activeDropIsOwn = Boolean(
    currentUsername &&
    activeDropOwnerUsername &&
    currentUsername === activeDropOwnerUsername,
  );

  const handleDropReportSubmit = useCallback(async ({ reason, notes }) => {
    const dropId = getDropId(activeDropForSafety);
    if (!dropId) {
      return;
    }
    try {
      await reportDrop(dropId, {
        reason: `${reason || PROFILE_REPORT_REASON_OPTIONS[0]?.value || 'Other'}`.trim(),
        notes: notes?.trim?.() || '',
        source: 'drop_overflow',
      }, viewerInteractionContext || undefined);
    } catch (error) {
      showErrorToast(error?.message || 'Unable to submit report.');
      throw error;
    }
  }, [activeDropForSafety, getDropId, viewerInteractionContext]);

  const handleDropMuteToggle = useCallback(async () => {
    if (!activeDropOwnerUsername) {
      const error = new Error('Unable to resolve drop owner.');
      showErrorToast(error.message);
      throw error;
    }
    try {
      if (activeDropOwnerSafetySnapshot.isMuted) {
        await unmuteUser(activeDropOwnerUsername);
      } else {
        await muteUser(activeDropOwnerUsername);
      }
      const nextMuted = !activeDropOwnerSafetySnapshot.isMuted;
      setOwnerSafetyState((state) => ({
        ...state,
        [activeDropOwnerUsername]: {
          ...(state[activeDropOwnerUsername] || {}),
          isMuted: nextMuted,
        },
      }));
      setDropSafetyPostDismissTask(() => {
        if (nextMuted) {
          removeDropsByUsername(activeDropOwnerUsername);
          return;
        }
        loadTab(activeTab, { reset: true });
      });
      return { nextMuted };
    } catch (error) {
      showErrorToast(error?.message || 'Unable to update mute state.');
      throw error;
    }
  }, [
    activeDropOwnerSafetySnapshot.isMuted,
    activeDropOwnerUsername,
    activeTab,
    loadTab,
    removeDropsByUsername,
    setDropSafetyPostDismissTask,
  ]);

  const handleDropBlockToggle = useCallback(async () => {
    if (!activeDropOwnerUsername) {
      const error = new Error('Unable to resolve drop owner.');
      showErrorToast(error.message);
      throw error;
    }
    try {
      if (activeDropOwnerSafetySnapshot.isBlocked) {
        await unblockUser(activeDropOwnerUsername);
      } else {
        await blockUser(activeDropOwnerUsername);
      }
      const nextBlocked = !activeDropOwnerSafetySnapshot.isBlocked;
      setOwnerSafetyState((state) => ({
        ...state,
        [activeDropOwnerUsername]: {
          ...(state[activeDropOwnerUsername] || {}),
          isBlocked: nextBlocked,
        },
      }));
      setDropSafetyPostDismissTask(() => {
        if (nextBlocked) {
          removeDropsByUsername(activeDropOwnerUsername);
          return;
        }
        loadTab(activeTab, { reset: true });
      });
      return { nextBlocked };
    } catch (error) {
      showErrorToast(error?.message || 'Unable to update block state.');
      throw error;
    }
  }, [
    activeDropOwnerSafetySnapshot.isBlocked,
    activeDropOwnerUsername,
    activeTab,
    loadTab,
    removeDropsByUsername,
    setDropSafetyPostDismissTask,
  ]);

  const handleDropHide = useCallback(async () => {
    const dropId = getDropId(activeDropForSafety);
    if (!dropId) {
      return;
    }
    try {
      await hideDrop(dropId, viewerInteractionContext || undefined);
      setDropSafetyPostDismissTask(() => {
        if (playingDropIdRef.current === dropId) {
          stopPlayback();
        }
        removeDropById(dropId);
      });
    } catch (error) {
      showErrorToast(error?.message || 'Unable to hide this drop.');
      throw error;
    }
  }, [activeDropForSafety, getDropId, removeDropById, setDropSafetyPostDismissTask, stopPlayback, viewerInteractionContext]);

  const handleDropDelete = useCallback(async () => {
    const dropId = getDropId(activeDropForSafety);
    if (!dropId) {
      return;
    }
    if (!activeDropIsOwn) {
      const error = new Error('You can only delete your own drop.');
      showErrorToast(error.message);
      throw error;
    }
    try {
      await deleteDrop(dropId);
      setDropSafetyPostDismissTask(() => {
        if (playingDropIdRef.current === dropId) {
          stopPlayback();
        }
        removeDropById(dropId);
      });
    } catch (error) {
      showErrorToast(error?.message || 'Unable to delete this drop.');
      throw error;
    }
  }, [activeDropForSafety, activeDropIsOwn, getDropId, removeDropById, setDropSafetyPostDismissTask, stopPlayback]);

  const renderTabItem = useCallback(({ item, index }) => {
    const itemId = getDropId(item);
    const interactable = isDropInteractable(item);
    const isExpanded = itemId && itemId === expandedDropId;
    const ownsPlayback = itemId && itemId === playingDropId;
    const isPlaying = ownsPlayback && playbackStatus === 'playing';
    const isLoading = ownsPlayback && playbackStatus === 'loading';
    const disabledHint = !isOwnProfile
      ? (!viewerInteractionContext ? 'Location required' : !interactable ? 'Outside radius' : '')
      : '';
    return (
      <RView mt="sm" style={styles.profileDropRow} px={'md'}>
        {isExpanded ? (
          <ProfileExpandedDropCard
            item={item}
            index={index}
            dropId={itemId}
            isPlaying={isPlaying}
            isLoading={isLoading}
            onPressPlay={handlePlayPress}
            onPressUser={handleUserPress}
            onPressLike={handleToggleLike}
            onPressReactionPickerOpen={handleOpenReactionPicker}
            onPressReact={handleReactPress}
            onPressSave={handleToggleSave}
            onPressMore={() => handleOpenDropMore(item)}
            likePending={likingDropId === itemId}
            reactionPending={reactingDropId === itemId}
            savePending={savingDropId === itemId}
            interactionsDisabled={!interactable}
          />
        ) : (
          <CompactVoiceDropCard
            item={item}
            isPlaying={isPlaying}
            isLoading={isLoading}
            disabled={!interactable}
            disabledHint={disabledHint}
            onPressPlay={handlePlayPress}
            onPressUser={handleUserPress}
          />
        )}
        {isExpanded ? <RView row itemsCenter gap="sm" mt="sm" style={styles.profileDropActionsRow}>
          {activeTab === 'drops' && item?.is_pinned ? (
            <RText type="T5" color="textSecondary" weight="bold" style={styles.badgeText}>
              PINNED
            </RText>
          ) : null}
          {isOwnProfile && activeTab === 'drops' ? (
            <RTouch
              onPress={() => handleTogglePin(itemId, Boolean(item?.is_pinned))}
              disabled={pinningDropId === itemId}
            >
              <RText type="T5" color="textSecondary" style={styles.actionChipText}>
                {pinningDropId === itemId ? '...' : item?.is_pinned ? 'UNPIN' : 'PIN'}
              </RText>
            </RTouch>
          ) : null}
          {disabledHint ? (
            <RText type="T5" color="textLow" style={styles.actionChipText}>
              {disabledHint}
            </RText>
          ) : null}
        </RView> : null}
      </RView>
    );
  }, [
    activeTab,
    expandedDropId,
    getDropId,
    handleOpenDropMore,
    handleOpenReactionPicker,
    handlePlayPress,
    handleReactPress,
    handleToggleLike,
    handleTogglePin,
    handleToggleSave,
    handleUserPress,
    isDropInteractable,
    isOwnProfile,
    likingDropId,
    pinningDropId,
    playbackStatus,
    playingDropId,
    reactingDropId,
    savingDropId,
    styles.actionChipText,
    styles.badgeText,
    styles.profileDropActionsRow,
    styles.profileDropRow,
    viewerInteractionContext,
  ]);

  const tabItemKeyExtractor = useCallback((item, index) => {
    const itemId = `${item?._id || ''}`.trim();
    return itemId ? `${activeTab}-${itemId}` : `${activeTab}-row-${index}`;
  }, [activeTab]);

  const tabListEmptyComponent = useMemo(() => {
    if (!canViewContent && !isOwnProfile) {
      return (
        <EmptyTabState
          title="Private Profile"
          subtitle="Follow this user to view their drops and highlights."
          iconName="lock-square"
          styles={styles}
        />
      );
    }

    if (activeTabState.loading && activeTabState.items.length === 0) {
      return (
        <RView mt="md" center>
          <ActivityIndicator />
        </RView>
      );
    }

    return (
      <EmptyTabState
        title={
          activeTab === 'drops'
            ? 'No Drops Yet'
            : activeTab === 'highlights'
              ? 'No Highlights Yet'
              : 'No Saved Drops'
        }
        subtitle={
          activeTab === 'drops'
            ? 'Drop your first voice moment to light up your profile.'
            : activeTab === 'saved'
              ? 'Save drops you love to find them quickly later.'
              : 'Highlights appear once your drops start getting traction.'
        }
        iconName={activeTab === 'drops' ? 'microphone' : activeTab === 'saved' ? 'saved' : 'audio-wave'}
        showStrike={activeTab === 'drops'}
        styles={styles}
      />
    );
  }, [activeTab, activeTabState.items.length, activeTabState.loading, canViewContent, isOwnProfile, styles]);

  const handleTabEndReached = useCallback(() => {
    if (!canViewContent && !isOwnProfile) {
      return;
    }
    if (!activeTabState.cursor || activeTabState.loading) {
      return;
    }
    loadTab(activeTab);
  }, [
    activeTab,
    activeTabState.cursor,
    activeTabState.loading,
    canViewContent,
    isOwnProfile,
    loadTab,
  ]);

  const handleProfileRefresh = useCallback(async () => {
    if (profileRefreshing || !targetUsername) {
      return;
    }

    setProfileRefreshing(true);
    try {
      await Promise.all([
        loadProfile({
          withLoader: false,
          showError: true,
          force: true,
        }),
        loadActivityMap({
          withLoader: false,
          force: true,
        }),
        loadTab(activeTab, {
          reset: true,
          force: true,
        }),
      ]);
    } finally {
      if (isMountedRef.current) {
        setProfileRefreshing(false);
      }
    }
  }, [
    activeTab,
    loadActivityMap,
    loadProfile,
    loadTab,
    profileRefreshing,
    targetUsername,
  ]);

  const tabListFooterComponent = useMemo(() => {
    return (
      <>
        <RView mt="lg" mb="sm" center>
          <RText type="T5" color="textLow" style={styles.joinedText}>
            Joined {formatJoinedDate(profile?.joined_at)}
          </RText>
        </RView>
      </>
    );
  }, [profile?.joined_at, styles.joinedText]);

  return (
    <RView flex1 style={styles.profileScreenBg}>
      <RGradient
        preset="app.screenBackground"
        style={StyleSheet.absoluteFill}
      />
      <RScreen flex1>
        <RHeader
          title={isOwnProfile ? 'Your profile' : 'Profile'}
          disableNavBack={isOwnProfile}
          alignTitleLeft
          rightIcon={
            isOwnProfile ? (
              <RIcon name="settings" size={22} color="iconHigh" />
            ) : (
              <RText type="T2">•••</RText>
            )
          }
          onRightIconPress={isOwnProfile ? () => navigation.navigate(APP_ROUTES.SETTINGS) : handleMoreOptions}
        />

        {profileLoading ? (
          <RView flex1 center>
            <ActivityIndicator />
            <RText type="T4" color="textLow" style={styles.loadingText}>
              Loading profile...
            </RText>
          </RView>
        ) : (
          <FlatList
            ref={profileListRef}
            data={canViewContent || isOwnProfile ? activeTabItems : []}
            keyExtractor={tabItemKeyExtractor}
            renderItem={renderTabItem}
            maintainVisibleContentPosition={PROFILE_VISIBLE_CONTENT_CONFIG}
            numColumns={1}
            initialNumToRender={3}
            maxToRenderPerBatch={3}
            updateCellsBatchingPeriod={48}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
            onEndReached={handleTabEndReached}
            onEndReachedThreshold={0.55}
            refreshControl={(
              <RefreshControl
                refreshing={profileRefreshing}
                onRefresh={handleProfileRefresh}
                tintColor={colors?.primary || '#4DA6FF'}
                colors={[colors?.primary || '#4DA6FF']}
                progressBackgroundColor={
                  colors?.surfacePanel || colors?.bgCard || '#0F1526'
                }
              />
            )}
            contentContainerStyle={styles.profileListContent}
            ListHeaderComponent={(
              <RView px="lg">
                <RView row itemsCenter mt="xl" style={styles.identityRow}>
                  <RView style={styles.avatarRing}>
                    {profile?.avatar_url ? (
                      <RAvatar
                        uri={profile.avatar_url}
                        type="A4"
                        style={styles.profileAvatar}
                      />
                    ) : (
                      <RView style={styles.emojiAvatarFallback}>
                        <RText style={styles.emojiText}>{profile?.emoji || '🫧'}</RText>
                      </RView>
                    )}
                  </RView>
                  <RView flex1 style={styles.identityTextBlock}>
                    <RText type="T1" style={styles.profileNameText} numberOfLines={1}>
                      {profile?.display_name || profile?.username || 'Unknown'}
                    </RText>
                    <RText type="T4" color="textLow" style={styles.bioText} numberOfLines={2}>
                      {(profile?.bio || '').trim() || `@${profile?.username || ''}`}
                    </RText>
                  </RView>
                </RView>

                <RView row between mt="lg" px="sm" style={styles.statsRow}>
                  {profileStatsItems.map((statItem) => (
                    <RView key={statItem.key} center flex1 style={styles.statCell}>
                      <RView row itemsCenter gap={4}>
                        <RIcon name={statItem.icon} size={13} color={statItem.iconColor} />
                        <RText type="Stat" style={styles.metricValue}>{statItem.value}</RText>
                      </RView>
                      <RText type="T6" color="textDim" style={styles.metricLabel}>
                        {statItem.label}
                      </RText>
                    </RView>
                  ))}
                </RView>

                <RView row gap="sm" mt="md">
                  {isOwnProfile || !isFollowing ? (
                    <RTouch onPress={handlePrimaryProfileAction} style={styles.actionButtonWrapper} flex1>
                      <RGradient
                        preset="cta.primary"
                        direction="horizontal"
                        style={styles.primaryActionGradient}
                      >
                        <RView center style={styles.primaryActionInner}>
                          <RText type="T4" color="textInverse" weight="semibold">
                            {isOwnProfile ? 'Edit Profile' : 'Follow'}
                          </RText>
                        </RView>
                      </RGradient>
                    </RTouch>
                  ) : (
                    <RTouch onPress={handlePrimaryProfileAction} style={styles.actionButtonWrapper} flex1>
                      <RView center style={styles.secondaryActionButton}>
                        <RText type="T4" color="textSecondary" weight="semibold">
                          Following
                        </RText>
                      </RView>
                    </RTouch>
                  )}

                  <RTouch onPress={handleShareProfile} style={styles.actionButtonWrapper} flex1>
                    <RView center style={styles.secondaryActionButton}>
                      <RText type="T4" color="textSecondary" weight="semibold">
                        Share Profile
                      </RText>
                    </RView>
                  </RTouch>
                </RView>

                {showActivitySection ? (
                  <>
                    <RText type="T5" style={[styles.sectionTitle, styles.activityTitle]}>
                      ACTIVITY
                    </RText>
                    <RView mt="sm" br={16} overflow="hidden" style={styles.activityMapCard} h={170}>
                      {screenIsFocused ? <MapView
                        ref={miniMapRef}
                        style={StyleSheet.absoluteFill}
                        provider={shouldUseGoogleMapsProvider() ? PROVIDER_GOOGLE : undefined}
                        initialRegion={miniMapRegion}
                        onMapReady={() => {
                          if (isMountedRef.current) {
                            setMiniMapReady(true);
                          }
                        }}
                        onLayout={(event) => {
                          if (!isMountedRef.current) {
                            return;
                          }
                          const { width, height } = event?.nativeEvent?.layout || {};
                          if (!width || !height) {
                            return;
                          }
                          setMiniMapSize((current) => (
                            current.width === width && current.height === height
                              ? current
                              : { width, height }
                          ));
                        }}
                        scrollEnabled={false}
                        zoomEnabled={false}
                        pitchEnabled={false}
                        rotateEnabled={false}
                        userInterfaceStyle="dark"
                        customMapStyle={VOICE_DROP_GOOGLE_DARK_STYLE}
                      >
                        {activityHotspots.map((hotspot) => (
                          <React.Fragment key={hotspot.id}>
                            <Circle
                              center={{ latitude: hotspot.latitude, longitude: hotspot.longitude }}
                              radius={hotspot.radius}
                              strokeColor={colors?.mapOverlayStroke || 'rgba(90,46,213,0.76)'}
                              strokeWidth={1.5}
                              fillColor={colors?.mapOverlayFill || 'rgba(90,46,213,0.24)'}
                            />
                            <Marker
                              coordinate={{ latitude: hotspot.latitude, longitude: hotspot.longitude }}
                              anchor={{ x: 0.5, y: 0.5 }}
                              tracksViewChanges={false}
                            >
                              <View style={styles.activityMapMarker} />
                            </Marker>
                          </React.Fragment>
                        ))}
                      </MapView> : <RView flex1 bg="surfacePanel" />}

                      {activityLoading ? (
                        <RView flex1 center style={styles.activityOverlay}>
                          <ActivityIndicator />
                        </RView>
                      ) : null}
                      {!activityLoading && activityHotspots.length === 0 ? (
                        <RView flex1 center px="md" style={styles.activityOverlay}>
                          <RText type="T3_M" center style={styles.activityOverlayTitle}>
                            No nearby activity
                          </RText>
                          <RText type="T5" color="textLow" center style={styles.activityOverlaySubtitle}>
                            Drops exist, but there are no nearby activity radiuses yet.
                          </RText>
                        </RView>
                      ) : null}
                    </RView>
                  </>
                ) : null}

                <RText type="T5" style={styles.sectionTitle}>
                  {activeSectionTitle}
                </RText>

                <RView row mt="sm" style={styles.tabsContainer}>
                  {visibleTabs.map((tab) => {
                    const isActive = activeTab === tab.key;
                    return (
                      <RTouch
                        key={tab.key}
                        onPress={() => setActiveTab(tab.key)}
                        style={[styles.tabButton, isActive ? styles.activeTabButton : null]}
                      >
                        <RText
                          type="T4"
                          color={isActive ? "stateActive" : "textDim"}
                          style={styles.tabText}
                        >
                          {tab.label}
                        </RText>
                      </RTouch>
                    );
                  })}
                </RView>
              </RView>
            )}
            ListEmptyComponent={tabListEmptyComponent}
            ListFooterComponent={tabListFooterComponent}
          />
        )}

        {!isOwnProfile && (
          <SafetyActionSheet
            ref={profileSafetySheetRef}
            appName={appName}
            optionTitle="Profile Options"
            username={targetUsername}
            reportTitle={`Report @${targetUsername}`}
            reportReasonOptions={PROFILE_REPORT_REASON_OPTIONS}
            isMuted={Boolean(viewer?.is_muted)}
            isBlocked={Boolean(viewer?.is_blocked)}
            showShareOption
            shareLabel="Share Profile"
            onDismiss={handleProfileSafetyDismiss}
            onShare={handleShareProfile}
            onSubmitReport={handleSubmitProfileUserReport}
            onToggleMute={handleProfileMuteToggle}
            onToggleBlock={handleProfileBlockToggle}
          />
        )}
        <SafetyActionSheet
          ref={dropSafetySheetRef}
          appName={appName}
          optionTitle="Drop Options"
          username={activeDropOwnerUsername || ''}
          reportTitle="Report Drop"
          reportReasonOptions={PROFILE_REPORT_REASON_OPTIONS}
          isMuted={Boolean(activeDropOwnerSafetySnapshot.isMuted)}
          isBlocked={Boolean(activeDropOwnerSafetySnapshot.isBlocked)}
          showReportOption={!activeDropIsOwn}
          showMuteOption={!activeDropIsOwn}
          showBlockOption={!activeDropIsOwn}
          showHideOption={!activeDropIsOwn}
          showDeleteOption={activeDropIsOwn}
          onDismiss={handleDropSafetyDismiss}
          onSubmitReport={handleDropReportSubmit}
          onToggleMute={handleDropMuteToggle}
          onToggleBlock={handleDropBlockToggle}
          onHide={handleDropHide}
          onDelete={handleDropDelete}
        />
      </RScreen>
    </RView>
  );
};

const createStyles = (colors = {}) =>
  StyleSheet.create({
    loadingText: {
      marginTop: 10,
    },
    profileListContent: {
      paddingBottom: 96,
    },
    profileScreenBg: {
      backgroundColor: colors.bgMain || '#0A0E1A',
    },
    avatarRing: {
      width: 104,
      height: 104,
      borderRadius: 52,
      borderWidth: 2,
      borderColor: colors.borderAccent || colors.primary || '#4DA6FF',
      backgroundColor: colors.surfaceElevated || colors.bgElevated || 'rgba(9,14,37,0.95)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    profileAvatar: {
      width: 94,
      height: 94,
      borderRadius: 47,
    },
    emojiAvatarFallback: {
      width: 92,
      height: 92,
      borderRadius: 46,
      backgroundColor: colors.surfacePanel || colors.bgSecondary || 'rgba(7,10,28,0.76)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    emojiText: {
      fontSize: 46,
      lineHeight: 52,
    },
    profileNameText: {
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    identityRow: {
      alignItems: 'center',
    },
    identityTextBlock: {
      marginLeft: 12,
      minWidth: 0,
    },
    statsRow: {
      borderRadius: 14,
      backgroundColor: colors.feedCardBg || colors.bgCard || '#0F1526',
      borderWidth: 1,
      borderColor: colors.borderSubtle || colors.strokeLow || 'rgba(90,48,173,0.10)',
      paddingVertical: 12,
    },
    statCell: {
      minWidth: 0,
    },
    metricValue: {
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    bioText: {
      marginTop: 4,
      lineHeight: 16,
    },
    metricLabel: {
      fontSize: 10,
      letterSpacing: 0.7,
      marginTop: 4,
    },
    actionButtonWrapper: {
      minWidth: 0,
    },
    primaryActionGradient: {
      borderRadius: 16,
    },
    primaryActionInner: {
      minHeight: 40,
      borderRadius: 16,
    },
    secondaryActionButton: {
      minHeight: 40,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.buttonSecondaryBorder || colors.borderAccent || '#4DA6FF',
      backgroundColor: colors.buttonSecondaryBg || 'transparent',
    },
    sectionTitle: {
      marginTop: 20,
      letterSpacing: 2.3,
      color: colors.textDim || colors.textMuted || '#8A93A8',
    },
    tabsContainer: {
      backgroundColor: colors.feedCardBg || colors.bgCard || '#0F1526',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderSubtle || colors.strokeLow || 'rgba(90,48,173,0.10)',
      paddingTop: 4,
      paddingHorizontal: 4,
      paddingBottom: 0,
    },
    tabButton: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 0,
      minHeight: 32,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    activeTabButton: {
      borderBottomColor: colors.stateActive || colors.primary || '#4DA6FF',
    },
    tabText: {
      letterSpacing: 0.5,
    },
    profileDropRow: {
      width: '100%',
    },
    profileDropActionsRow: {
      justifyContent: 'flex-end',
    },
    badgeText: {
      letterSpacing: 1,
      marginRight: 2,
    },
    actionChipText: {
      letterSpacing: 1.2,
    },
    activityTitle: {
      marginTop: 22,
    },
    activityMapCard: {
      backgroundColor: colors.surfacePanel || colors.bgSecondary || 'rgba(7,10,28,0.76)',
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
    },
    activityOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.bgOverlaySoft || 'rgba(4,8,20,0.28)',
    },
    activityOverlayTitle: {
      letterSpacing: 0.4,
    },
    activityOverlaySubtitle: {
      marginTop: 4,
      letterSpacing: 0.2,
    },
    joinedText: {
      letterSpacing: 1,
    },
    emptyStateIconBubble: {
      width: 46,
      height: 46,
      borderRadius: 23,
      marginBottom: 6,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(255,255,255,0.16)',
      backgroundColor: colors.bgElevated || 'rgba(255,255,255,0.05)',
      position: 'relative',
      overflow: 'hidden',
    },
    emptyStateStrike: {
      position: 'absolute',
      width: 30,
      height: 1.8,
      borderRadius: 1,
      //backgroundColor: colors.error || '#FF4D5E',
      transform: [{ rotate: '-42deg' }],
    },
    activityMapMarker: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.mapMarker || '#4DA6FF',
      borderWidth: 1,
      borderColor: colors.mapMarkerBorder || 'rgba(255,255,255,0.8)',
    },
  });

export default ProfileScreen;
