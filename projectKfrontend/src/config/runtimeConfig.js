const runtimeGlobal = typeof global !== 'undefined' ? global : {};

const runtimeBuckets = [
  runtimeGlobal?.process?.env || {},
  runtimeGlobal?.__VOICE_DROP_CONFIG || {},
  runtimeGlobal?.__PROJECTK_CONFIG || {},
  runtimeGlobal || {},
];

const normalize = (value) => {
  if (value === null || typeof value === 'undefined') {
    return '';
  }
  return `${value}`.trim();
};

export const getRuntimeValue = (keys = [], fallback = '') => {
  for (const key of keys) {
    if (!key) {
      continue;
    }

    for (const bucket of runtimeBuckets) {
      const raw = normalize(bucket?.[key]);
      if (raw) {
        return raw;
      }
    }
  }

  return normalize(fallback);
};

export const getRuntimeNumber = (keys = [], fallback) => {
  const value = getRuntimeValue(keys, '');
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const getRuntimeBoolean = (keys = [], fallback = false) => {
  const value = getRuntimeValue(keys, '');
  if (!value) {
    return Boolean(fallback);
  }

  const normalized = value.toLowerCase();
  if (['1', 'true', 'yes', 'on', 'enabled'].includes(normalized)) {
    return true;
  }
  if (['0', 'false', 'no', 'off', 'disabled'].includes(normalized)) {
    return false;
  }

  return Boolean(fallback);
};

export const getRuntimeJson = (keys = [], fallback = null) => {
  const value = getRuntimeValue(keys, '');
  if (!value) {
    return fallback;
  }

  try {
    return JSON.parse(value);
  } catch (_error) {
    return fallback;
  }
};

export const getRuntimeGlobal = () => runtimeGlobal;
