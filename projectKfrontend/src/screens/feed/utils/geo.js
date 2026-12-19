const toRad = (value) => (value * Math.PI) / 180;
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export const getDistanceMeters = (lat1, lon1, lat2, lon2) => {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

export const formatDistanceLabel = (meters, unit = 'mi') => {
  if (!Number.isFinite(meters)) {
    return '';
  }

  const normalizedUnit = `${unit || 'mi'}`.toLowerCase();
  if (normalizedUnit === 'km') {
    if (meters < 1000) {
      return `${Math.round(meters)}m away`;
    }
    return `${(meters / 1000).toFixed(1)}km away`;
  }

  const miles = meters / 1609.344;
  if (miles < 0.2) {
    return `${Math.round(meters)}m away`;
  }
  return `${miles.toFixed(1)}mi away`;
};

export const normalizeLongitude = (lng) => {
  let normalized = lng;

  while (normalized > 180) {
    normalized -= 360;
  }

  while (normalized < -180) {
    normalized += 360;
  }

  return normalized;
};

export const getBoundsFromRegion = (region) => {
  const latHalf = region.latitudeDelta / 2;
  const lngHalf = region.longitudeDelta / 2;

  return {
    northEast: {
      lat: clamp(region.latitude + latHalf, -90, 90),
      lng: normalizeLongitude(region.longitude + lngHalf),
    },
    southWest: {
      lat: clamp(region.latitude - latHalf, -90, 90),
      lng: normalizeLongitude(region.longitude - lngHalf),
    },
  };
};

export const getLocationFromDrop = (drop) => {
  const coordinates = drop?.location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) {
    return null;
  }

  const [longitude, latitude] = coordinates;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return {
    latitude,
    longitude,
  };
};
