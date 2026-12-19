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
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { RView } from '../../../RivalarcUI/components/RView';
import { RIcon } from '../../../RivalarcUI/components/RIcon';
import { useTheme } from '../../../customStyles/main';
import { shouldUseGoogleMapsProvider } from '../../../utils/mapProvider';
import { APP_CONFIG } from '../../../config';
import { VOICE_DROP_GOOGLE_DARK_STYLE } from '../../../config/googleMapStyle';
import { getBoundsFromRegion, getDistanceMeters, getLocationFromDrop } from '../utils/geo';

const USER_RADIUS_METERS = 100;
const BOUNDS_DEBOUNCE_MS = 1200;
const CENTER_FOCUS_LATITUDE_DELTA = 0.02;
const CENTER_FOCUS_LONGITUDE_DELTA = 0.02;
const REGION_COORDINATE_EPSILON = 0.00008;
const REGION_DELTA_EPSILON = 0.00015;
const VIEWPORT_PADDING_FACTOR = 0.2;
const MAP_ATTRIBUTION_PADDING = Object.freeze({
  top: 0,
  right: 0,
  bottom: 58,
  left: 0,
});
const MAP_RENDER_DETAIL = Object.freeze({
  low: Object.freeze({
    minLongitudeDelta: 0.12,
    maxDropMarkers: 8,
    maxVisibleHotspots: 6,
    showHotspotRings: false,
  }),
  medium: Object.freeze({
    minLongitudeDelta: 0.05,
    maxDropMarkers: 16,
    maxVisibleHotspots: 12,
    showHotspotRings: true,
  }),
  high: Object.freeze({
    minLongitudeDelta: 0,
    maxDropMarkers: 24,
    maxVisibleHotspots: 16,
    showHotspotRings: true,
  }),
});

const DEFAULT_REGION = {
  latitude: Number(APP_CONFIG?.map?.defaultRegion?.latitude || 41.8781),
  longitude: Number(APP_CONFIG?.map?.defaultRegion?.longitude || -87.6298),
  latitudeDelta: Number(APP_CONFIG?.map?.defaultRegion?.latitudeDelta || CENTER_FOCUS_LATITUDE_DELTA),
  longitudeDelta: Number(APP_CONFIG?.map?.defaultRegion?.longitudeDelta || CENTER_FOCUS_LONGITUDE_DELTA),
};

const buildRegionBounds = (region, paddingFactor = 0) => {
  if (!region) {
    return null;
  }

  const latitude = Number(region.latitude);
  const longitude = Number(region.longitude);
  const latitudeDelta = Math.max(0, Number(region.latitudeDelta || 0));
  const longitudeDelta = Math.max(0, Number(region.longitudeDelta || 0));

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  const latHalf = latitudeDelta / 2;
  const lngHalf = longitudeDelta / 2;
  const paddedLatHalf = latHalf * (1 + paddingFactor);
  const paddedLngHalf = lngHalf * (1 + paddingFactor);

  return {
    north: latitude + paddedLatHalf,
    south: latitude - paddedLatHalf,
    east: longitude + paddedLngHalf,
    west: longitude - paddedLngHalf,
  };
};

const isCoordinateWithinBounds = (latitude, longitude, bounds) => {
  if (!bounds) {
    return true;
  }

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }

  return (
    latitude <= bounds.north &&
    latitude >= bounds.south &&
    longitude <= bounds.east &&
    longitude >= bounds.west
  );
};

const resolveRenderDetail = (region, dataSaver = false) => {
  const longitudeDelta = Math.abs(Number(region?.longitudeDelta || DEFAULT_REGION.longitudeDelta));
  let detail = MAP_RENDER_DETAIL.high;

  if (longitudeDelta >= MAP_RENDER_DETAIL.low.minLongitudeDelta) {
    detail = MAP_RENDER_DETAIL.low;
  } else if (longitudeDelta >= MAP_RENDER_DETAIL.medium.minLongitudeDelta) {
    detail = MAP_RENDER_DETAIL.medium;
  }

  if (!dataSaver) {
    return detail;
  }

  return {
    ...detail,
    maxDropMarkers: Math.max(6, Math.floor(detail.maxDropMarkers * 0.75)),
    maxVisibleHotspots: Math.max(4, Math.floor(detail.maxVisibleHotspots * 0.75)),
  };
};

