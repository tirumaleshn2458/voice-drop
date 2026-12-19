import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RView } from '../../RivalarcUI/components/RView';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { useTheme } from '../../customStyles/main';
import { useSettingsStore } from '../../store/settingsStore';
import { MapCore } from './map/core';
import { useLiveLocation } from './hooks/useLiveLocation';
import {
  NEARBY_DISCOVERY_RADIUS_METERS,
  useDropDiscovery,
} from './hooks/useDropDiscovery';

/**
 * Full-screen map reached from Home. Recording intentionally remains owned by
 * the app-level recording sheet so this screen has no audio or timer listeners.
 */
export default function ExploreScreen() {
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const settings = useSettingsStore((state) => state.settings);
  const [recenterPending, setRecenterPending] = useState(false);
  const mapRef = useRef(null);
  const didBootstrapRef = useRef(false);
  const lastBoundsRef = useRef(null);

  const radiusMeters = Math.max(
    100,
    Number(settings?.location?.explore_radius_meters || NEARBY_DISCOVERY_RADIUS_METERS),
  );
  const locationAccessEnabled = settings?.location?.location_access !== false;
  const locationPrecision =
    settings?.location?.precision === 'approximate' ? 'approximate' : 'precise';

  const {
    location,
    loading: locationLoading,
    error: locationError,
    resolveFeedStartLocation,
    resolveRecenterLocation,
  } = useLiveLocation({
    enabled: locationAccessEnabled,
    precision: locationPrecision,
  });

  const {
    hotspots,
    hotspotsLoading,
    hotspotsError,
    fetchDropHotspots,
    feedDrops,
    fetchInitialNearbyDrops,
    refreshNearbyBoundsDelta,
  } = useDropDiscovery({
    location,
    radiusMeters,
    distanceUnit: settings?.location?.distance_unit || 'mi',
    dataSaver: Boolean(settings?.storage?.data_saver),
    preloadOnWifi: Boolean(settings?.storage?.preload_on_wifi),
  });

  useEffect(() => {
    if (!isFocused || !locationAccessEnabled || didBootstrapRef.current) {
      return;
    }
    didBootstrapRef.current = true;
    resolveFeedStartLocation()
      .then((resolved) => resolved && fetchInitialNearbyDrops(resolved))
      .catch(() => {
        didBootstrapRef.current = false;
      });
  }, [
    fetchInitialNearbyDrops,
    isFocused,
    locationAccessEnabled,
    resolveFeedStartLocation,
  ]);

  const handleBoundsChange = useCallback((bounds, options = {}) => {
    if (!isFocused) {
      return;
    }
    fetchDropHotspots(bounds, options);
    const previousBounds = lastBoundsRef.current;
    lastBoundsRef.current = bounds;
    if (!options?.force && location && previousBounds) {
      refreshNearbyBoundsDelta({
        locationOverride: location,
        previousBounds,
        newBounds: bounds,
      })?.catch?.(() => {});
    }
  }, [fetchDropHotspots, isFocused, location, refreshNearbyBoundsDelta]);

  const handleRecenter = useCallback(async () => {
    if (recenterPending || !isFocused) {
      return;
    }
    setRecenterPending(true);
    try {
      const resolved = await resolveRecenterLocation();
      mapRef.current?.centerOnUser?.(resolved);
    } finally {
      setRecenterPending(false);
    }
  }, [isFocused, recenterPending, resolveRecenterLocation]);

  return (
    <RScreen safe={false} flex1 bg="bgMain">
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
      <RView flex1>
        {isFocused ? (
          <MapCore
            ref={mapRef}
            isActive={isFocused}
            interactionEnabled
            location={location}
            locationLoading={locationLoading}
            locationError={locationError}
            hotspots={hotspots}
            hotspotsLoading={hotspotsLoading}
            hotspotsError={hotspotsError}
            drops={feedDrops}
            userRadiusMeters={radiusMeters}
            onVisibleBoundsChange={handleBoundsChange}
            overlayTopOffset={insets.top + 68}
            autoCenterOnInitialLocation={settings?.location?.auto_center_map !== false}
            dataSaver={Boolean(settings?.storage?.data_saver)}
          />
        ) : (
          <RView flex1 bg="bgMain" />
        )}

        <RTouch
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
          style={[styles.mapControl, styles.backButton, { top: insets.top + 10 }]}
        >
          <RIcon name="nav-back" size={22} color="iconHigh" />
        </RTouch>

        <RTouch
          onPress={handleRecenter}
          disabled={recenterPending}
          accessibilityRole="button"
          accessibilityLabel="Center map on my location"
          accessibilityState={{ disabled: recenterPending, busy: recenterPending }}
          style={[
            styles.mapControl,
            styles.locationButton,
            { bottom: Math.max(insets.bottom, 8) + 92 },
          ]}
        >
          {recenterPending ? (
            <ActivityIndicator size="small" color={colors?.iconHigh || '#F2F5FA'} />
          ) : (
            <RIcon name="gps" size={21} color="iconHigh" />
          )}
        </RTouch>
      </RView>
    </RScreen>
  );
}

const createStyles = (colors = {}) => StyleSheet.create({
  mapControl: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mapControlSurface || 'rgba(8,13,18,0.9)',
    borderWidth: 1,
    borderColor: colors.borderSubtle || 'rgba(148,163,184,0.22)',
    zIndex: 8,
  },
  backButton: {
    left: 16,
  },
  locationButton: {
    right: 18,
  },
});
