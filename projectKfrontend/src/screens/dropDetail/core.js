import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';

import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { VoiceDropCard } from '../../RivalarcUI/features/feed/audioDrop';
import { APP_CONFIG } from '../../config';
import { useTheme } from '../../customStyles/main';
import { APP_ROUTES } from '../../navigation/routes';
import { isValidDropId } from '../../navigation/deepLinking';
import { fetchDropById } from '../../services/profile/profileApi';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore } from '../../store/settingsStore';
import { appLogger } from '../../utils/logger';
import { showErrorToast } from '../../utils/toast';
import {
  audioPlayback,
  selectPlaybackProgress,
  useAudioPlaybackStore,
} from '../../services/audio/audioPlayback';
import { incrementDropListen } from '../../services/engagement/engagementApi';
import { useLiveLocation } from '../feed/hooks/useLiveLocation';
import {
  formatDistanceLabel,
  getDistanceMeters,
  getLocationFromDrop,
} from '../feed/utils/geo';

const STATUS = {
  IDLE: 'idle',
  LOADING: 'loading',
  READY: 'ready',
  INVALID: 'invalid',
  UNAUTHORIZED: 'unauthorized',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'not_found',
  NETWORK_ERROR: 'network_error',
  ERROR: 'error',
};

const normalizeDropId = (value) => `${value || ''}`.trim();
const normalizeUsername = (value) => `${value || ''}`.trim().toLowerCase();
const LISTEN_DEDUPE_WINDOW_MS = Math.max(
  1000,
  Number(APP_CONFIG?.behavior?.listenDedupeWindowMs || 30 * 1000),
);

const DetailState = ({ title, subtitle, actionLabel, onPressAction, styles, colors, loading = false }) => {
  return (
    <RView flex1 center ph="lg" style={styles.stateCard}>
      {loading ? (
        <ActivityIndicator size="large" color={colors?.primary || colors?.textHigh || '#FFFFFF'} />
      ) : null}
      <RText type="T2" center style={styles.stateTitle}>
        {title}
      </RText>
      <RText type="T4" center color="textMuted" style={styles.stateSubtitle}>
        {subtitle}
      </RText>
      {actionLabel && typeof onPressAction === 'function' ? (
        <RTouch onPress={onPressAction} style={styles.actionButton}>
          <RText type="T5" color="textInverse">
            {actionLabel}
          </RText>
        </RTouch>
      ) : null}
    </RView>
  );
};

