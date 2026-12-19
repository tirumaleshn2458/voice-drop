import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  findNodeHandle,
  Keyboard,
  LayoutAnimation,
  Platform,
  StatusBar,
  StyleSheet,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';

import { RView } from '../../RivalarcUI/components/RView';
import { RText } from '../../RivalarcUI/components/RText';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RGradient } from '../../RivalarcUI/components/RGradient';
import {
  CompactVoiceDropCard,
  VoiceDropCard,
} from '../../RivalarcUI/features/feed/audioDrop';
import { SafetyActionSheet } from '../../RivalarcUI/features/safety/SafetyActionSheet';
import { useTheme } from '../../customStyles/main';
import { APP_ROUTES } from '../../navigation/routes';
import { useAuthStore } from '../../store/authStore';
import { useNotificationStore } from '../../store/notificationStore';
import { useSettingsStore } from '../../store/settingsStore';
import { APP_CONFIG } from '../../config';
import { appLogger } from '../../utils/logger';
import { sanitizeDebugUrl } from '../../utils/audioFormat';
import { showErrorToast } from '../../utils/toast';
import {
  audioPlayback,
  selectPlaybackProgress,
  useAudioPlaybackStore,
} from '../../services/audio/audioPlayback';
import {
  deleteDrop as deleteDropAction,
  incrementDropListen,
  fetchTopDropReactions,
  hideDrop as hideDropAction,
  likeDrop,
  reactToDrop,
  removeDropReaction,
  reportDrop as reportDropAction,
  unlikeDrop,
} from '../../services/engagement/engagementApi';
import {
  blockUser,
  muteUser,
  saveDrop,
  unblockUser,
  unmuteUser,
  unsaveDrop,
} from '../../services/profile/profileApi';
import { HomeMapHero, MapSnapshotPreview } from './map/MapSnapshotPreview';
import {
  useDropDiscovery,
  NEARBY_DISCOVERY_RADIUS_METERS,
} from './hooks/useDropDiscovery';
import { useLiveLocation } from './hooks/useLiveLocation';
import { CREATE_FLOW_STATE } from './hooks/useVoiceDropCreateFlow';
import { useRecordingSheetStore } from '../../features/recording/recordingSheetStore';
import {
  FEED_CAROUSEL_CONFIG,
  createFeedCarouselMetrics,
} from './carouselConfig';
import { resolveHomeMapHeroHeight } from './utils/homeLayout';

import { CreateFlowPanel } from '../create/core';

const LISTEN_DEDUPE_WINDOW_MS = Math.max(
  1000,
  Number(APP_CONFIG?.behavior?.listenDedupeWindowMs || 30 * 1000)
);
const STREAM_PROBE_TIMEOUT_MS = Math.max(
  1000,
  Number(APP_CONFIG?.behavior?.streamProbeTimeoutMs || 8000)
);
const STREAM_PROBE_DEDUPE_WINDOW_MS = Math.max(
  1000,
  Number(APP_CONFIG?.behavior?.streamProbeDedupeWindowMs || 15000)
);
const PREPLAY_STREAM_PROBE_ENABLED = Boolean(APP_CONFIG?.behavior?.enablePreplayStreamProbe);
const FEED_DEDUPE_TTL_MS = Math.max(
  1000,
  Number(APP_CONFIG?.behavior?.feedDedupeTtlMs || 180000),
);
const FEED_DEDUPE_MAX_ENTRIES = Math.max(
  25,
  Number(APP_CONFIG?.behavior?.feedDedupeMaxEntries || 250),
);
const MINOR_RADIUS_CHANGE_PERCENT = 0.2;
const MINOR_RADIUS_CHANGE_METERS = 150;
const FEED_VISIBLE_CONTENT_CONFIG = Object.freeze({
  minIndexForVisible: 0,
  autoscrollToTopThreshold: 80,
});
const NOOP = () => {};
const ASYNC_NOOP = async () => {};
const MAJOR_RADIUS_CHANGE_PERCENT = 0.35;
const MAJOR_RADIUS_CHANGE_METERS = 300;
const FEED_VERBOSE_LOGS_ENABLED = Boolean(APP_CONFIG?.behavior?.enableVerboseFeedLogs);
const devLog = (...args) => {
  if (__DEV__ && FEED_VERBOSE_LOGS_ENABLED) {
    console.log(...args);
  }
};

const classifyRadiusChange = (previousRadius, nextRadius) => {
  const previous = Number(previousRadius || 0);
  const next = Number(nextRadius || 0);
  if (!Number.isFinite(previous) || !Number.isFinite(next) || previous <= 0 || next <= 0) {
    return 'minor';
  }

  const absoluteDelta = Math.abs(next - previous);
  const ratioDelta = absoluteDelta / previous;
  if (absoluteDelta >= MAJOR_RADIUS_CHANGE_METERS || ratioDelta >= MAJOR_RADIUS_CHANGE_PERCENT) {
    return 'major';
  }
  if (absoluteDelta <= MINOR_RADIUS_CHANGE_METERS || ratioDelta <= MINOR_RADIUS_CHANGE_PERCENT) {
    return 'minor';
  }
  return 'moderate';
};

const pruneTimestampMap = (mapInstance, nowMs, ttlMs, maxEntries) => {
  if (!(mapInstance instanceof Map)) {
    return;
  }

  const expireBeforeMs = nowMs - Math.max(1, Number(ttlMs || 0));
  for (const [key, timestampMs] of mapInstance.entries()) {
    const normalizedTimestampMs = Number(timestampMs || 0);
    if (!Number.isFinite(normalizedTimestampMs) || normalizedTimestampMs < expireBeforeMs) {
      mapInstance.delete(key);
    }
  }

  const normalizedMaxEntries = Math.max(1, Number(maxEntries || 0));
  while (mapInstance.size > normalizedMaxEntries) {
    const oldestKey = mapInstance.keys().next().value;
    if (typeof oldestKey === 'undefined') {
      break;
    }
    mapInstance.delete(oldestKey);
  }
};
const APP_BRAND_NAME = `${APP_CONFIG?.branding?.appName || 'Voice Drop'}`;
const APP_BRAND_NAME_UPPER = APP_BRAND_NAME.toUpperCase();
const DROP_REPORT_REASON_OPTIONS = [
  { value: 'Harassment', icon: 'user-remove', iconColor: 'error' },
  { value: 'Spam', icon: 'mail', iconColor: 'warning' },
  { value: 'Impersonation', icon: 'users', iconColor: 'warning' },
  { value: 'Hate Speech', icon: 'info-circle', iconColor: 'error' },
  { value: 'Inappropriate Content', icon: 'document', iconColor: 'warning' },
  { value: 'Threats / Safety Concern', icon: 'shield-check', iconColor: 'error' },
  { value: 'Other', icon: 'info-circle', iconColor: 'iconHigh' },
];

const getDropId = (item, index) => {
  return item?._id ? `${item._id}` : `drop-${index}`;
};

const normalizeUsername = (value) => {
  return `${value || ''}`.trim().toLowerCase();
};

const normalizeTopReactions = (value) => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') {
        return null;
      }
      const emoji = `${entry?.emoji || ''}`.trim();
      const count = Number(entry?.count || 0);
      if (!emoji) {
        return null;
      }
      return {
        emoji,
        count: Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return a.emoji.localeCompare(b.emoji);
    })
    .slice(0, 5);
};

const HorizontalInfoCard = ({ text, cardWidth, cardGap }) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const infoCardShadowStyle = useMemo(
    () => ({
      shadowColor: colors?.shadow || '#0A0E1A',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.28,
      shadowRadius: 14,
      elevation: 7,
    }),
    [colors?.shadow],
  );

  return (
    <RView
      px={16}
      py={12}
      br={16}
      bw={1}
      bc="borderMedium"
      bg="surfaceElevated"
      center
      w={cardWidth}
      mx={Math.round(cardGap / 2)}
      style={infoCardShadowStyle}
    >
      <RText type="T6" color="textSecondary">
        {text}
      </RText>
    </RView>
  );
};

const FeedListSkeleton = ({ cardWidth, styles }) => (
  <RView itemsCenter>
    {[0, 1].map((index) => (
      <RView key={`feed-skeleton-${index}`} w={cardWidth} style={styles.feedSkeletonCard}>
        <RView row itemsCenter>
          <RView style={styles.feedSkeletonAvatar} />
          <RView flex1 style={styles.feedSkeletonIdentity}>
            <RView style={styles.feedSkeletonName} />
            <RView style={styles.feedSkeletonMeta} />
          </RView>
          <RView style={styles.feedSkeletonMenu} />
        </RView>
        <RView style={styles.feedSkeletonCaption} />
        <RView row itemsEnd style={styles.feedSkeletonWave}>
          {[14, 24, 18, 32, 20, 28, 16, 26, 19, 30, 15, 23].map((height, barIndex) => (
            <RView
              key={`feed-skeleton-wave-${index}-${barIndex}`}
              h={height}
              style={styles.feedSkeletonWaveBar}
            />
          ))}
        </RView>
        <RView row between style={styles.feedSkeletonActions}>
          <RView style={styles.feedSkeletonAction} />
          <RView style={styles.feedSkeletonAction} />
          <RView style={styles.feedSkeletonAction} />
        </RView>
      </RView>
    ))}
  </RView>
);

const ExpandedFeedDrop = memo(({
  item,
  index,
  dropId,
  isPlaying,
  isLoading,
  cardWidth,
  captionAutoScrollEnabled,
  onPressPlay,
  onPressUser,
  onPressLike,
  onPressReact,
  onPressReactionPickerOpen,
  onPressSave,
  onPressMore,
  likePending,
  reactionPending,
  savePending,
  morePending,
}) => {
  // This is intentionally the only feed-row playback subscription. Compact
  // rows own no waveform canvas and receive no progress updates.
  const progress = useAudioPlaybackStore((state) => (
    state.ownerId === `voice-drop:${dropId}`
      ? selectPlaybackProgress(state)
      : 0
  ));

  return (
    <VoiceDropCard
      item={item}
      index={index}
      cardWidth={cardWidth}
      isFocused
      isPlaying={isPlaying}
      isLoading={isLoading}
      progress={progress}
      captionAutoScrollEnabled={captionAutoScrollEnabled}
      onPressPlay={onPressPlay}
      onPressUser={onPressUser}
      onPressLike={onPressLike}
      onPressReact={onPressReact}
      onPressReactionPickerOpen={onPressReactionPickerOpen}
      onPressSave={onPressSave}
      onPressMore={onPressMore}
      likePending={likePending}
      reactionPending={reactionPending}
      savePending={savePending}
      morePending={morePending}
    />
  );
});