const buildFocusedRegion = (sourceRegion) => {
  return {
    latitude: sourceRegion.latitude,
    longitude: sourceRegion.longitude,
    latitudeDelta: Math.min(
      sourceRegion.latitudeDelta || CENTER_FOCUS_LATITUDE_DELTA,
      CENTER_FOCUS_LATITUDE_DELTA
    ),
    longitudeDelta: Math.min(
      sourceRegion.longitudeDelta || CENTER_FOCUS_LONGITUDE_DELTA,
      CENTER_FOCUS_LONGITUDE_DELTA
    ),
  };
};

const areLocationsEqual = (previousLocation, nextLocation) => {
  if (previousLocation === nextLocation) {
    return true;
  }

  if (!previousLocation || !nextLocation) {
    return !previousLocation && !nextLocation;
  }

  return (
    previousLocation.latitude === nextLocation.latitude &&
    previousLocation.longitude === nextLocation.longitude &&
    previousLocation.latitudeDelta === nextLocation.latitudeDelta &&
    previousLocation.longitudeDelta === nextLocation.longitudeDelta
  );
};

const areDropsLocationEqual = (previousDrops, nextDrops) => {
  const previous = Array.isArray(previousDrops) ? previousDrops : [];
  const next = Array.isArray(nextDrops) ? nextDrops : [];
  if (previous.length !== next.length) {
    return false;
  }

  for (let index = 0; index < previous.length; index += 1) {
    const previousDrop = previous[index];
    const nextDrop = next[index];
    const previousId = `${previousDrop?._id || `drop-marker-${index}`}`;
    const nextId = `${nextDrop?._id || `drop-marker-${index}`}`;

    if (previousId !== nextId) {
      return false;
    }

    const previousLocation = getLocationFromDrop(previousDrop);
    const nextLocation = getLocationFromDrop(nextDrop);
    if (!previousLocation || !nextLocation) {
      if (previousLocation || nextLocation) {
        return false;
      }
      continue;
    }

    if (
      previousLocation.latitude !== nextLocation.latitude ||
      previousLocation.longitude !== nextLocation.longitude
    ) {
      return false;
    }
  }

  return true;
};

const areMapCorePropsEqual = (previousProps, nextProps) => {
  return (
    previousProps.isActive === nextProps.isActive &&
    previousProps.dataSaver === nextProps.dataSaver &&
    areLocationsEqual(previousProps.location, nextProps.location) &&
    previousProps.locationLoading === nextProps.locationLoading &&
    previousProps.locationError === nextProps.locationError &&
    previousProps.hotspots === nextProps.hotspots &&
    previousProps.hotspotsLoading === nextProps.hotspotsLoading &&
    previousProps.hotspotsError === nextProps.hotspotsError &&
    areDropsLocationEqual(previousProps.drops, nextProps.drops) &&
    previousProps.activeDropId === nextProps.activeDropId &&
    previousProps.userRadiusMeters === nextProps.userRadiusMeters &&
    previousProps.onVisibleBoundsChange === nextProps.onVisibleBoundsChange &&
    previousProps.onMapReady === nextProps.onMapReady &&
    previousProps.overlayTopOffset === nextProps.overlayTopOffset &&
    previousProps.interactionEnabled === nextProps.interactionEnabled &&
    previousProps.liteMode === nextProps.liteMode &&
    previousProps.autoCenterOnInitialLocation === nextProps.autoCenterOnInitialLocation
  );
};

const isRegionRoughlyEqual = (previousRegion, nextRegion) => {
  if (previousRegion === nextRegion) {
    return true;
  }

  if (!previousRegion || !nextRegion) {
    return false;
  }

  return (
    Math.abs(Number(previousRegion.latitude || 0) - Number(nextRegion.latitude || 0)) <=
      REGION_COORDINATE_EPSILON &&
    Math.abs(Number(previousRegion.longitude || 0) - Number(nextRegion.longitude || 0)) <=
      REGION_COORDINATE_EPSILON &&
    Math.abs(Number(previousRegion.latitudeDelta || 0) - Number(nextRegion.latitudeDelta || 0)) <=
      REGION_DELTA_EPSILON &&
    Math.abs(Number(previousRegion.longitudeDelta || 0) - Number(nextRegion.longitudeDelta || 0)) <=
      REGION_DELTA_EPSILON
  );
};

