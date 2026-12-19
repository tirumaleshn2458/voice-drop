import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

import { RIcon } from '../../../RivalarcUI/components/RIcon';
import { RText } from '../../../RivalarcUI/components/RText';
import { RTouch } from '../../../RivalarcUI/components/RTouch';
import { RView } from '../../../RivalarcUI/components/RView';
import { useTheme } from '../../../customStyles/main';
import { APP_CONFIG } from '../../../config';
import { MapCore } from './core';

export const MapPreviewSkeleton = memo(() => (
  <RView style={styles.skeleton} accessibilityLabel="Loading nearby map">
    <RView style={[styles.skeletonRoad, styles.skeletonRoadOne]} />
    <RView style={[styles.skeletonRoad, styles.skeletonRoadTwo]} />
    <RView style={[styles.skeletonRoad, styles.skeletonRoadThree]} />
    <ActivityIndicator size="small" style={styles.skeletonLoader} />
  </RView>
));

MapPreviewSkeleton.displayName = 'MapPreviewSkeleton';

const MapSnapshotPreviewBase = ({
  location,
  locationLoading,
  locationError,
  hotspots,
  hotspotsLoading,
  hotspotsError,
  drops,
  activeDropId,
  userRadiusMeters,
  onVisibleBoundsChange,
  autoCenterOnInitialLocation,
  dataSaver,
  nearbyCount,
  onRefresh,
  refreshBusy = false,
  isActive = true,
  safeTop = 0,
  onNotificationsPress,
  onExplorePress,
  hasUnreadNotifications = false,
  renderMode = 'sticky_snapshot',
  refreshToken = 0,
  captureSettleMs = 450,
}, forwardedRef) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const themedStyles = useMemo(() => createThemedStyles(colors), [colors]);
  const mapRef = useRef(null);
  const captureTimerRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [snapshotUri, setSnapshotUri] = useState('');
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const isStickySnapshot = renderMode === 'sticky_snapshot';

  useImperativeHandle(forwardedRef, () => ({
    centerOnUser: (...args) => mapRef.current?.centerOnUser?.(...args),
    refreshVisibleBounds: (...args) => mapRef.current?.refreshVisibleBounds?.(...args),
    captureSnapshot: (...args) => mapRef.current?.captureSnapshot?.(...args),
  }), []);

  useEffect(() => {
    setSnapshotUri('');
    if (isStickySnapshot) {
      setMapReady(false);
    }
  }, [isStickySnapshot, refreshToken, renderMode]);

  useEffect(() => {
    if (
      !isStickySnapshot ||
      snapshotUri ||
      !mapReady ||
      !location ||
      locationLoading ||
      hotspotsLoading ||
      !layout.width ||
      !layout.height
    ) {
      return undefined;
    }

    let cancelled = false;
    captureTimerRef.current = setTimeout(async () => {
      try {
        const uri = await mapRef.current?.captureSnapshot?.(layout);
        const normalizedUri = `${uri || ''}`.trim();
        if (!cancelled && normalizedUri) {
          setSnapshotUri(
            /^(file|content|data):/i.test(normalizedUri) || !normalizedUri.startsWith('/')
              ? normalizedUri
              : `file://${normalizedUri}`,
          );
        }
      } catch (_error) {
        // Keep the non-interactive live map as a graceful snapshot fallback.
      }
    }, Math.max(0, Number(captureSettleMs) || 450));

    return () => {
      cancelled = true;
      if (captureTimerRef.current) {
        clearTimeout(captureTimerRef.current);
        captureTimerRef.current = null;
      }
    };
  }, [
    captureSettleMs,
    hotspotsLoading,
    isStickySnapshot,
    layout,
    location,
    locationLoading,
    mapReady,
    snapshotUri,
  ]);

  const handleMapReady = useCallback(() => {
    setMapReady(true);
  }, []);

  const nearbyLabel = `${nearbyCount} nearby ${nearbyCount === 1 ? 'drop' : 'drops'}`;

  return (
    <RView
      style={styles.hero}
      onLayout={(event) => {
        const width = Math.round(event?.nativeEvent?.layout?.width || 0);
        const height = Math.round(event?.nativeEvent?.layout?.height || 0);
        setLayout(previous => (
          previous.width === width && previous.height === height
            ? previous
            : { width, height }
        ));
      }}
    >
      {snapshotUri ? (
        <Image
          source={{ uri: snapshotUri }}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Map snapshot of nearby voice drops"
        />
      ) : (
        <MapCore
          ref={mapRef}
          isActive={isActive}
          interactionEnabled={!isStickySnapshot}
          liteMode={false}
          location={location}
          locationLoading={locationLoading}
          locationError={locationError}
          hotspots={hotspots}
          hotspotsLoading={hotspotsLoading}
          hotspotsError={hotspotsError}
          drops={drops}
          activeDropId={activeDropId}
          userRadiusMeters={userRadiusMeters}
          onVisibleBoundsChange={onVisibleBoundsChange}
          onMapReady={handleMapReady}
          overlayTopOffset={safeTop + 62}
          autoCenterOnInitialLocation={autoCenterOnInitialLocation}
          dataSaver={dataSaver}
        />
      )}

      {!snapshotUri && (!mapReady || locationLoading) ? <MapPreviewSkeleton /> : null}

      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(4,10,15,0.74)',
          'rgba(4,10,15,0.22)',
          'rgba(4,10,15,0.04)',
          'rgba(4,10,15,0.28)',
        ]}
        locations={[0, 0.28, 0.64, 1]}
        style={StyleSheet.absoluteFill}
      />

      <RView
        row
        between
        itemsCenter
        pointerEvents="box-none"
        style={[styles.overlayHeader, { top: safeTop + 8 }]}
      >
        <RView
          row
          itemsCenter
          style={[styles.brandPill, themedStyles.overlaySurface]}
          accessibilityLabel={`${APP_CONFIG?.branding?.appName || 'VoiceDrop'} home`}
        >
          <Image
            source={APP_CONFIG?.branding?.logoSource}
            resizeMode="contain"
            style={styles.logo}
          />
          <RText type="T5" color="textPrimary" weight="semibold" numberOfLines={1}>
            {APP_CONFIG?.branding?.appName || 'VoiceDrop'}
          </RText>
        </RView>

        <RTouch
          onPress={onNotificationsPress}
          disabled={!onNotificationsPress}
          accessibilityRole="button"
          accessibilityLabel="Open notifications"
          style={[styles.notificationButton, themedStyles.overlaySurface]}
        >
          <RIcon name="bell" size={21} color="iconHigh" />
          {hasUnreadNotifications ? (
            <RView style={[styles.unreadDot, themedStyles.unreadDot]} />
          ) : null}
        </RTouch>
      </RView>

      {onExplorePress ? (
        <RTouch
          onPress={onExplorePress}
          accessibilityRole="button"
          accessibilityLabel="Open full nearby map"
          style={[styles.exploreButton, themedStyles.overlaySurface, { top: safeTop + 66 }]}
        >
          <RIcon name="compass" size={18} color="iconHigh" />
          <RText type="T6" color="textPrimary" weight="semibold" style={styles.exploreText}>
            Explore
          </RText>
        </RTouch>
      ) : null}

      <RView row between itemsCenter pointerEvents="box-none" style={styles.bottomControls}>
        <RView
          row
          itemsCenter
          style={[styles.nearbyPill, themedStyles.overlaySurface]}
          accessibilityLabel={nearbyLabel}
        >
          <RIcon name="audio-wave" size={17} color="primary" />
          <RText type="T5" color="textPrimary" style={styles.nearbyText}>
            <RText type="T5" color="primary" weight="semibold">
              {nearbyCount}
            </RText>
            {` nearby ${nearbyCount === 1 ? 'drop' : 'drops'}`}
          </RText>
        </RView>

        <RTouch
          onPress={onRefresh}
          disabled={refreshBusy}
          accessibilityRole="button"
          accessibilityLabel="Refresh map and nearby drops"
          accessibilityState={{ disabled: refreshBusy, busy: refreshBusy }}
          style={[
            styles.refreshButton,
            themedStyles.overlaySurface,
            refreshBusy ? styles.controlDisabled : null,
          ]}
        >
          {refreshBusy ? (
            <ActivityIndicator size="small" color={colors?.primary || '#78D6BE'} />
          ) : (
            <RIcon name="refresh" size={20} color="primary" />
          )}
        </RTouch>
      </RView>

      {!locationLoading && locationError && !location ? (
        <RView center style={[styles.locationError, themedStyles.overlaySurface]}>
          <RText type="T6" color="textPrimary" center>
            Nearby drops need your location.
          </RText>
          <RTouch
            onPress={onRefresh}
            disabled={refreshBusy}
            accessibilityRole="button"
            accessibilityLabel="Retry location"
            style={styles.locationRetry}
          >
            <RText type="T6" color="primary" weight="semibold">Retry</RText>
          </RTouch>
        </RView>
      ) : null}
    </RView>
  );
};