ExpandedFeedDrop.displayName = 'ExpandedFeedDrop';

const areFeedDropListItemPropsEqual = (previous, next) => (
  previous.item === next.item &&
  previous.dropId === next.dropId &&
  previous.isExpanded === next.isExpanded &&
  previous.isPlaying === next.isPlaying &&
  previous.isLoading === next.isLoading &&
  previous.animatedStyle?.width === next.animatedStyle?.width &&
  previous.styles === next.styles &&
  previous.cardWidth === next.cardWidth &&
  previous.captionAutoScrollEnabled === next.captionAutoScrollEnabled &&
  previous.ownerSafetySnapshot?.ownerUsername === next.ownerSafetySnapshot?.ownerUsername &&
  previous.ownerSafetySnapshot?.isMuted === next.ownerSafetySnapshot?.isMuted &&
  previous.ownerSafetySnapshot?.isBlocked === next.ownerSafetySnapshot?.isBlocked &&
  previous.onPressPlay === next.onPressPlay &&
  previous.onPressUser === next.onPressUser &&
  previous.onPressLike === next.onPressLike &&
  previous.onPressReact === next.onPressReact &&
  previous.onPressReactionPickerOpen === next.onPressReactionPickerOpen &&
  previous.onPressSave === next.onPressSave &&
  previous.onReportDrop === next.onReportDrop &&
  previous.onToggleMute === next.onToggleMute &&
  previous.onToggleBlock === next.onToggleBlock &&
  previous.onHideDrop === next.onHideDrop &&
  previous.onDeleteDrop === next.onDeleteDrop &&
  previous.isOwnDrop === next.isOwnDrop &&
  previous.likePending === next.likePending &&
  previous.reactionPending === next.reactionPending &&
  previous.savePending === next.savePending
);

const FeedDropListItem = memo(({
  item,
  index,
  dropId,
  isExpanded,
  isPlaying,
  isLoading,
  animatedStyle,
  styles,
  cardWidth,
  captionAutoScrollEnabled,
  ownerSafetySnapshot,
  onPressPlay,
  onPressUser,
  onPressLike,
  onPressReact,
  onPressReactionPickerOpen,
  onPressSave,
  onReportDrop,
  onToggleMute,
  onToggleBlock,
  onHideDrop,
  onDeleteDrop,
  isOwnDrop = false,
  likePending,
  reactionPending,
  savePending,
}) => {
  const postDismissTaskRef = useRef(null);
  const [morePending, setMorePending] = useState(false);
  const bottomSheetRef = useRef(null);
  const handleCompactPlay = useCallback(() => {
    onPressPlay(item, index);
  }, [index, item, onPressPlay]);

  const handleSheetDismiss = useCallback(() => {
    setMorePending(false);
    const postDismissTask = postDismissTaskRef.current;
    postDismissTaskRef.current = null;
    if (typeof postDismissTask === 'function') {
      postDismissTask();
    }
  }, []);

  const handleMorePress = useCallback(() => {
    setMorePending(true);
  }, []);

  useEffect(() => {
    if (!morePending) {
      return;
    }
    const frameId = requestAnimationFrame(() => {
      bottomSheetRef.current?.open?.();
    });
    return () => cancelAnimationFrame(frameId);
  }, [morePending]);

  useEffect(() => {
    if (!isExpanded && morePending) {
      postDismissTaskRef.current = null;
      setMorePending(false);
    }
  }, [isExpanded, morePending]);

  const handleReportSubmit = useCallback(async ({ reason, notes }) => {
    await onReportDrop(item, { reason, notes });
  }, [item, onReportDrop]);

  const handleMuteToggle = useCallback(async () => {
    const result = await onToggleMute(item);
    postDismissTaskRef.current = result?.postDismissTask || null;
    return { nextMuted: result?.nextMuted };
  }, [item, onToggleMute]);

  const handleBlockToggle = useCallback(async () => {
    const result = await onToggleBlock(item);
    postDismissTaskRef.current = result?.postDismissTask || null;
    return { nextBlocked: result?.nextBlocked };
  }, [item, onToggleBlock]);

  const handleHide = useCallback(async () => {
    const result = await onHideDrop(item);
    postDismissTaskRef.current = result?.postDismissTask || null;
  }, [item, onHideDrop]);

  const handleDelete = useCallback(async () => {
    const result = await onDeleteDrop(item);
    postDismissTaskRef.current = result?.postDismissTask || null;
  }, [item, onDeleteDrop]);

  return (
    <Animated.View
      style={[
        styles.feedItemWrap,
        isExpanded ? styles.feedItemFocused : styles.feedItemUnfocused,
        animatedStyle,
      ]}
    >
      {isExpanded ? (
        <ExpandedFeedDrop
          item={item}
          index={index}
          dropId={dropId}
          cardWidth={cardWidth}
          isPlaying={isPlaying}
          isLoading={isLoading}
          captionAutoScrollEnabled={captionAutoScrollEnabled}
          onPressPlay={onPressPlay}
          onPressUser={onPressUser}
          onPressLike={onPressLike}
          onPressReact={onPressReact}
          onPressReactionPickerOpen={onPressReactionPickerOpen}
          onPressSave={onPressSave}
          onPressMore={handleMorePress}
          likePending={likePending}
          reactionPending={reactionPending}
          savePending={savePending}
          morePending={morePending}
        />
      ) : (
        <CompactVoiceDropCard
          item={item}
          cardWidth={cardWidth}
          isLoading={isLoading}
          isPlaying={isPlaying}
          onPressPlay={handleCompactPlay}
          onPressUser={onPressUser}
        />
      )}
      {isExpanded && morePending ? <SafetyActionSheet
        ref={bottomSheetRef}
        appName={APP_BRAND_NAME}
        optionTitle="Drop Options"
        username={ownerSafetySnapshot.ownerUsername}
        reportTitle="Report Drop"
        reportReasonOptions={DROP_REPORT_REASON_OPTIONS}
        isMuted={ownerSafetySnapshot.isMuted}
        isBlocked={ownerSafetySnapshot.isBlocked}
        showReportOption={!isOwnDrop}
        showMuteOption={!isOwnDrop}
        showBlockOption={!isOwnDrop}
        showHideOption={!isOwnDrop}
        showDeleteOption={isOwnDrop}
        onDismiss={handleSheetDismiss}
        onSubmitReport={handleReportSubmit}
        onToggleMute={handleMuteToggle}
        onToggleBlock={handleBlockToggle}
        onHide={handleHide}
        onDelete={handleDelete}
      /> : null}
    </Animated.View>
  );
}, areFeedDropListItemPropsEqual);

FeedDropListItem.displayName = 'FeedDropListItem';

