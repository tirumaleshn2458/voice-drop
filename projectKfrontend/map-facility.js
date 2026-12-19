import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  PermissionsAndroid,
  Platform,
  Text,
  SafeAreaView,
  Alert,
} from 'react-native';
import MapView, { Marker, AnimatedRegion, PROVIDER_GOOGLE } from 'react-native-maps';
import Geolocation from 'react-native-geolocation-service';

const DEFAULT_REGION = {
  latitude: 37.78825,
  longitude: -122.4324,
  latitudeDelta: 0.01,
  longitudeDelta: 0.01,
};

export default function App() {
  const mapRef = useRef(null);
  const watchIdRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const markerRef = useRef(
    new AnimatedRegion({
      latitude: DEFAULT_REGION.latitude,
      longitude: DEFAULT_REGION.longitude,
      latitudeDelta: DEFAULT_REGION.latitudeDelta,
      longitudeDelta: DEFAULT_REGION.longitudeDelta,
    })
  ).current;

  // 🔥 Ask permission properly
  const requestLocationPermission = async () => {
    if (Platform.OS === 'ios') {
      const status = await Geolocation.requestAuthorization('whenInUse');
      return status === 'granted';
    }

    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'Location Permission',
          message: 'Allow access to your location for live tracking',
          buttonPositive: 'Allow',
          buttonNegative: 'Deny',
        }
      );

      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
      return false;
    }
  };

  const moveMarker = (latitude, longitude) => {
    markerRef.timing({
      latitude,
      longitude,
      duration: 800,
      useNativeDriver: false,
    }).start();
  };

  const updateLocation = (latitude, longitude) => {
    const region = {
      latitude,
      longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    };

    moveMarker(latitude, longitude);

    if (mapRef.current) {
      mapRef.current.animateToRegion(region, 800);
    }
  };

  const startTracking = async () => {
    const hasPermission = await requestLocationPermission();

    if (!hasPermission) {
      setLoading(false);
      setError('Permission denied');
      Alert.alert(
        'Permission Required',
        'Please enable location permission in settings'
      );
      return;
    }

    // ✅ Get current location first
    Geolocation.getCurrentPosition(
      position => {
        const { latitude, longitude } = position.coords;
        updateLocation(latitude, longitude);
        setLoading(false);
      },
      err => {
        setLoading(false);
        setError(err.message);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      }
    );

    // ✅ Start live tracking
    watchIdRef.current = Geolocation.watchPosition(
      position => {
        const { latitude, longitude } = position.coords;
        updateLocation(latitude, longitude);
      },
      err => {
        setError(err.message);
      },
      {
        enableHighAccuracy: true,
        distanceFilter: 3,
        interval: 2000,
        fastestInterval: 1000,
      }
    );
  };

  useEffect(() => {
    startTracking();

    return () => {
      if (watchIdRef.current !== null) {
        Geolocation.clearWatch(watchIdRef.current);
      }
      Geolocation.stopObserving();
    };
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.OS === 'ios' ? PROVIDER_GOOGLE : undefined}
        initialRegion={DEFAULT_REGION}
        showsUserLocation={true}
        showsMyLocationButton={true}
      >
        <Marker.Animated
          coordinate={markerRef}
          title="You"
          description="Live location"
        />
      </MapView>

      {loading && (
        <View style={styles.box}>
          <Text>Getting location...</Text>
        </View>
      )}

      {!!error && !loading && (
        <View style={styles.box}>
          <Text style={{ color: 'red' }}>{error}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  box: {
    position: 'absolute',
    top: 60,
    left: 16,
    right: 16,
    padding: 12,
    backgroundColor: 'white',
    borderRadius: 10,
    elevation: 3,
  },
});