const clampAlpha = (alpha) => {
  if (!Number.isFinite(alpha)) {
    return 0;
  }
  return Math.max(0, Math.min(1, alpha));
};

const scaleAlpha = (baseAlpha, pulseScale) => {
  return clampAlpha(baseAlpha * pulseScale);
};

const hexToRgba = (hexColor, alpha, fallbackRgb = '90,46,213') => {
  const normalized = `${hexColor || ''}`.trim().replace('#', '');
  const rgbaAlpha = clampAlpha(alpha);

  if (![3, 6].includes(normalized.length)) {
    return `rgba(${fallbackRgb}, ${rgbaAlpha})`;
  }

  const expanded = normalized.length === 3
    ? normalized
      .split('')
      .map((part) => `${part}${part}`)
      .join('')
    : normalized;

  const r = Number.parseInt(expanded.slice(0, 2), 16);
  const g = Number.parseInt(expanded.slice(2, 4), 16);
  const b = Number.parseInt(expanded.slice(4, 6), 16);

  if (![r, g, b].every(Number.isFinite)) {
    return `rgba(${fallbackRgb}, ${rgbaAlpha})`;
  }

  return `rgba(${r}, ${g}, ${b}, ${rgbaAlpha})`;
};

const buildUserRadiusLayers = (radius, pulseScale, alphaScale, baseHexColor) => {
  const layers = [
    {
      radius: radius * (0.75 * pulseScale),
      strokeWidth: 1.1,
      strokeColor: hexToRgba(baseHexColor, scaleAlpha(0.5, alphaScale)),
      fillColor: hexToRgba(baseHexColor, scaleAlpha(0.11, alphaScale)),
    },
    {
      radius: radius * pulseScale,
      strokeWidth: 1.8,
      strokeColor: hexToRgba(baseHexColor, scaleAlpha(0.78, alphaScale)),
      fillColor: hexToRgba(baseHexColor, scaleAlpha(0.05, alphaScale)),
    },
  ];
  return layers;
};

const getHotspotCount = (count) => {
  if (!Number.isFinite(count)) {
    return 1;
  }
  return Math.max(1, Math.floor(count));
};

const getHotspotRadiusByCount = (hotspot) => {
  const parsedCount = Number(hotspot?.count);
  const count = getHotspotCount(parsedCount);
  const fallbackRadius = Number.isFinite(hotspot?.radius) ? hotspot.radius : 120;
  const countRadius = Math.min(360, Math.max(40, 10 + (count * 13)));
  return Number.isFinite(parsedCount) ? countRadius : fallbackRadius;
};

const getHotspotVisualByCount = (count) => {
  const safeCount = getHotspotCount(Number(count));
  const intensity = Math.min(1, safeCount / 14);
  const badgeHeight = safeCount >= 100 ? 28 : safeCount >= 10 ? 24 : 20;
  const badgeFontSize = safeCount >= 100 ? 10 : 9;
  const badgeMinWidth = safeCount >= 100 ? 28 : safeCount >= 10 ? 24 : 20;

  return {
    strokeAlpha: 0.54 + (intensity * 0.26),
    fillAlpha: 0.12 + (intensity * 0.1),
    badgeHeight,
    badgeMinWidth,
    badgeBorderRadius: badgeHeight / 2,
    badgeFontSize,
    badgePaddingHorizontal: safeCount >= 10 ? 6 : 5,
    countLabel: safeCount > 999 ? '999+' : `${safeCount}`,
  };
};