export default function HomeScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const isExploreMode = Boolean(route?.params?.exploreMode);
  const isScreenFocused = useIsFocused();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const colors = theme?.themeColors;
  const gradients = theme?.themeGradients;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const session = useAuthStore(state => state.session);
  const currentUsername = normalizeUsername(session?.username || '');
  const hasNewNotifications = useNotificationStore((state) => state.hasNewSinceLastOpen);
  const settings = useSettingsStore(state => state.settings);
  const homeMapConfig = APP_CONFIG?.homeMap || {};
  const homeMapMode = homeMapConfig?.mode === 'scrollable_map'
    ? 'scrollable_map'
    : 'sticky_snapshot';
  const usesStickyHomeSnapshot = homeMapMode === 'sticky_snapshot';

  const exploreRadiusMeters = Math.max(
    100,
    Number(settings?.location?.explore_radius_meters || NEARBY_DISCOVERY_RADIUS_METERS),
  );
  const distanceUnit = settings?.location?.distance_unit || 'mi';
  const dataSaverEnabled = Boolean(settings?.storage?.data_saver);
  const preloadOnWifiEnabled = Boolean(settings?.storage?.preload_on_wifi);
  const autoCenterMapOnOpen = settings?.location?.auto_center_map !== false;
  const locationAccessEnabled = settings?.location?.location_access !== false;
  const locationPrecision = settings?.location?.precision === 'approximate' ? 'approximate' : 'precise';
  const reduceMotionEnabled = Boolean(settings?.appearance?.reduce_motion);
  const feedPagingEnabled = settings?.appearance?.feed_paging_enabled !== false &&
    FEED_CAROUSEL_CONFIG.pagingEnabled !== false;
  const captionAutoScrollEnabled = settings?.appearance?.caption_auto_scroll !== false;
  const {
    location,
    loading: locationLoading,
    error: locationError,
    resolveFeedStartLocation,
    resolveRefreshLocation,
    resolveRecenterLocation,
  } = useLiveLocation({
    enabled: locationAccessEnabled,
    precision: locationPrecision,
  });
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
  const feedFocusAnim = useRef(new Animated.Value(0)).current;
  const createOverlayAnim = useRef(new Animated.Value(0)).current;
  const listRef = useRef(null);
  const mapRef = useRef(null);
  const dragReleaseTimeoutRef = useRef(null);
  const [appState, setAppState] = useState(AppState.currentState);
  const isAppActive = appState === 'active';
  const [snapshotRefreshToken, setSnapshotRefreshToken] = useState(0);
  const [snapshotRefreshBusy, setSnapshotRefreshBusy] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  const {
    hotspots,
    hotspotsLoading,
    hotspotsError,
    fetchDropHotspots,
    feedDrops,
    nearbyTotalCount,
    nearbyLoading,
    nearbyLoadingMore,
    nearbyUploadProcessing,
    nearbyError,
    fetchInitialNearbyDrops,
    refreshNearbyDrops,
    applyNearbyRadius,
    loadMoreNearbyDrops,
    hasMoreNearby,
    prependOptimisticDrop,
    removeDropById,
    removeDropsByUsername,
    setDropEngagement,
  } = useDropDiscovery({
    location,
    radiusMeters: exploreRadiusMeters,
    distanceUnit,
    dataSaver: dataSaverEnabled,
    preloadOnWifi: preloadOnWifiEnabled,
  });

  // Recording is owned by the one app-level bottom sheet. Keeping Home free of
  // recorder/player listeners prevents duplicated audio sessions and timers.
  const createState = CREATE_FLOW_STATE.IDLE;
  const title = '';
  const setTitle = NOOP;
  const statusMessage = '';
  const clearStatusMessage = NOOP;
  const recordingDurationMs = 0;
  const previewDurationMs = 0;
  const previewPositionMs = 0;
  const isPreviewPlaying = false;
  const uploadProcessing = false;
  const liveWaveform = [];
  const liveFrameIntervalMs = 0;
  const waveformPeaks = [];
  const startRecordingSession = ASYNC_NOOP;
  const stopRecordingSession = ASYNC_NOOP;
  const cancelCreateFlow = ASYNC_NOOP;
  const retakeRecording = ASYNC_NOOP;
  const togglePreviewPlayback = ASYNC_NOOP;
  const beginPreviewSeek = NOOP;
  const updatePreviewSeek = NOOP;
  const commitPreviewSeek = ASYNC_NOOP;
  const uploadRecordedDrop = ASYNC_NOOP;
  const publishRevision = useRecordingSheetStore((state) => state.publishRevision);
  const publishedDrop = useRecordingSheetStore((state) => state.publishedDrop);
  const handledPublishRevisionRef = useRef(0);

  useEffect(() => {
    if (
      !publishRevision ||
      handledPublishRevisionRef.current === publishRevision ||
      !publishedDrop
    ) {
      return;
    }
    handledPublishRevisionRef.current = publishRevision;
    prependOptimisticDrop(publishedDrop);
    const frameId = requestAnimationFrame(() => {
      listRef.current?.scrollToIndex?.({
        index: 0,
        animated: true,
        viewPosition: 0,
      });
    });
    return () => cancelAnimationFrame(frameId);
  }, [prependOptimisticDrop, publishRevision, publishedDrop]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [playingDropId, setPlayingDropId] = useState(null);
  const [expandedDropId, setExpandedDropId] = useState(null);
  const globalPlaybackOwnerId = useAudioPlaybackStore((state) => state.ownerId);
  const globalPlaybackStatus = useAudioPlaybackStore((state) => state.status);
  const globalPlaybackError = useAudioPlaybackStore((state) => state.error);
  const [feedPanelHeight, setFeedPanelHeight] = useState(170);
  const [isFeedInteracting, setIsFeedInteracting] = useState(false);
  const [recenterPending, setRecenterPending] = useState(false);
  const [pendingLikeDropIds, setPendingLikeDropIds] = useState({});
  const [pendingSaveDropIds, setPendingSaveDropIds] = useState({});
  const [pendingReactionDropIds, setPendingReactionDropIds] = useState({});
  const [ownerSafetyState, setOwnerSafetyState] = useState({});
  const playingDropIdRef = useRef(null);
  const playbackRequestRef = useRef(0);
  const feedStartBootstrappedRef = useRef(false);
  const isMountedRef = useRef(true);
  const resolveFeedStartLocationRef = useRef(resolveFeedStartLocation);
  const fetchInitialNearbyDropsRef = useRef(fetchInitialNearbyDrops);
  const listenDedupRef = useRef(new Map());
  const pendingListenDropIdsRef = useRef(new Set());
  const streamProbeDedupRef = useRef(new Map());
  const pendingReactionFetchDropIdsRef = useRef(new Set());
  const previousExploreRadiusRef = useRef(exploreRadiusMeters);
  const radiusApplyDebounceRef = useRef(null);
  const hasHydratedRadiusRef = useRef(false);
  const lastVisibleBoundsRef = useRef(null);

  useEffect(() => {
    resolveFeedStartLocationRef.current = resolveFeedStartLocation;
  }, [resolveFeedStartLocation]);

  useEffect(() => {
    fetchInitialNearbyDropsRef.current = fetchInitialNearbyDrops;
  }, [fetchInitialNearbyDrops]);

  const carouselMetrics = useMemo(() => {
    return createFeedCarouselMetrics(windowWidth);
  }, [windowWidth]);
  // Profile feed rows use the screen width with `md` (16px) padding on both
  // sides. Keep Home cards on the same layout grid.
  const cardWidth = Math.max(1, Math.round(windowWidth - 32));
  const baseCardGap = carouselMetrics.cardGap;
  const showSidePeekCards = FEED_CAROUSEL_CONFIG.enableCardTransforms === false;
  const useNativePaging = feedPagingEnabled && !showSidePeekCards;
  const feedCardGap = showSidePeekCards
    ? Math.max(12, baseCardGap)
    : baseCardGap;
  const feedItemInterval = useNativePaging
    ? Math.max(1, Math.round(windowWidth))
    : cardWidth + feedCardGap;
  const feedListSidePadding = useNativePaging
    ? 0
    : Math.max(0, Math.round((windowWidth - feedItemInterval) / 2));
  const shouldAnimateFeedCards = false;

  const isCreatePanelVisible =
    createState === CREATE_FLOW_STATE.RECORDING ||
    createState === CREATE_FLOW_STATE.PREVIEW;
  const isUploadingDrop = createState === CREATE_FLOW_STATE.UPLOADING;

  const getDropEngagementSnapshot = useCallback((drop) => {
    const likes = Number(drop?.like_count ?? drop?.engagement?.likes ?? drop?.likes ?? 0);
    const listens = Number(drop?.engagement?.listens ?? drop?.listens_n ?? 0);
    const reactionCount = Number(drop?.reaction_count ?? 0);
    return {
      likes: Number.isFinite(likes) ? Math.max(0, Math.round(likes)) : 0,
      listens: Number.isFinite(listens) ? Math.max(0, Math.round(listens)) : 0,
      reactionCount: Number.isFinite(reactionCount) ? Math.max(0, Math.round(reactionCount)) : 0,
      isLiked: Boolean(drop?.user_liked ?? drop?.is_liked),
      isSaved: Boolean(drop?.user_saved ?? drop?.is_saved),
      userReaction: `${drop?.user_reaction || ''}`.trim() || null,
      topReactions: normalizeTopReactions(drop?.top_reactions),
    };
  }, []);

  const applyEngagementResponse = useCallback(
    (dropId, payload, fallback) => {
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
      const hasUserReaction = Object.prototype.hasOwnProperty.call(payload || {}, 'user_reaction');
      const hasTopReactions = Array.isArray(payload?.top_reactions) || Array.isArray(fallback?.topReactions);
      const topReactions = normalizeTopReactions(payload?.top_reactions ?? fallback?.topReactions);

      setDropEngagement(dropId, {
        likes: Number.isFinite(likes) ? Math.max(0, Math.round(likes)) : undefined,
        listens: Number.isFinite(listens) ? Math.max(0, Math.round(listens)) : undefined,
        reactionCount: Number.isFinite(reactionCount) ? Math.max(0, Math.round(reactionCount)) : undefined,
        ...(typeof isLiked === 'boolean' ? { isLiked } : {}),
        ...(typeof isSaved === 'boolean' ? { isSaved } : {}),
        ...(hasUserReaction ? { userReaction: payload?.user_reaction || null } : {}),
        ...(hasTopReactions ? { topReactions } : {}),
      });
    },
    [setDropEngagement]
  );

  const getDropOwnerUsername = useCallback((drop) => {
    return normalizeUsername(drop?.user?.username || drop?.username || '');
  }, []);

  const getOwnerSafetySnapshot = useCallback((drop) => {
    const ownerUsername = getDropOwnerUsername(drop);
    const localState = ownerSafetyState[ownerUsername] || {};
    return {
      ownerUsername,
      isMuted: typeof localState?.isMuted === 'boolean'
        ? localState.isMuted
        : Boolean(drop?.user_muted_owner),
      isBlocked: typeof localState?.isBlocked === 'boolean'
        ? localState.isBlocked
        : Boolean(drop?.user_blocked_owner),
    };
  }, [getDropOwnerUsername, ownerSafetyState]);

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

  const animateFeedLayout = useCallback(() => {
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

  const handleIncrementListen = useCallback(
    async (drop) => {
      const dropId = `${drop?._id || ''}`;
      if (!dropId) {
        return;
      }
      if (dropId.startsWith('temp-drop-') || drop?.source === 'optimistic-upload') {
        return;
      }

      const nowMs = Date.now();
      pruneTimestampMap(
        listenDedupRef.current,
        nowMs,
        FEED_DEDUPE_TTL_MS,
        FEED_DEDUPE_MAX_ENTRIES,
      );
      const previousSentMs = Number(listenDedupRef.current.get(dropId) || 0);
      if (nowMs - previousSentMs < LISTEN_DEDUPE_WINDOW_MS) {
        return;
      }
      if (pendingListenDropIdsRef.current.has(dropId)) {
        return;
      }

      const previous = getDropEngagementSnapshot(drop);
      const optimisticListens = previous.listens + 1;
      listenDedupRef.current.set(dropId, nowMs);
      pendingListenDropIdsRef.current.add(dropId);
      setDropEngagement(dropId, { listens: optimisticListens });

      try {
        const payload = await incrementDropListen(dropId, viewerInteractionContext || undefined);
        applyEngagementResponse(dropId, payload, {
          ...previous,
          listens: optimisticListens,
        });
      } catch (error) {
        setDropEngagement(dropId, { listens: previous.listens });
        listenDedupRef.current.delete(dropId);
        showErrorToast(error?.message || 'Unable to update listens right now.');
      } finally {
        pendingListenDropIdsRef.current.delete(dropId);
      }
    },
    [applyEngagementResponse, getDropEngagementSnapshot, setDropEngagement, viewerInteractionContext]
  );

  const probeAudioStream = useCallback(async (audioUrl, dropId) => {
    const now = Date.now();
    pruneTimestampMap(
      streamProbeDedupRef.current,
      now,
      FEED_DEDUPE_TTL_MS,
      FEED_DEDUPE_MAX_ENTRIES,
    );
    const previousProbeAt = Number(streamProbeDedupRef.current.get(audioUrl) || 0);
    if (now - previousProbeAt < STREAM_PROBE_DEDUPE_WINDOW_MS) {
      return;
    }
    streamProbeDedupRef.current.set(audioUrl, now);

    try {
      const response = await Promise.race([
        fetch(audioUrl, {
          method: 'HEAD',
          headers: {
            Range: 'bytes=0-1',
          },
        }),
        new Promise((_, reject) => {
          setTimeout(() => reject(new Error('stream_probe_timeout')), STREAM_PROBE_TIMEOUT_MS);
        }),
      ]);

      devLog('[VoiceDrop][AudioPlayback] stream probe', {
        dropId: dropId || null,
        audioUrl: sanitizeDebugUrl(audioUrl),
        status: Number(response?.status || 0),
        ok: Boolean(response?.ok),
        contentType: response?.headers?.get?.('content-type') || null,
        contentLength: response?.headers?.get?.('content-length') || null,
        contentRange: response?.headers?.get?.('content-range') || null,
        acceptRanges: response?.headers?.get?.('accept-ranges') || null,
        cacheControl: response?.headers?.get?.('cache-control') || null,
      });
    } catch (error) {
      devLog('[VoiceDrop][AudioPlayback] stream probe failed', {
        dropId: dropId || null,
        audioUrl: sanitizeDebugUrl(audioUrl),
        error: error?.message || String(error),
      });
    }
  }, []);

  const startPlayback = useCallback(async (item, dropId, options = {}) => {
    const requestId = playbackRequestRef.current + 1;
    playbackRequestRef.current = requestId;
    const {
      countListen = true,
      probeStream = PREPLAY_STREAM_PROBE_ENABLED,
    } = options;
    const audioUrl = item?.audio_url;
    if (!audioUrl) {
      devLog('[VoiceDrop][AudioPlayback] play skipped: missing audio_url', {
        dropId: dropId || null,
      });
      playingDropIdRef.current = null;
      setPlayingDropId(null);
      showErrorToast('This voice drop has no playable audio.');
      return;
    }

    try {
      devLog('[VoiceDrop][AudioPlayback] play requested', {
        dropId: dropId || null,
        audioUrl: sanitizeDebugUrl(audioUrl),
      });
      if (probeStream) {
        probeAudioStream(audioUrl, dropId);
      }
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
      devLog('[VoiceDrop][AudioPlayback] play started', {
        dropId: dropId || null,
        audioUrl: sanitizeDebugUrl(audioUrl),
      });

      playingDropIdRef.current = dropId || null;
      setPlayingDropId(dropId);
      if (countListen) {
        handleIncrementListen(item);
      }
    } catch (error) {
      devLog('[VoiceDrop][AudioPlayback] play failed', {
        dropId: dropId || null,
        audioUrl: sanitizeDebugUrl(audioUrl),
        error: error?.message || String(error),
      });
      if (requestId === playbackRequestRef.current) {
        probeAudioStream(audioUrl, dropId);
        playingDropIdRef.current = null;
        setPlayingDropId(null);
        showErrorToast(error?.message || 'Unable to play this voice drop.');
      }
    }
  }, [handleIncrementListen, probeAudioStream]);

  useEffect(() => {
    const activeOwner = `${globalPlaybackOwnerId || ''}`;
    if (!activeOwner.startsWith('voice-drop:')) {
      playingDropIdRef.current = null;
      setPlayingDropId(null);
      return;
    }
    const activeDropId = activeOwner.slice('voice-drop:'.length);
    playingDropIdRef.current = activeDropId;
    setPlayingDropId(activeDropId);
  }, [globalPlaybackOwnerId, globalPlaybackStatus]);

  const handleLikePress = useCallback(
    async (item) => {
      const dropId = `${item?._id || ''}`;
      if (!dropId || pendingLikeDropIds[dropId]) {
        return;
      }

      const previous = getDropEngagementSnapshot(item);
      const nextIsLiked = !previous.isLiked;
      const optimisticLikes = Math.max(0, previous.likes + (nextIsLiked ? 1 : -1));

      setPendingLikeDropIds((state) => ({
        ...state,
        [dropId]: true,
      }));
      setDropEngagement(dropId, {
        likes: optimisticLikes,
        isLiked: nextIsLiked,
      });

      try {
        const payload = nextIsLiked
          ? await likeDrop(dropId, viewerInteractionContext || undefined)
          : await unlikeDrop(dropId, viewerInteractionContext || undefined);

        applyEngagementResponse(dropId, payload, {
          ...previous,
          likes: optimisticLikes,
          isLiked: nextIsLiked,
        });
      } catch (error) {
        setDropEngagement(dropId, {
          likes: previous.likes,
          isLiked: previous.isLiked,
        });
        showErrorToast(error?.message || 'Unable to update like right now.');
      } finally {
        setPendingLikeDropIds((state) => {
          if (!state[dropId]) {
            return state;
          }
          const next = { ...state };
          delete next[dropId];
          return next;
        });
      }
    },
    [
      applyEngagementResponse,
      getDropEngagementSnapshot,
      pendingLikeDropIds,
      setDropEngagement,
      viewerInteractionContext,
    ]
  );

  const handleSavePress = useCallback(
    async (item) => {
      const dropId = `${item?._id || ''}`;
      if (!dropId || pendingSaveDropIds[dropId]) {
        return;
      }

      const previous = getDropEngagementSnapshot(item);
      const nextIsSaved = !previous.isSaved;

      setPendingSaveDropIds((state) => ({
        ...state,
        [dropId]: true,
      }));
      setDropEngagement(dropId, {
        isSaved: nextIsSaved,
      });

      try {
        const payload = nextIsSaved
          ? await saveDrop(dropId, viewerInteractionContext || undefined)
          : await unsaveDrop(dropId, viewerInteractionContext || undefined);
        applyEngagementResponse(dropId, payload, {
          ...previous,
          isSaved: nextIsSaved,
        });
      } catch (error) {
        setDropEngagement(dropId, {
          isSaved: previous.isSaved,
        });
        showErrorToast(error?.message || 'Unable to update save right now.');
      } finally {
        setPendingSaveDropIds((state) => {
          if (!state[dropId]) {
            return state;
          }
          const next = { ...state };
          delete next[dropId];
          return next;
        });
      }
    },
    [applyEngagementResponse, getDropEngagementSnapshot, pendingSaveDropIds, setDropEngagement, viewerInteractionContext],
  );

  const handleOpenReactionPicker = useCallback(
    async (item) => {
      const dropId = `${item?._id || ''}`;
      if (!dropId || pendingReactionFetchDropIdsRef.current.has(dropId)) {
        return;
      }

      pendingReactionFetchDropIdsRef.current.add(dropId);
      try {
        const payload = await fetchTopDropReactions(dropId);
        applyEngagementResponse(dropId, payload, getDropEngagementSnapshot(item));
      } catch (_error) {
        // Ignore hydration failures here; optimistic interaction still works.
      } finally {
        pendingReactionFetchDropIdsRef.current.delete(dropId);
      }
    },
    [applyEngagementResponse, getDropEngagementSnapshot],
  );

  const handleReactPress = useCallback(
    async (item, _index, emoji) => {
      const dropId = `${item?._id || ''}`;
      const selectedEmoji = `${emoji || ''}`.trim();
      if (!dropId || !selectedEmoji || pendingReactionDropIds[dropId]) {
        return;
      }

      const previous = getDropEngagementSnapshot(item);
      const nextReaction = previous.userReaction === selectedEmoji ? null : selectedEmoji;
      const optimistic = buildReactionOptimisticPayload(previous, nextReaction);

      setPendingReactionDropIds((state) => ({
        ...state,
        [dropId]: true,
      }));
      setDropEngagement(dropId, optimistic);

      try {
        const payload = nextReaction
          ? await reactToDrop(dropId, nextReaction, viewerInteractionContext || undefined)
          : await removeDropReaction(dropId, viewerInteractionContext || undefined);
        applyEngagementResponse(dropId, payload, {
          ...previous,
          ...optimistic,
        });
      } catch (error) {
        setDropEngagement(dropId, {
          reactionCount: previous.reactionCount,
          userReaction: previous.userReaction,
          topReactions: previous.topReactions,
        });
        showErrorToast(error?.message || 'Unable to update reaction right now.');
      } finally {
        setPendingReactionDropIds((state) => {
          if (!state[dropId]) {
            return state;
          }
          const next = { ...state };
          delete next[dropId];
          return next;
        });
      }
    },
    [
      applyEngagementResponse,
      buildReactionOptimisticPayload,
      getDropEngagementSnapshot,
      pendingReactionDropIds,
      setDropEngagement,
      viewerInteractionContext,
    ],
  );

  const refreshAfterSafetyAction = useCallback(async () => {
    if (location) {
      await refreshNearbyDrops(location);
    }
    mapRef.current?.refreshVisibleBounds?.();
  }, [location, refreshNearbyDrops]);

  const handleDropReportSubmit = useCallback(async (item, { reason, notes }) => {
    const dropId = `${item?._id || ''}`;
    if (!dropId) {
      return;
    }
    try {
      await reportDropAction(dropId, {
        reason: `${reason || DROP_REPORT_REASON_OPTIONS[0]?.value || 'Other'}`.trim(),
        notes: notes?.trim?.() || '',
        source: 'drop_overflow',
      }, viewerInteractionContext || undefined);
    } catch (error) {
      showErrorToast(error?.message || 'Unable to submit report.');
      throw error;
    }
  }, [viewerInteractionContext]);

  const handleDropMuteToggle = useCallback(async (item) => {
    const { ownerUsername, isMuted } = getOwnerSafetySnapshot(item);
    if (!ownerUsername) {
      const error = new Error('Unable to resolve drop owner.');
      showErrorToast(error.message);
      throw error;
    }

    try {
      if (isMuted) {
        await unmuteUser(ownerUsername);
      } else {
        await muteUser(ownerUsername);
      }
      const nextMuted = !isMuted;
      setOwnerSafetyState((state) => ({
        ...state,
        [ownerUsername]: {
          ...(state[ownerUsername] || {}),
          isMuted: nextMuted,
        },
      }));
      return {
        nextMuted,
        postDismissTask: () => {
          if (nextMuted) {
            removeDropsByUsername(ownerUsername);
            return;
          }
          refreshAfterSafetyAction();
        },
      };
    } catch (error) {
      showErrorToast(error?.message || 'Unable to update mute state.');
      throw error;
    }
  }, [
    getOwnerSafetySnapshot,
    refreshAfterSafetyAction,
    removeDropsByUsername,
  ]);

  const handleDropBlockToggle = useCallback(async (item) => {
    const { ownerUsername, isBlocked } = getOwnerSafetySnapshot(item);
    if (!ownerUsername) {
      const error = new Error('Unable to resolve drop owner.');
      showErrorToast(error.message);
      throw error;
    }

    try {
      if (isBlocked) {
        await unblockUser(ownerUsername);
      } else {
        await blockUser(ownerUsername);
      }
      const nextBlocked = !isBlocked;
      setOwnerSafetyState((state) => ({
        ...state,
        [ownerUsername]: {
          ...(state[ownerUsername] || {}),
          isBlocked: nextBlocked,
        },
      }));
      return {
        nextBlocked,
        postDismissTask: () => {
          if (nextBlocked) {
            removeDropsByUsername(ownerUsername);
            return;
          }
          refreshAfterSafetyAction();
        },
      };
    } catch (error) {
      showErrorToast(error?.message || 'Unable to update block state.');
      throw error;
    }
  }, [
    getOwnerSafetySnapshot,
    refreshAfterSafetyAction,
    removeDropsByUsername,
  ]);

  const handleDropHide = useCallback(async (item) => {
    const dropId = `${item?._id || ''}`;
    if (!dropId) {
      return;
    }
    try {
      await hideDropAction(dropId, viewerInteractionContext || undefined);
      return {
        postDismissTask: () => {
          removeDropById(dropId);
          mapRef.current?.refreshVisibleBounds?.();
        },
      };
    } catch (error) {
      showErrorToast(error?.message || 'Unable to hide this drop.');
      throw error;
    }
  }, [removeDropById, viewerInteractionContext]);

  const handleDropDelete = useCallback(async (item) => {
    const dropId = `${item?._id || ''}`;
    if (!dropId) {
      return;
    }
    const ownerUsername = getDropOwnerUsername(item);
    if (!ownerUsername || ownerUsername !== currentUsername) {
      const error = new Error('You can only delete your own drop.');
      showErrorToast(error.message);
      throw error;
    }

    try {
      await deleteDropAction(dropId);
      return {
        postDismissTask: () => {
          if (playingDropIdRef.current === dropId) {
            stopPlayback();
          }
          removeDropById(dropId);
          mapRef.current?.refreshVisibleBounds?.();
        },
      };
    } catch (error) {
      showErrorToast(error?.message || 'Unable to delete this drop.');
      throw error;
    }
  }, [currentUsername, getDropOwnerUsername, removeDropById, stopPlayback]);

  useEffect(() => {
    const listenDedupMap = listenDedupRef.current;
    const streamProbeDedupMap = streamProbeDedupRef.current;
    const pendingListenDropIds = pendingListenDropIdsRef.current;
    const pendingReactionFetchDropIds = pendingReactionFetchDropIdsRef.current;
    return () => {
      stopPlayback();
      listenDedupMap.clear();
      streamProbeDedupMap.clear();
      pendingListenDropIds.clear();
      pendingReactionFetchDropIds.clear();
    };
  }, [stopPlayback]);

  useEffect(() => {
    if (feedDrops.length === 0) {
      setActiveIndex(0);
      setExpandedDropId(null);
      stopPlayback();
      return;
    }

    if (activeIndex > feedDrops.length - 1) {
      setActiveIndex(feedDrops.length - 1);
    }
  }, [activeIndex, feedDrops.length, stopPlayback]);

  const activeDrop = feedDrops[activeIndex];
  const activeDropId = activeDrop ? getDropId(activeDrop, activeIndex) : null;

  useEffect(() => {
    playingDropIdRef.current = playingDropId || null;
  }, [playingDropId]);

  useEffect(() => {
    if (!expandedDropId) {
      return;
    }
    const expandedStillExists = feedDrops.some(
      (drop, index) => getDropId(drop, index) === expandedDropId,
    );
    if (!expandedStillExists) {
      setExpandedDropId(null);
      if (playingDropIdRef.current === expandedDropId) {
        stopPlayback();
      }
    }
  }, [expandedDropId, feedDrops, stopPlayback]);

  useEffect(() => {
    if (!isScreenFocused || !isAppActive) {
      stopPlayback();
      return;
    }

    if (isCreatePanelVisible) {
      stopPlayback();
    }
  }, [isAppActive, isCreatePanelVisible, isScreenFocused, stopPlayback]);

  useEffect(() => {
    Animated.timing(feedFocusAnim, {
      toValue: isFeedInteracting ? 1 : 0,
      duration: reduceMotionEnabled ? 0 : 220,
      useNativeDriver: true,
    }).start();
  }, [feedFocusAnim, isFeedInteracting, reduceMotionEnabled]);

  useEffect(() => {
    Animated.timing(createOverlayAnim, {
      toValue: isCreatePanelVisible ? 1 : 0,
      duration: reduceMotionEnabled ? 0 : 180,
      useNativeDriver: true,
    }).start();
  }, [createOverlayAnim, isCreatePanelVisible, reduceMotionEnabled]);

  useEffect(() => {
    if (!locationAccessEnabled) {
      feedStartBootstrappedRef.current = false;
      return;
    }

    if (feedStartBootstrappedRef.current) {
      return;
    }
    feedStartBootstrappedRef.current = true;

    const bootstrapFeedStart = async () => {
      try {
        const startupLocation = await resolveFeedStartLocationRef.current?.();
        if (!isMountedRef.current || !startupLocation) {
          return;
        }

        await fetchInitialNearbyDropsRef.current?.(startupLocation);
      } catch (error) {
        appLogger.warn('feed_start_location_failed', {
          reason: error?.reason,
          message: error?.message,
        });
      }
    };

    bootstrapFeedStart();
  }, [locationAccessEnabled]);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (dragReleaseTimeoutRef.current) {
        clearTimeout(dragReleaseTimeoutRef.current);
      }
      if (radiusApplyDebounceRef.current) {
        clearTimeout(radiusApplyDebounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const previousRadius = Number(previousExploreRadiusRef.current || 0);
    const nextRadius = Number(exploreRadiusMeters || 0);
    previousExploreRadiusRef.current = nextRadius;

    if (!Number.isFinite(nextRadius) || nextRadius <= 0) {
      return;
    }

    if (!hasHydratedRadiusRef.current) {
      hasHydratedRadiusRef.current = true;
      return;
    }

    if (!Number.isFinite(previousRadius) || previousRadius <= 0) {
      return;
    }

    if (Math.abs(nextRadius - previousRadius) < 1) {
      return;
    }

    if (!location || !isScreenFocused || !isAppActive || isCreatePanelVisible) {
      return;
    }

    if (radiusApplyDebounceRef.current) {
      clearTimeout(radiusApplyDebounceRef.current);
    }

    const radiusChangeType = classifyRadiusChange(previousRadius, nextRadius);
    radiusApplyDebounceRef.current = setTimeout(() => {
      if (radiusChangeType === 'major') {
        refreshNearbyDrops(location, { hardRefresh: false });
      } else {
        applyNearbyRadius(location);
      }
      mapRef.current?.refreshVisibleBounds?.();
    }, 320);

    return () => {
      if (radiusApplyDebounceRef.current) {
        clearTimeout(radiusApplyDebounceRef.current);
        radiusApplyDebounceRef.current = null;
      }
    };
  }, [
    applyNearbyRadius,
    exploreRadiusMeters,
    isAppActive,
    isCreatePanelVisible,
    isScreenFocused,
    location,
    refreshNearbyDrops,
  ]);

  useEffect(() => {
    if (!statusMessage) {
      return undefined;
    }

    if (isCreatePanelVisible || isUploadingDrop) {
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      clearStatusMessage();
    }, 3000);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [
    clearStatusMessage,
    isCreatePanelVisible,
    isUploadingDrop,
    statusMessage,
  ]);

  const markFeedInteracting = useCallback((nextValue, delayed = false) => {
    if (dragReleaseTimeoutRef.current) {
      clearTimeout(dragReleaseTimeoutRef.current);
    }

    if (!delayed) {
      setIsFeedInteracting(nextValue);
      return;
    }

    dragReleaseTimeoutRef.current = setTimeout(() => {
      setIsFeedInteracting(nextValue);
    }, 110);
  }, []);

  const handleVisibleBoundsChange = useCallback((bounds, options = {}) => {
    if (bounds?.northEast && bounds?.southWest) {
      lastVisibleBoundsRef.current = bounds;
    }
    fetchDropHotspots(bounds, options);
  }, [fetchDropHotspots]);

  const handleRecenterPress = useCallback(async () => {
    if (isCreatePanelVisible || recenterPending) {
      return;
    }

    setRecenterPending(true);
    try {
      const freshLocation = await resolveRecenterLocation();
      if (!freshLocation) {
        appLogger.warn('feed_recenter_skipped', {
          reason: 'location_unavailable',
        });
        return;
      }

      const recentered = mapRef.current?.centerOnUser?.(freshLocation);
      if (!recentered) {
        appLogger.warn('feed_recenter_skipped', {
          reason: 'location_unavailable',
        });
      }
    } catch (error) {
      appLogger.warn('feed_recenter_skipped', {
        reason: error?.reason || 'location_unavailable',
        message: error?.message,
      });
    } finally {
      setRecenterPending(false);
    }
  }, [isCreatePanelVisible, recenterPending, resolveRecenterLocation]);

  const handleCreatePress = useCallback(() => {
    if (isUploadingDrop) {
      return;
    }

    if (createState === CREATE_FLOW_STATE.IDLE) {
      startRecordingSession();
      return;
    }

    if (
      createState === CREATE_FLOW_STATE.RECORDING ||
      createState === CREATE_FLOW_STATE.PREVIEW
    ) {
      cancelCreateFlow();
      return;
    }
  }, [cancelCreateFlow, createState, isUploadingDrop, startRecordingSession]);

  const previousCreateStateRef = useRef(createState);
  useEffect(() => {
    const previousState = previousCreateStateRef.current;
    previousCreateStateRef.current = createState;
    if (previousState === createState) {
      return;
    }
    if (createState === CREATE_FLOW_STATE.RECORDING) {
      AccessibilityInfo.announceForAccessibility('Recording started');
    } else if (previousState === CREATE_FLOW_STATE.RECORDING) {
      AccessibilityInfo.announceForAccessibility('Recording stopped');
    }
  }, [createState]);

  useEffect(() => {
    if (globalPlaybackStatus === 'playing') {
      AccessibilityInfo.announceForAccessibility('Voice drop playing');
    } else if (globalPlaybackStatus === 'error') {
      AccessibilityInfo.announceForAccessibility(
        globalPlaybackError || 'Voice drop playback failed',
      );
    }
  }, [globalPlaybackError, globalPlaybackStatus]);

  const keyExtractor = useCallback((item, index) => {
    const preferredId = item?._id || item?.id || item?.drop_id;
    if (preferredId) {
      return `${preferredId}`;
    }

    const audioUrl = item?.audio_url || item?.audio?.url || '';
    const createdAt = item?.created_at || item?.createdAt || '';
    const username = item?.user?.username || item?.username || '';
    const fallbackStableKey = `${audioUrl}:${createdAt}:${username}`;
    if (fallbackStableKey !== '::') {
      return `drop-${fallbackStableKey}`;
    }

    return `drop-${index}`;
  }, []);

  const handlePlayPress = useCallback(
    (item, index) => {
      if (isCreatePanelVisible) {
        return;
      }

      const dropId = getDropId(item, index);
      if (!`${item?.audio_url || ''}`.trim()) {
        showErrorToast('This voice drop has no playable audio.');
        return;
      }
      const ownerId = `voice-drop:${dropId}`;
      const playbackState = audioPlayback.getState();
      const ownsPlayback = playbackState.ownerId === ownerId;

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

      animateFeedLayout();
      setExpandedDropId(dropId);
      setActiveIndex(previous => (previous === index ? previous : index));
      startPlayback(item, dropId);
    },
    [animateFeedLayout, isCreatePanelVisible, startPlayback],
  );

  const handleViewableItemsChanged = useCallback(({ viewableItems }) => {
    const nextViewable = viewableItems
      ?.filter((entry) => entry?.isViewable && Number.isInteger(entry?.index))
      ?.sort((first, second) => first.index - second.index)?.[0];
    if (!nextViewable) {
      return;
    }
    const nextIndex = nextViewable.index;
    setActiveIndex((previous) => (previous === nextIndex ? previous : nextIndex));
  }, []);

  const viewabilityConfig = useMemo(() => ({
    itemVisiblePercentThreshold: 60,
    minimumViewTime: 120,
  }), []);

  const handleUserPress = useCallback(
    username => {
      navigation.navigate(APP_ROUTES.PROFILE, {
        username: username || '',
      });
    },
    [navigation],
  );

  const renderFeedItem = useCallback(
    ({ item, index }) => {
      const dropId = getDropId(item, index);
      const isExpanded = dropId === expandedDropId;
      const ownsPlayback = dropId === playingDropId;
      const isPlaying = ownsPlayback && globalPlaybackStatus === 'playing';
      const isLoading = ownsPlayback && globalPlaybackStatus === 'loading';
      const ownerSafetySnapshot = getOwnerSafetySnapshot(item);
      const isOwnDrop = Boolean(
        currentUsername &&
        ownerSafetySnapshot.ownerUsername &&
        ownerSafetySnapshot.ownerUsername === currentUsername
      );

      return (
        <FeedDropListItem
          item={item}
          index={index}
          dropId={dropId}
          isExpanded={isExpanded}
          isPlaying={isPlaying}
          isLoading={isLoading}
          styles={styles}
          animatedStyle={{
            width: feedItemInterval,
          }}
          cardWidth={cardWidth}
          captionAutoScrollEnabled={captionAutoScrollEnabled}
          ownerSafetySnapshot={ownerSafetySnapshot}
          onPressPlay={handlePlayPress}
          onPressUser={handleUserPress}
          onPressLike={handleLikePress}
          onPressReact={handleReactPress}
          onPressReactionPickerOpen={handleOpenReactionPicker}
          onPressSave={handleSavePress}
          onReportDrop={handleDropReportSubmit}
          onToggleMute={handleDropMuteToggle}
          onToggleBlock={handleDropBlockToggle}
          onHideDrop={handleDropHide}
          onDeleteDrop={handleDropDelete}
          isOwnDrop={isOwnDrop}
          likePending={Boolean(pendingLikeDropIds[`${item?._id || ''}`])}
          reactionPending={Boolean(pendingReactionDropIds[`${item?._id || ''}`])}
          savePending={Boolean(pendingSaveDropIds[`${item?._id || ''}`])}
        />
      );
    },
    [
      captionAutoScrollEnabled,
      cardWidth,
      feedItemInterval,
      handlePlayPress,
      handleLikePress,
      handleOpenReactionPicker,
      handleReactPress,
      handleSavePress,
      handleDropHide,
      handleDropDelete,
      handleDropMuteToggle,
      handleDropBlockToggle,
      handleDropReportSubmit,
      handleUserPress,
      currentUsername,
      expandedDropId,
      getOwnerSafetySnapshot,
      globalPlaybackStatus,
      pendingLikeDropIds,
      pendingReactionDropIds,
      pendingSaveDropIds,
      playingDropId,
      styles,
    ],
  );

  const hasFeedItems = feedDrops.length > 0;
  const feedListContentStyle = useMemo(() => {
    return [styles.feedListContent, { paddingHorizontal: feedListSidePadding }];
  }, [feedListSidePadding, styles]);

  const emptyListComponent = useMemo(() => {
    if (nearbyLoading) {
      return (
        <FeedListSkeleton cardWidth={cardWidth} styles={styles} />
      );
    }

    if (nearbyError) {
      return <HorizontalInfoCard text={nearbyError} cardWidth={cardWidth} cardGap={feedCardGap} />;
    }

    return (
      <HorizontalInfoCard
        text="No nearby drops right now"
        cardWidth={cardWidth}
        cardGap={feedCardGap}
      />
    );
  }, [cardWidth, feedCardGap, nearbyError, nearbyLoading, styles]);

  const listFooterComponent = useMemo(() => {
    if (nearbyLoadingMore) {
      return <HorizontalInfoCard text="Loading more..." cardWidth={cardWidth} cardGap={feedCardGap} />;
    }

    if (!nearbyLoading && hasFeedItems && !hasMoreNearby) {
      return (
        <HorizontalInfoCard
          text="You reached the end"
          cardWidth={cardWidth}
          cardGap={feedCardGap}
        />
      );
    }

    return null;
  }, [cardWidth, feedCardGap, hasFeedItems, hasMoreNearby, nearbyLoading, nearbyLoadingMore]);

  const controlsAnimatedStyle = useMemo(() => {
    return {
      opacity: feedFocusAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0.12],
      }),
      transform: [
        {
          translateY: feedFocusAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0, 20],
          }),
        },
        {
          scale: feedFocusAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 0.95],
          }),
        },
      ],
    };
  }, [feedFocusAnim]);

  const fadeWhenCreateVisibleStyle = useMemo(() => {
    return {
      opacity: createOverlayAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0.24],
      }),
      transform: [
        {
          scale: createOverlayAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 0.98],
          }),
        },
      ],
    };
  }, [createOverlayAnim]);

  const createBackdropStyle = useMemo(() => {
    return {
      opacity: createOverlayAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 0.52],
      }),
    };
  }, [createOverlayAnim]);

  const createPanelAnimatedStyle = useMemo(() => {
    return {
      opacity: createOverlayAnim,
      transform: [
        {
          translateY: createOverlayAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [28, 0],
          }),
        },
      ],
    };
  }, [createOverlayAnim]);

  const topOverlayY = insets.top + 6;
  const feedBottomOffset = Math.max(insets.bottom, 10);
  const resolvedFeedPanelHeight = Math.max(140, feedPanelHeight || 182);
  const micBottom = Math.max(insets.bottom, 8) + 70;
  const mapActionBottom = Math.min(micBottom + 92, Math.round(windowHeight * 0.78));
  const feedBottomGradientHeight = resolvedFeedPanelHeight + insets.bottom + 134;
  const createPanelBottom = micBottom;
  const micUploadBusy = isUploadingDrop || uploadProcessing || nearbyUploadProcessing;
  const homeMapHeroHeight = resolveHomeMapHeroHeight({
    windowHeight,
    topInset: insets.top,
    minHeight: homeMapConfig?.minHeight,
    maxHeight: homeMapConfig?.maxHeight,
    heightRatio: homeMapConfig?.heightRatio,
  });

  const getFocusedFieldTarget = useCallback(() => {
    const focusedInput = TextInput?.State?.currentlyFocusedInput?.();
    if (!focusedInput) {
      return null;
    }

    const handle = findNodeHandle(focusedInput);
    return typeof handle === 'number' && Number.isFinite(handle)
      ? handle
      : null;
  }, []);

  const dismissKeyboardOnTouchCapture = useCallback(
    event => {
      const touchTarget = event?.nativeEvent?.target;
      const focusedTarget = getFocusedFieldTarget();

      if (
        typeof touchTarget === 'number' &&
        typeof focusedTarget === 'number' &&
        touchTarget === focusedTarget
      ) {
        return false;
      }

      Keyboard.dismiss();
      return false;
    },
    [getFocusedFieldTarget],
  );

  const handleFeedPanelLayout = useCallback(event => {
    const nextHeight = Math.ceil(event?.nativeEvent?.layout?.height || 0);
    if (nextHeight <= 0) {
      return;
    }

    setFeedPanelHeight(previous =>
      Math.abs(nextHeight - previous) > 2 ? nextHeight : previous,
    );
  }, []);

  const handleSnapshotRefresh = useCallback(async () => {
    if (snapshotRefreshBusy) {
      return;
    }

    setSnapshotRefreshBusy(true);
    stopPlayback();
    try {
      const refreshedLocation = await resolveRefreshLocation();
      const targetLocation = refreshedLocation || location;
      if (!targetLocation) {
        throw new Error('Current location is unavailable.');
      }
      await refreshNearbyDrops(targetLocation, { hardRefresh: true });
      if (lastVisibleBoundsRef.current) {
        await fetchDropHotspots(lastVisibleBoundsRef.current, { force: true });
      }
      setSnapshotRefreshToken((previous) => previous + 1);
    } catch (error) {
      showErrorToast(error?.message || 'Unable to refresh nearby drops.');
    } finally {
      setSnapshotRefreshBusy(false);
    }
  }, [
    fetchDropHotspots,
    location,
    refreshNearbyDrops,
    resolveRefreshLocation,
    snapshotRefreshBusy,
    stopPlayback,
  ]);

  const handleMomentumScrollBegin = useCallback(() => {
    markFeedInteracting(true);
  }, [markFeedInteracting]);

  const handleScrollBeginDrag = useCallback(() => {
    markFeedInteracting(true);
  }, [markFeedInteracting]);

  const handleScrollEndDrag = useCallback(() => {
    markFeedInteracting(false, true);
  }, [markFeedInteracting]);

  const handleMomentumScrollEnd = useCallback(() => {
    markFeedInteracting(false, true);
  }, [markFeedInteracting]);

  if (!isExploreMode) {
    return (
      <RScreen safe={false} flex1 bg="bgMain">
        <StatusBar
          translucent
          backgroundColor="transparent"
          barStyle="light-content"
        />
        <RView
          flex1
          onStartShouldSetResponderCapture={dismissKeyboardOnTouchCapture}
        >
          <Animated.FlatList
            ref={listRef}
            data={feedDrops}
            removeClippedSubviews={Platform.OS === 'android'}
            initialNumToRender={3}
            maxToRenderPerBatch={3}
            updateCellsBatchingPeriod={48}
            windowSize={5}
            directionalLockEnabled
            bounces
            overScrollMode="never"
            scrollEnabled={!isCreatePanelVisible}
            stickyHeaderIndices={usesStickyHomeSnapshot ? [0] : undefined}
            keyExtractor={keyExtractor}
            renderItem={renderFeedItem}
            maintainVisibleContentPosition={FEED_VISIBLE_CONTENT_CONFIG}
            onViewableItemsChanged={handleViewableItemsChanged}
            viewabilityConfig={viewabilityConfig}
            onEndReachedThreshold={0.55}
            onEndReached={loadMoreNearbyDrops}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              feedListContentStyle,
              styles.homeFeedContent,
            ]}
            ListHeaderComponent={(
              <RView
                style={[
                  styles.homeHeroWrap,
                  {
                    width: windowWidth,
                    height: homeMapHeroHeight,
                  },
                ]}
              >
                <HomeMapHero
                  ref={mapRef}
                  isActive={isScreenFocused && isAppActive}
                  location={location}
                  locationLoading={locationLoading}
                  locationError={locationError}
                  hotspots={hotspots}
                  hotspotsLoading={hotspotsLoading}
                  hotspotsError={hotspotsError}
                  drops={feedDrops}
                  activeDropId={activeDropId}
                  userRadiusMeters={exploreRadiusMeters}
                  onVisibleBoundsChange={handleVisibleBoundsChange}
                  autoCenterOnInitialLocation={autoCenterMapOnOpen}
                  dataSaver={dataSaverEnabled}
                  nearbyCount={nearbyTotalCount}
                  onRefresh={handleSnapshotRefresh}
                  refreshBusy={snapshotRefreshBusy}
                  onExplorePress={() => navigation.navigate(APP_ROUTES.FULL_MAP)}
                  safeTop={insets.top}
                  hasUnreadNotifications={hasNewNotifications}
                  renderMode={homeMapMode}
                  refreshToken={snapshotRefreshToken}
                  captureSettleMs={homeMapConfig?.captureSettleMs}
                  onNotificationsPress={() => navigation.navigate(
                    APP_ROUTES.NOTIFICATIONS,
                    { sourceRoute: APP_ROUTES.FEED },
                  )}
                />
              </RView>
            )}
            ListEmptyComponent={emptyListComponent}
            ListFooterComponent={listFooterComponent}
            scrollEventThrottle={64}
            onMomentumScrollBegin={handleMomentumScrollBegin}
            onMomentumScrollEnd={handleMomentumScrollEnd}
            onScrollBeginDrag={handleScrollBeginDrag}
            onScrollEndDrag={handleScrollEndDrag}
          />

          {!isCreatePanelVisible && !micUploadBusy && !!statusMessage ? (
            <RView
              position="absolute"
              left={22}
              right={22}
              bottom={Math.max(insets.bottom, 8) + 88}
              zIndex={10}
              br={12}
              px={12}
              py={8}
              bg="surfaceInteractiveMuted"
              bw={1}
              bc="borderMedium"
            >
              <RText type="T6" color="textPrimary" center>
                {statusMessage}
              </RText>
            </RView>
          ) : null}

          {isCreatePanelVisible ? (
            <>
              <Animated.View
                pointerEvents="none"
                style={[styles.createBackdrop, createBackdropStyle]}
              />
              <Animated.View
                pointerEvents="box-none"
                style={[
                  styles.createPanelWrap,
                  { bottom: createPanelBottom / 2 },
                  createPanelAnimatedStyle,
                ]}
              >
                <CreateFlowPanel
                  createState={createState}
                  title={title}
                  onChangeTitle={setTitle}
                  statusMessage={statusMessage}
                  recordingDurationMs={recordingDurationMs}
                  liveWaveform={liveWaveform}
                  liveFrameIntervalMs={liveFrameIntervalMs}
                  waveformPeaks={waveformPeaks}
                  previewDurationMs={previewDurationMs}
                  previewPositionMs={previewPositionMs}
                  isPreviewPlaying={isPreviewPlaying}
                  onStopRecording={stopRecordingSession}
                  onRetake={retakeRecording}
                  onTogglePreviewPlay={togglePreviewPlayback}
                  onUpload={uploadRecordedDrop}
                  onPreviewSeekStart={beginPreviewSeek}
                  onPreviewSeekChange={updatePreviewSeek}
                  onPreviewSeekCommit={commitPreviewSeek}
                  onCloseCreate={cancelCreateFlow}
                />
              </Animated.View>
            </>
          ) : null}
        </RView>
      </RScreen>
    );
  }

  return (
    <RScreen safe={false} flex1 bg="bgMain">
      <RView
        flex1
        onStartShouldSetResponderCapture={dismissKeyboardOnTouchCapture}
      >
        <RView
          style={isExploreMode ? styles.exploreMap : [styles.homeMapShot, { top: insets.top + 76 }]}
          overflow="hidden"
        >
          <MapSnapshotPreview
            isActive={isScreenFocused && isAppActive && !isCreatePanelVisible}
            location={location}
            locationLoading={locationLoading}
            locationError={locationError}
            hotspots={hotspots}
            hotspotsLoading={hotspotsLoading}
            hotspotsError={hotspotsError}
            drops={feedDrops}
            activeDropId={activeDropId}
            userRadiusMeters={exploreRadiusMeters}
            onVisibleBoundsChange={handleVisibleBoundsChange}
            autoCenterOnInitialLocation={autoCenterMapOnOpen}
            dataSaver={dataSaverEnabled}
            nearbyCount={nearbyTotalCount}
            refreshToken={snapshotRefreshToken}
            onRefresh={handleSnapshotRefresh}
            refreshBusy={snapshotRefreshBusy}
            onMicPress={handleCreatePress}
            micDisabled={micUploadBusy}
            micBusy={micUploadBusy}
          />
        </RView>

        {isExploreMode ? <LinearGradient
          pointerEvents="none"
          colors={gradients?.overlay?.mediaVertical || [
            'rgba(2,6,20,0.82)',
            'rgba(4,10,30,0.34)',
            'rgba(5,14,38,0.00)',
            'rgba(4,10,30,0.30)',
            'rgba(2,6,20,0.84)',
          ]}
          style={styles.edgeVignetteVertical}
        /> : null}

        {isExploreMode && !dataSaverEnabled && (
          <LinearGradient
            pointerEvents="none"
            colors={gradients?.overlay?.mapEdgeHorizontal || [
              'rgba(2,7,21,0.72)',
              'rgba(5,16,40,0.18)',
              'rgba(5,18,44,0.00)',
              'rgba(5,16,40,0.18)',
              'rgba(2,7,21,0.72)',
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.edgeVignetteHorizontal}
          />
        )}

        <Animated.View
          pointerEvents="none"
          style={[styles.createBackdrop, createBackdropStyle]}
        />

        {!isExploreMode ? <Animated.View
          pointerEvents={isCreatePanelVisible ? 'none' : 'box-none'}
          style={[
            styles.headerWrap,
            {
              top: topOverlayY,
            },
            fadeWhenCreateVisibleStyle,
          ]}
        >
          <RView row center style={styles.brandPill}>
            <RText type="T5" color="textPrimary" weight="bold" style={styles.brandText}>
              {APP_BRAND_NAME_UPPER}
            </RText>
          </RView>

          <RTouch
            onPress={() => navigation.navigate(APP_ROUTES.NOTIFICATIONS, { sourceRoute: APP_ROUTES.FEED })}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            disabled={isCreatePanelVisible}
          >
            <RView center w={60} h={60} br={100} p={10} style={styles.headerIconInner}>
              <RIcon
                name="bell"
                size={32}
                color="iconHigh"
              />
              {hasNewNotifications ? <RView style={styles.notificationBadgeDot} /> : null}
            </RView>
          </RTouch>
        </Animated.View> : null}

        {isExploreMode ? <Animated.View
          pointerEvents={
            isFeedInteracting || isCreatePanelVisible ? 'none' : 'auto'
          }
          style={[
            styles.mapUtilitiesWrap,
            {
              bottom: mapActionBottom,
            },
            controlsAnimatedStyle,
            fadeWhenCreateVisibleStyle,
          ]}
        >
          <RTouch
            onPress={handleRecenterPress}
            w={46}
            h={46}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            disabled={isCreatePanelVisible || recenterPending}
            opacity={isCreatePanelVisible || recenterPending ? 0.7 : 1}
          >
            <RGradient
              preset="overlay.mapControl"
              start={{ x: 0.1, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.utilityButtonShell}
            >
              <RView center w={44} h={44} br={22} style={styles.utilityButtonInner}>
                <RIcon
                  name="gps"
                  size={20}
                  color="iconHigh"
                />
              </RView>
            </RGradient>
          </RTouch>

        </Animated.View> : null}

        {!isCreatePanelVisible && !micUploadBusy && !!statusMessage && (
          <RView
            position="absolute"
            left={22}
            right={22}
            bottom={micBottom + 78}
            zIndex={10}
            br={12}
            px={12}
            py={8}
            bg="surfaceInteractiveMuted"
            bw={1}
            bc="borderMedium"
          >
            <RText type="T6" color="textPrimary" center>
              {statusMessage}
            </RText>
          </RView>
        )}

        

        {!isExploreMode ? <LinearGradient
          pointerEvents="none"
          colors={gradients?.overlay?.feedBottom || ['rgba(3,5,18,0.96)', 'rgba(8,14,38,0.68)', 'rgba(8,14,38,0)']}
          start={{ x: 0.5, y: 1 }}
          end={{ x: 0.5, y: 0 }}
          style={[
            styles.feedBottomGradient,
            { height: feedBottomGradientHeight },
          ]}
        /> : null}

        {!isExploreMode ? <Animated.View
          pointerEvents={isCreatePanelVisible ? 'none' : 'box-none'}
          style={[
            styles.feedPanel,
            {
              bottom: feedBottomOffset,
              top: insets.top + 282,
            },
            fadeWhenCreateVisibleStyle,
          ]}
          onLayout={handleFeedPanelLayout}
        >
          <Animated.FlatList
            ref={listRef}
            data={feedDrops}
            horizontal={false}
            removeClippedSubviews={Platform.OS === 'android'}
            initialNumToRender={3}
            maxToRenderPerBatch={3}
            updateCellsBatchingPeriod={48}
            windowSize={5}
            directionalLockEnabled
            bounces
            overScrollMode="never"
            scrollEnabled={!isCreatePanelVisible}
            pagingEnabled={false}
            keyExtractor={keyExtractor}
            renderItem={renderFeedItem}
            onViewableItemsChanged={handleViewableItemsChanged}
            viewabilityConfig={viewabilityConfig}
            onEndReachedThreshold={0.55}
            onEndReached={loadMoreNearbyDrops}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={feedListContentStyle}
            ListEmptyComponent={emptyListComponent}
            ListFooterComponent={listFooterComponent}
            scrollEventThrottle={
              shouldAnimateFeedCards ? FEED_CAROUSEL_CONFIG.scrollEventThrottle : 64
            }
            onMomentumScrollBegin={handleMomentumScrollBegin}
            onMomentumScrollEnd={handleMomentumScrollEnd}
            onScrollBeginDrag={handleScrollBeginDrag}
            onScrollEndDrag={handleScrollEndDrag}
          />
        </Animated.View> : null}

        {isCreatePanelVisible && (
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.createPanelWrap,
              {
                bottom: createPanelBottom/2,
              },
              createPanelAnimatedStyle,
            ]}
          >
            <CreateFlowPanel
              createState={createState}
              title={title}
              onChangeTitle={setTitle}
              statusMessage={statusMessage}
              recordingDurationMs={recordingDurationMs}
              liveWaveform={liveWaveform}
              liveFrameIntervalMs={liveFrameIntervalMs}
              waveformPeaks={waveformPeaks}
              previewDurationMs={previewDurationMs}
              previewPositionMs={previewPositionMs}
              isPreviewPlaying={isPreviewPlaying}
              onStopRecording={stopRecordingSession}
              onRetake={retakeRecording}
              onTogglePreviewPlay={togglePreviewPlayback}
              onUpload={uploadRecordedDrop}
              onPreviewSeekStart={beginPreviewSeek}
              onPreviewSeekChange={updatePreviewSeek}
              onPreviewSeekCommit={commitPreviewSeek}
              onCloseCreate={cancelCreateFlow}
            />
          </Animated.View>
        )}

      </RView>
    </RScreen>
  );
}