const VoiceDropDetailScreen = () => {
  const route = useRoute();
  const navigation = useNavigation();
  const theme = useTheme();
  const colors = theme?.themeColors;
  const { width: windowWidth } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const routeDropId = normalizeDropId(route?.params?.dropId);
  const [status, setStatus] = useState(STATUS.IDLE);
  const [drop, setDrop] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [playingDropId, setPlayingDropId] = useState(null);
  const playbackOwnerId = useAudioPlaybackStore((state) => state.ownerId);
  const playbackStatus = useAudioPlaybackStore((state) => state.status);
  const playbackProgress = useAudioPlaybackStore(selectPlaybackProgress);
  const session = useAuthStore((state) => state.session);
  const settings = useSettingsStore((state) => state.settings);
  const listenDedupRef = useRef(new Map());
  const pendingListenDropIdsRef = useRef(new Set());
  const playingDropIdRef = useRef(null);
  const pausedDropIdRef = useRef(null);
  const loadedPlaybackRef = useRef({
    dropId: null,
    audioUrl: '',
  });
  const sessionUsername = normalizeUsername(session?.username);
  const cardWidth = Math.max(280, Math.min(Math.round(windowWidth - 32), 420));
  const exploreRadiusMeters = Math.max(
    100,
    Number(settings?.location?.explore_radius_meters || 100),
  );
  const distanceUnit = settings?.location?.distance_unit || 'mi';
  const locationAccessEnabled = settings?.location?.location_access !== false;
  const locationPrecision = settings?.location?.precision === 'approximate' ? 'approximate' : 'precise';
  const { location, resolveFeedStartLocation } = useLiveLocation({
    enabled: locationAccessEnabled,
    precision: locationPrecision,
  });

  useEffect(() => {
    if (!locationAccessEnabled) {
      return;
    }
    resolveFeedStartLocation().catch(() => {});
  }, [locationAccessEnabled, resolveFeedStartLocation]);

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

  const loadDrop = useCallback(async ({ withLoader = true } = {}) => {
    if (!isValidDropId(routeDropId)) {
      setDrop(null);
      setErrorMessage('');
      setStatus(STATUS.INVALID);
      return;
    }

    if (withLoader) {
      setStatus(STATUS.LOADING);
    }

    try {
      const payload = await fetchDropById(routeDropId);
      const nextDrop = payload?.drop || payload || null;
      if (!nextDrop?._id) {
        setDrop(null);
        setStatus(STATUS.NOT_FOUND);
        return;
      }

      setDrop(nextDrop);
      setErrorMessage('');
      setStatus(STATUS.READY);
    } catch (error) {
      setDrop(null);
      setErrorMessage(error?.message || '');
      if (error?.status === 401) {
        setStatus(STATUS.UNAUTHORIZED);
      } else if (error?.status === 403) {
        setStatus(STATUS.FORBIDDEN);
      } else if (error?.status === 404) {
        setStatus(STATUS.NOT_FOUND);
      } else if (error?.isNetworkError) {
        setStatus(STATUS.NETWORK_ERROR);
      } else {
        setStatus(STATUS.ERROR);
      }
      appLogger.warn('drop_detail_load_failed', {
        dropId: routeDropId || null,
        status: error?.status ?? null,
        reason: error?.reason || null,
        message: error?.message || null,
      });
    }
  }, [routeDropId]);

  useEffect(() => {
    loadDrop({ withLoader: true }).catch(() => {});
  }, [loadDrop]);

  const detailDrop = useMemo(() => {
    if (!drop) {
      return null;
    }

    const viewerLatitude = Number(location?.latitude);
    const viewerLongitude = Number(location?.longitude);
    if (!Number.isFinite(viewerLatitude) || !Number.isFinite(viewerLongitude)) {
      return drop;
    }

    const dropLocation = getLocationFromDrop(drop);
    if (!dropLocation) {
      return drop;
    }

    const distanceMeters = getDistanceMeters(
      viewerLatitude,
      viewerLongitude,
      Number(dropLocation.latitude),
      Number(dropLocation.longitude),
    );
    if (!Number.isFinite(distanceMeters)) {
      return drop;
    }

    const distanceLabel = formatDistanceLabel(distanceMeters, distanceUnit);
    if (
      Number(drop?.distanceMeters) === distanceMeters &&
      `${drop?.distanceLabel || ''}` === `${distanceLabel || ''}`
    ) {
      return drop;
    }

    return {
      ...drop,
      distanceMeters,
      distanceLabel,
    };
  }, [distanceUnit, drop, location?.latitude, location?.longitude]);

  const dropOwnerUsername = normalizeUsername(detailDrop?.user?.username || detailDrop?.username);
  const isOwnDrop = Boolean(sessionUsername && dropOwnerUsername && sessionUsername === dropOwnerUsername);

  const isDropInteractable = useMemo(() => {
    if (isOwnDrop) {
      return true;
    }

    const viewerLatitude = Number(location?.latitude);
    const viewerLongitude = Number(location?.longitude);
    if (!Number.isFinite(viewerLatitude) || !Number.isFinite(viewerLongitude)) {
      return false;
    }

    const dropLocation = getLocationFromDrop(detailDrop);
    if (!dropLocation) {
      return false;
    }

    const distanceMeters = getDistanceMeters(
      viewerLatitude,
      viewerLongitude,
      Number(dropLocation.latitude),
      Number(dropLocation.longitude),
    );
    if (!Number.isFinite(distanceMeters)) {
      return false;
    }

    return distanceMeters <= exploreRadiusMeters;
  }, [detailDrop, exploreRadiusMeters, isOwnDrop, location?.latitude, location?.longitude]);

  const radiusHint = useMemo(() => {
    if (isOwnDrop) {
      return '';
    }
    if (!locationAccessEnabled || !location) {
      return 'Location required to play this drop.';
    }
    if (!isDropInteractable) {
      return `Move within ${formatDistanceLabel(exploreRadiusMeters, distanceUnit).replace(' away', '')} to play this drop.`;
    }
    return '';
  }, [distanceUnit, exploreRadiusMeters, isDropInteractable, isOwnDrop, location, locationAccessEnabled]);

  const stopPlayback = useCallback(() => {
    audioPlayback.stop().catch(() => {});
    loadedPlaybackRef.current = {
      dropId: null,
      audioUrl: '',
    };
    playingDropIdRef.current = null;
    pausedDropIdRef.current = null;
    setPlayingDropId(null);
  }, []);

  const pausePlayback = useCallback(() => {
    const activeDropId = playingDropIdRef.current;
    if (!activeDropId) {
      return;
    }

    audioPlayback.pause();

    playingDropIdRef.current = null;
    pausedDropIdRef.current = activeDropId;
    setPlayingDropId(null);
  }, []);

  useEffect(() => {
    const owner = `${playbackOwnerId || ''}`;
    const dropId = owner.startsWith('voice-drop:') ? owner.slice('voice-drop:'.length) : null;
    const isPlaying = playbackStatus === 'playing';
    const isPaused = playbackStatus === 'paused';
    playingDropIdRef.current = isPlaying ? dropId : null;
    pausedDropIdRef.current = isPaused ? dropId : null;
    setPlayingDropId(isPlaying ? dropId : null);
  }, [playbackOwnerId, playbackStatus]);

  useEffect(() => {
    const listenDedupMap = listenDedupRef.current;
    const pendingListenDropIds = pendingListenDropIdsRef.current;
    return () => {
      stopPlayback();
      listenDedupMap.clear();
      pendingListenDropIds.clear();
    };
  }, [stopPlayback]);

  const handleIncrementListen = useCallback(async (item) => {
    const dropId = normalizeDropId(item?._id);
    if (!dropId) {
      return;
    }
    const nowMs = Date.now();
    const previousSentMs = Number(listenDedupRef.current.get(dropId) || 0);
    if (nowMs - previousSentMs < LISTEN_DEDUPE_WINDOW_MS) {
      return;
    }
    if (pendingListenDropIdsRef.current.has(dropId)) {
      return;
    }

    pendingListenDropIdsRef.current.add(dropId);
    listenDedupRef.current.set(dropId, nowMs);

    try {
      await incrementDropListen(dropId, viewerInteractionContext || undefined);
    } catch (error) {
      listenDedupRef.current.delete(dropId);
      showErrorToast(error?.message || 'Unable to update listens right now.');
    } finally {
      pendingListenDropIdsRef.current.delete(dropId);
    }
  }, [viewerInteractionContext]);

  const startPlayback = useCallback(async (item) => {
    const dropId = normalizeDropId(item?._id);
    const audioUrl = `${item?.audio_url || item?.audio?.url || ''}`.trim();
    if (!dropId || !audioUrl) {
      return;
    }

    try {
      await audioPlayback.play({
        ownerId: `voice-drop:${dropId}`,
        source: audioUrl,
        durationSeconds: Number(
          item?.duration_seconds || item?.duration_sec || item?.audio?.durationSec || 0,
        ),
      });
      playingDropIdRef.current = dropId;
      pausedDropIdRef.current = null;
      loadedPlaybackRef.current = {
        dropId,
        audioUrl,
      };
      setPlayingDropId(dropId);
      handleIncrementListen(item);
    } catch (error) {
      showErrorToast(error?.message || 'Unable to play this drop right now.');
      stopPlayback();
    }
  }, [handleIncrementListen, stopPlayback]);

  const resumePlayback = useCallback(async (item) => {
    const dropId = normalizeDropId(item?._id);
    const audioUrl = `${item?.audio_url || item?.audio?.url || ''}`.trim();
    if (!dropId || !audioUrl) {
      return;
    }

    const loadedDropId = normalizeDropId(loadedPlaybackRef.current?.dropId);
    const loadedAudioUrl = `${loadedPlaybackRef.current?.audioUrl || ''}`.trim();
    const canResumeLoadedDrop =
      pausedDropIdRef.current === dropId &&
      loadedDropId === dropId &&
      loadedAudioUrl === audioUrl;

    if (!canResumeLoadedDrop) {
      await startPlayback(item);
      return;
    }

    try {
      audioPlayback.resume();
      playingDropIdRef.current = dropId;
      pausedDropIdRef.current = null;
      setPlayingDropId(dropId);
    } catch (error) {
      showErrorToast(error?.message || 'Unable to resume this drop right now.');
      stopPlayback();
    }
  }, [startPlayback, stopPlayback]);

  const handlePlayPress = useCallback((item) => {
    const dropId = normalizeDropId(item?._id);
    if (!dropId) {
      return;
    }
    if (!isDropInteractable) {
      if (radiusHint) {
        showErrorToast(radiusHint);
      }
      return;
    }
    if (dropId === playingDropIdRef.current) {
      pausePlayback();
      return;
    }
    if (dropId === pausedDropIdRef.current) {
      resumePlayback(item);
      return;
    }
    startPlayback(item);
  }, [isDropInteractable, pausePlayback, radiusHint, resumePlayback, startPlayback]);

  const handleOpenProfile = useCallback((username) => {
    const normalizedUsername = normalizeUsername(username);
    if (!normalizedUsername) {
      return;
    }
    navigation.navigate(APP_ROUTES.PROFILE, { username: normalizedUsername });
  }, [navigation]);

  const renderContent = () => {
    if (status === STATUS.LOADING || status === STATUS.IDLE) {
      return (
        <DetailState
          title="Loading voice drop"
          subtitle="Fetching the latest details now."
          styles={styles}
          colors={colors}
          loading
        />
      );
    }

    if (status === STATUS.INVALID) {
      return (
        <DetailState
          title="Invalid link"
          subtitle="This voice drop link is malformed or incomplete."
          styles={styles}
          colors={colors}
        />
      );
    }

    if (status === STATUS.UNAUTHORIZED) {
      return (
        <DetailState
          title="Login required"
          subtitle="Sign in to open this voice drop."
          styles={styles}
          colors={colors}
        />
      );
    }

    if (status === STATUS.FORBIDDEN) {
      return (
        <DetailState
          title="Drop unavailable"
          subtitle="This voice drop is private or you no longer have access to it."
          styles={styles}
          colors={colors}
        />
      );
    }

    if (status === STATUS.NOT_FOUND) {
      return (
        <DetailState
          title="Drop not found"
          subtitle="This voice drop may have been deleted or is no longer available."
          styles={styles}
          colors={colors}
        />
      );
    }

    if (status === STATUS.NETWORK_ERROR) {
      return (
        <DetailState
          title="Connection issue"
          subtitle="We couldn't load this voice drop. Check your connection and try again."
          actionLabel="Retry"
          onPressAction={() => loadDrop({ withLoader: true }).catch(() => {})}
          styles={styles}
          colors={colors}
        />
      );
    }

    if (status === STATUS.ERROR || !detailDrop) {
      return (
        <DetailState
          title="Unable to load drop"
          subtitle={errorMessage || 'Something went wrong while loading this voice drop.'}
          actionLabel="Try again"
          onPressAction={() => loadDrop({ withLoader: true }).catch(() => {})}
          styles={styles}
          colors={colors}
        />
      );
    }

    return (
      <RView ph="md" pb="xl">
        <RView style={styles.headerBlock}>
          <RView row itemsCenter style={styles.headerRow} px={'lg'}>
            <RTouch onPress={() => navigation.goBack()} enableSpring springScale={0.92}>
              <RView center style={styles.backButtonWrap}>
                <RIcon name="nav-back" size={24} color={colors?.iconHigh || colors?.textHigh || '#FFFFFF'} />
              </RView>
            </RTouch>
            <RText type="T1_Large" color="textHigh" center numberOfLines={1} style={styles.headerTitle}>
              Drop
            </RText>
            <RView style={styles.headerSideSpacer} />
          </RView>
        </RView>

        <RView center style={styles.cardShell}>
          <VoiceDropCard
            item={detailDrop}
            cardWidth={cardWidth}
            isPlaying={playingDropId === detailDrop?._id}
            progress={playingDropId === detailDrop?._id ? playbackProgress : 0}
            onPressPlay={handlePlayPress}
            onPressUser={handleOpenProfile}
          />
        </RView>

        {detailDrop?.distanceLabel ? (
          <RText type="T4" color="textMuted" center style={styles.distanceText}>
            {detailDrop.distanceLabel}
          </RText>
        ) : null}

        {radiusHint ? (
          <RText type="T5" color="warning" center style={styles.radiusHintText}>
            {radiusHint}
          </RText>
        ) : null}
      </RView>
    );
  };

  return (
    <RView style={styles.screen}>
      <RScreen safe>
        {renderContent()}
      </RScreen>
    </RView>
  );
};

const createStyles = (colors = {}) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bgMain || '#0A0E1A',
    },
    stateCard: {
      minHeight: 320,
      paddingHorizontal: 20,
      gap: 12,
    },
    stateTitle: {
      marginTop: 16,
    },
    stateSubtitle: {
      maxWidth: 320,
      lineHeight: 22,
    },
    actionButton: {
      marginTop: 8,
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderRadius: 999,
      backgroundColor: colors.primary || '#FF4D5E',
    },
    headerBlock: {
      marginBottom: 16,
      marginTop: 8,
    },
    headerRow: {
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    backButtonWrap: {
      width: 56,
      height: 56,
      borderRadius: 28,
      borderWidth: 1,
      borderColor: colors.strokeHigh || 'rgba(162,124,255,0.36)',
      backgroundColor: colors.bgCard || 'rgba(255,255,255,0.06)',
    },
    headerTitle: {
      flex: 1,
    },
    headerSideSpacer: {
      width: 56,
      height: 56,
    },
    cardShell: {
      width: '100%',
    },
    distanceText: {
      marginTop: 14,
    },
    radiusHintText: {
      marginTop: 8,
      lineHeight: 20,
      paddingHorizontal: 12,
    },
  });

export default VoiceDropDetailScreen;