const MapCoreBase = ({
  isActive = true,
  dataSaver = false,
  location,
  locationLoading,
  locationError,
  hotspots = [],
  hotspotsLoading,
  hotspotsError,
  drops = [],
  activeDropId = null,
  userRadiusMeters = USER_RADIUS_METERS,
  onVisibleBoundsChange,
  onMapReady,
  overlayTopOffset = 16,
  interactionEnabled = true,
  liteMode,
  autoCenterOnInitialLocation = true,
}, ref) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const mapRef = useRef(null);
  const debounceRef = useRef(null);
  const suppressNextRegionFetchRef = useRef(false);
  const hasCenteredMapRef = useRef(false);
  const currentRegionRef = useRef(DEFAULT_REGION);
  const [activeRegion, setActiveRegion] = useState(DEFAULT_REGION);

  useEffect(() => {
    if (!location) {
      return;
    }

    if (!hasCenteredMapRef.current && autoCenterOnInitialLocation) {
      const targetRegion = buildFocusedRegion({
        latitude: location.latitude,
        longitude: location.longitude,
        latitudeDelta: location.latitudeDelta || DEFAULT_REGION.latitudeDelta,
        longitudeDelta: location.longitudeDelta || DEFAULT_REGION.longitudeDelta,
      });

      currentRegionRef.current = targetRegion;
      setActiveRegion(targetRegion);
      if (isActive) {
        mapRef.current?.animateToRegion(targetRegion, 500);
      }
      hasCenteredMapRef.current = true;
    }
  }, [autoCenterOnInitialLocation, isActive, location]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const renderDetail = useMemo(() => {
    return resolveRenderDetail(activeRegion, dataSaver);
  }, [activeRegion, dataSaver]);

  const activeRegionBounds = useMemo(() => {
    return buildRegionBounds(activeRegion, VIEWPORT_PADDING_FACTOR);
  }, [activeRegion]);

  const dropMarkers = useMemo(() => {
    const normalizedMarkers = drops
      .map((drop, index) => {
        const dropLocation = getLocationFromDrop(drop);
        if (!dropLocation) {
          return null;
        }

        const dropId = drop?._id || `drop-marker-${index}`;
        return {
          id: `${dropId}`,
          latitude: dropLocation.latitude,
          longitude: dropLocation.longitude,
          distanceFromUser: location
            ? getDistanceMeters(
              location.latitude,
              location.longitude,
              dropLocation.latitude,
              dropLocation.longitude
            )
            : Number.POSITIVE_INFINITY,
        };
      })
      .filter(Boolean);

    const inViewportMarkers = normalizedMarkers.filter((marker) =>
      isCoordinateWithinBounds(marker.latitude, marker.longitude, activeRegionBounds)
    );
    const markerPool = inViewportMarkers.length > 0 ? inViewportMarkers : normalizedMarkers;
    const normalizedActiveDropId = `${activeDropId || ''}`.trim();
    const activeMarker = normalizedActiveDropId
      ? markerPool.find((marker) => marker.id === normalizedActiveDropId) || null
      : null;

    const sortedByDistance = location
      ? [...markerPool].sort(
        (first, second) => first.distanceFromUser - second.distanceFromUser
      )
      : markerPool;

    const maxWithoutActive = Math.max(
      1,
      renderDetail.maxDropMarkers - (activeMarker ? 1 : 0)
    );
    const trimmed = sortedByDistance.slice(0, maxWithoutActive);
    if (activeMarker && !trimmed.some((marker) => marker.id === activeMarker.id)) {
      return [activeMarker, ...trimmed.slice(0, renderDetail.maxDropMarkers - 1)];
    }
    return trimmed.slice(0, renderDetail.maxDropMarkers);
  }, [activeDropId, activeRegionBounds, drops, location, renderDetail.maxDropMarkers]);

  const visibleHotspots = useMemo(() => {
    if (!Array.isArray(hotspots) || hotspots.length === 0) {
      return [];
    }

    const inViewportHotspots = hotspots.filter((hotspot) =>
      isCoordinateWithinBounds(
        Number(hotspot?.latitude),
        Number(hotspot?.longitude),
        activeRegionBounds
      )
    );
    const hotspotPool = inViewportHotspots.length > 0 ? inViewportHotspots : hotspots;

    if (!location) {
      return hotspotPool.slice(0, renderDetail.maxVisibleHotspots);
    }

    return hotspotPool.filter((hotspot) => {
      if (!Number.isFinite(hotspot?.latitude) || !Number.isFinite(hotspot?.longitude)) {
        return false;
      }

      const distanceFromUser = getDistanceMeters(
        location.latitude,
        location.longitude,
        hotspot.latitude,
        hotspot.longitude
      );

      return distanceFromUser > userRadiusMeters;
    }).slice(0, renderDetail.maxVisibleHotspots);
  }, [activeRegionBounds, hotspots, location, renderDetail.maxVisibleHotspots, userRadiusMeters]);

  const userRadiusLayers = useMemo(() => {
    if (!location) {
      return [];
    }

    const layers = buildUserRadiusLayers(
      userRadiusMeters,
      1,
      1,
      colors?.mapMarker || '#78D6BE'
    );

    if (dataSaver) {
      return layers.slice(1);
    }

    return layers;
  }, [colors?.mapMarker, dataSaver, location, userRadiusMeters]);

  const overlays = useMemo(() => {
    if (locationLoading) {
      return 'Getting location...';
    }

    if (locationError) {
      return locationError;
    }

    if (hotspotsError) {
      return hotspotsError;
    }

    if (hotspotsLoading && (!hotspots || hotspots.length === 0)) {
      return 'Loading hotspots...';
    }

    if (!hotspotsLoading && !hotspotsError && visibleHotspots.length === 0 && drops.length === 0) {
      return 'No audio drops in this view';
    }

    return '';
  }, [drops.length, hotspots, hotspotsError, hotspotsLoading, locationError, locationLoading, visibleHotspots.length]);

  const scheduleBoundsFetch = useCallback((region, force = false) => {
    if (!isActive || !onVisibleBoundsChange || !region) {
      return;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      onVisibleBoundsChange(getBoundsFromRegion(region), { force });
    }, BOUNDS_DEBOUNCE_MS);
  }, [isActive, onVisibleBoundsChange]);

  const handleRegionChangeComplete = useCallback((region) => {
    if (!isActive || !region) {
      return;
    }
    if (isRegionRoughlyEqual(currentRegionRef.current, region)) {
      return;
    }
    currentRegionRef.current = region;
    setActiveRegion(region);
    if (suppressNextRegionFetchRef.current) {
      suppressNextRegionFetchRef.current = false;
      return;
    }
    scheduleBoundsFetch(region, false);
  }, [isActive, scheduleBoundsFetch]);

  const handleMapReady = useCallback(() => {
    scheduleBoundsFetch(currentRegionRef.current, false);
    onMapReady?.();
  }, [onMapReady, scheduleBoundsFetch]);

  useImperativeHandle(ref, () => ({
    centerOnUser: (targetLocation) => {
      const activeLocation = targetLocation || location;
      if (!activeLocation) {
        return false;
      }

      const nextRegion = buildFocusedRegion({
        latitude: activeLocation.latitude,
        longitude: activeLocation.longitude,
        latitudeDelta: activeLocation.latitudeDelta || DEFAULT_REGION.latitudeDelta,
        longitudeDelta: activeLocation.longitudeDelta || DEFAULT_REGION.longitudeDelta,
      });

      currentRegionRef.current = nextRegion;
      setActiveRegion(nextRegion);
      if (isActive) {
        suppressNextRegionFetchRef.current = true;
        mapRef.current?.animateToRegion(nextRegion, 500);
      } else {
        suppressNextRegionFetchRef.current = false;
      }
      scheduleBoundsFetch(nextRegion, true);
      return true;
    },
    refreshVisibleBounds: () => {
      scheduleBoundsFetch(currentRegionRef.current, true);
      return true;
    },
    captureSnapshot: async (options = {}) => {
      if (!mapRef.current?.takeSnapshot) {
        return null;
      }
      return mapRef.current.takeSnapshot({
        width: Math.max(1, Math.round(Number(options?.width || 0))) || undefined,
        height: Math.max(1, Math.round(Number(options?.height || 0))) || undefined,
        region: currentRegionRef.current,
        format: 'png',
        quality: 0.9,
        result: 'file',
      });
    },
  }), [isActive, location, scheduleBoundsFetch]);

  return (
    <RView flex1>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={shouldUseGoogleMapsProvider() ? PROVIDER_GOOGLE : undefined}
        userInterfaceStyle="dark"
        customMapStyle={VOICE_DROP_GOOGLE_DARK_STYLE}
        initialRegion={DEFAULT_REGION}
        mapPadding={MAP_ATTRIBUTION_PADDING}
        showsUserLocation={false}
        showsMyLocationButton={false}
        liteMode={
          Platform.OS === 'android' &&
          (typeof liteMode === 'boolean' ? liteMode : !interactionEnabled)
        }
        scrollEnabled={isActive && interactionEnabled}
        zoomEnabled={isActive && interactionEnabled}
        pitchEnabled={isActive && interactionEnabled}
        rotateEnabled={isActive && interactionEnabled}
        toolbarEnabled={false}
        onMapReady={handleMapReady}
        onRegionChangeComplete={isActive ? handleRegionChangeComplete : undefined}
      >
        {location && (
          userRadiusLayers.map((layer, index) => (
            <Circle
              key={`user-radius-layer-${index}`}
              center={{
                latitude: location.latitude,
                longitude: location.longitude,
              }}
              radius={layer.radius}
              strokeWidth={layer.strokeWidth}
              strokeColor={layer.strokeColor}
              fillColor={layer.fillColor}
            />
          ))
        )}

        {dropMarkers.map((dropMarker) => (
          <Marker
            key={dropMarker.id}
            coordinate={{
              latitude: dropMarker.latitude,
              longitude: dropMarker.longitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false}
          >
            <RIcon name="audio-wave" size={25} color="mapOverlayStroke" />
          </Marker>
        ))}

        {visibleHotspots.map((hotspot) => {
          const visual = getHotspotVisualByCount(hotspot?.count);
          return (
            <React.Fragment key={hotspot.id}>
              {renderDetail.showHotspotRings && (
                <Circle
                  center={{
                    latitude: hotspot.latitude,
                    longitude: hotspot.longitude,
                  }}
                  radius={getHotspotRadiusByCount(hotspot)}
                  strokeWidth={1.2}
                  strokeColor={hexToRgba(colors?.mapMarker || '#78D6BE', visual.strokeAlpha)}
                  fillColor={hexToRgba(colors?.mapMarker || '#78D6BE', visual.fillAlpha)}
                />
              )}

              <Marker
                coordinate={{
                  latitude: hotspot.latitude,
                  longitude: hotspot.longitude,
                }}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
              >
                <View
                  style={[
                    styles.hotspotBadge,
                    {
                      height: visual.badgeHeight,
                      minWidth: visual.badgeMinWidth,
                      borderRadius: visual.badgeBorderRadius,
                      paddingHorizontal: visual.badgePaddingHorizontal,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.hotspotCount,
                      {
                        fontSize: visual.badgeFontSize,
                      },
                    ]}
                  >
                    {visual.countLabel}
                  </Text>
                </View>
              </Marker>
            </React.Fragment>
          );
        })}
      </MapView>

      {!!overlays && (
        <View style={[styles.infoBanner, { top: overlayTopOffset }]}>
          <Text style={styles.infoText}>{overlays}</Text>
        </View>
      )}
    </RView>
  );
};

const ForwardedMapCore = forwardRef(MapCoreBase);
ForwardedMapCore.displayName = 'MapCore';

export const MapCore = memo(ForwardedMapCore, areMapCorePropsEqual);

const createStyles = (colors = {}) =>
  StyleSheet.create({
    map: {
      flex: 1,
    },
    infoBanner: {
      position: 'absolute',
      top: 16,
      left: 16,
      right: 16,
      borderRadius: 10,
      backgroundColor: colors.mapInfoBannerBg || 'rgba(4,8,20,0.7)',
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    infoText: {
      color: colors.mapInfoBannerText || colors.textHigh || '#FFFFFF',
      fontSize: 12,
    },
    hotspotBadge: {
      minWidth: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.badgeBg || colors.mapMarker || '#78D6BE',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      borderWidth: 1,
      borderColor: colors.mapMarkerBorder || 'rgba(255, 255, 255, 0.75)',
    },
    hotspotCount: {
      color: colors.badgeText || '#FFFFFF',
      fontWeight: '700',
      fontSize: 10,
    },
  });