const createStyles = (colors = {}) =>
  StyleSheet.create({
    edgeVignetteVertical: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    },
    edgeVignetteHorizontal: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    },
    exploreMap: {
      ...StyleSheet.absoluteFillObject,
    },
    homeMapShot: {
      position: 'absolute',
      left: 12,
      right: 12,
      height: 190,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.borderMedium || 'rgba(130,93,220,0.38)',
      backgroundColor: colors.surfacePanel || '#070A1C',
      zIndex: 1,
    },
    homeHeroWrap: {
      alignSelf: 'stretch',
      marginBottom: 28,
      backgroundColor: colors.bgMain || '#080D12',
    },
    homeFeedContent: {
      paddingTop: 0,
      paddingBottom: 112,
    },
    nearbyCountPill: {
      position: 'absolute',
      left: 12,
      bottom: 12,
      minHeight: 32,
      paddingHorizontal: 11,
      borderRadius: 16,
      backgroundColor: colors.surfacePanel || 'rgba(7,10,28,0.82)',
      borderWidth: 1,
      borderColor: colors.borderMedium || 'rgba(130,93,220,0.38)',
    },
    nearbyCountText: {
      marginLeft: 6,
    },
    createBackdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.bgMain || '#0A0E1A',
      zIndex: 5,
    },
    infoCardShadow: {
      shadowColor: colors.shadow || '#0A0E1A',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.28,
      shadowRadius: 14,
      elevation: 7,
    },
    headerWrap: {
      position: 'absolute',
      left: 24,
      right: 24,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      zIndex: 8,
    },
    headerIconInner: {
      backgroundColor: colors.surfaceElevated || 'rgba(9,14,37,0.95)',
      borderWidth: 1,
      borderColor: colors.borderStrong || 'rgba(174,124,255,0.4)',
    },
    brandPill: {
      minWidth: 170,
      height: 36,
      borderRadius: 18,
      paddingHorizontal: 14,
      backgroundColor: colors.surfacePanel || 'rgba(7,10,28,0.72)',
      borderWidth: 1,
      borderColor: colors.borderMedium || 'rgba(130,93,220,0.38)',
    },
    brandText: {
      marginHorizontal: 8,
      letterSpacing: 2.3,
    },
    equalizerWrap: {
      gap: 2,
      height: 14,
    },
    equalizerBar: {
      width: 2,
      borderRadius: 2,
      backgroundColor: colors.stateActive || colors.primary || '#78D6BE',
    },
    mapUtilitiesWrap: {
      position: 'absolute',
      right: 18,
      gap: 12,
      zIndex: 7,
    },
    utilityButtonShell: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.shadow || '#0A0E1A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.28,
      shadowRadius: 6,
      elevation: 4,
    },
    utilityButtonInner: {
      backgroundColor: colors.surfaceMapControl || colors.surfaceInteractive || 'rgba(7,11,30,0.96)',
      borderWidth: 1,
      borderColor: colors.chipBorder || 'rgba(162,124,255,0.3)',
    },
    notificationBadgeDot: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 9,
      height: 9,
      borderRadius: 4.5,
      backgroundColor: colors.error || '#FF4D5E',
      borderWidth: 1.5,
      borderColor: colors.surfaceMapControl || colors.surfaceInteractive || 'rgba(7,11,30,0.96)',
    },
    feedPanel: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 76,
      zIndex: 6,
    },
    feedItemWrap: {
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    feedItemFocused: {
      zIndex: 3,
    },
    feedItemUnfocused: {
      zIndex: 1,
    },
    feedListContent: {
      paddingTop: 8,
      paddingBottom: 112,
      alignItems: 'center',
    },
    feedSkeletonCard: {
      minHeight: 192,
      marginBottom: 16,
      padding: 16,
      borderRadius: 18,
      backgroundColor: colors.feedCardBg || colors.bgCard || '#0F1526',
      borderWidth: 1,
      borderColor: colors.borderSubtle || 'rgba(255,255,255,0.08)',
    },
    feedSkeletonAvatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surfaceInteractive || '#222B45',
    },
    feedSkeletonIdentity: {
      marginLeft: 10,
    },
    feedSkeletonName: {
      width: '48%',
      height: 11,
      borderRadius: 6,
      backgroundColor: colors.surfaceInteractive || '#222B45',
    },
    feedSkeletonMeta: {
      width: '32%',
      height: 9,
      marginTop: 8,
      borderRadius: 5,
      backgroundColor: colors.surfaceInteractiveMuted || '#19223A',
    },
    feedSkeletonMenu: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surfaceInteractiveMuted || '#19223A',
    },
    feedSkeletonCaption: {
      width: '72%',
      height: 11,
      marginTop: 18,
      borderRadius: 6,
      backgroundColor: colors.surfaceInteractive || '#222B45',
    },
    feedSkeletonWave: {
      height: 38,
      marginTop: 14,
      gap: 5,
    },
    feedSkeletonWaveBar: {
      flex: 1,
      minWidth: 3,
      borderRadius: 2,
      backgroundColor: colors.surfaceInteractive || '#273452',
    },
    feedSkeletonActions: {
      marginTop: 18,
    },
    feedSkeletonAction: {
      width: '27%',
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.surfaceInteractiveMuted || '#19223A',
    },
    feedBottomGradient: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
    },
    createPanelWrap: {
      position: 'absolute',
      left: 16,
      right: 16,      
      zIndex: 12,
    },
  });