const ForwardedMapSnapshotPreview = forwardRef(MapSnapshotPreviewBase);
ForwardedMapSnapshotPreview.displayName = 'HomeMapHero';
export const HomeMapHero = memo(ForwardedMapSnapshotPreview);
// Compatibility export for existing imports while callers migrate to the
// presentation-oriented name.
export const MapSnapshotPreview = HomeMapHero;

const createThemedStyles = (colors = {}) => StyleSheet.create({
  overlaySurface: {
    backgroundColor: colors.mapControlSurface || 'rgba(8,13,18,0.78)',
    borderColor: colors.borderSubtle || 'rgba(148,163,184,0.18)',
  },
  unreadDot: {
    backgroundColor: colors.primary || '#78D6BE',
    borderColor: colors.mapControlSurface || '#101720',
  },
});

const styles = StyleSheet.create({
  hero: {
    flex: 1,
    overflow: 'hidden',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    backgroundColor: '#101720',
  },
  skeleton: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#101720',
    overflow: 'hidden',
  },
  skeletonRoad: {
    position: 'absolute',
    height: 16,
    width: '130%',
    borderRadius: 10,
    backgroundColor: '#1B2531',
  },
  skeletonRoadOne: {
    top: 92,
    left: -40,
    transform: [{ rotate: '-9deg' }],
  },
  skeletonRoadTwo: {
    top: 190,
    left: -24,
    transform: [{ rotate: '12deg' }],
  },
  skeletonRoadThree: {
    bottom: 54,
    left: -42,
    transform: [{ rotate: '-5deg' }],
  },
  skeletonLoader: {
    position: 'absolute',
    alignSelf: 'center',
    top: '48%',
  },
  overlayHeader: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
  brandPill: {
    maxWidth: '68%',
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    borderWidth: 0,
  },
  logo: {
    width: 25,
    height: 25,
    marginRight: 8,
  },
  notificationButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  exploreButton: {
    position: 'absolute',
    right: 16,
    minHeight: 42,
    paddingHorizontal: 13,
    borderRadius: 21,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exploreText: {
    marginLeft: 7,
  },
  bottomControls: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 18,
  },
  nearbyPill: {
    minHeight: 44,
    maxWidth: '68%',
    paddingHorizontal: 13,
    borderRadius: 22,
    borderWidth: 1,
  },
  nearbyText: {
    marginLeft: 7,
  },
  refreshButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlDisabled: {
    opacity: 0.62,
  },
  locationError: {
    position: 'absolute',
    left: 54,
    right: 54,
    top: '33%',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  locationRetry: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
});
