import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { APP_CONFIG, APP_THEME_DEFAULT_MODE } from '../config';
import {
  changePassword,
  deactivateAccount,
  deleteAccount,
  fetchBlockedUsers,
  fetchMutedUsers,
  fetchSettings,
  logoutAllDevices,
  requestEmailUpdateCode,
  updateEmailAddress,
  updateSettings,
  verifyEmailUpdateCode,
} from '../services/settings/settingsApi';

const LOCAL_PREFERENCES_KEY = 'projectk.local_preferences';
const AUTH_KEYS = new Set([
  'projectk.access_token',
  'projectk.refresh_token',
  'projectk.session',
]);

const DEFAULT_SETTINGS = {
  privacy: {
    profile_visibility: 'public',
  },
  notifications: {
    likes: true,
    followers: true,
    nearby_activity: true,
    safety_alerts: true,
  },
  location: {
    location_access: true,
    precision: 'precise',
    auto_center_map: true,
    explore_radius_meters: 100,
    distance_unit: 'mi',
  },
  appearance: {
    theme_mode: APP_THEME_DEFAULT_MODE,
    reduce_motion: false,
  },
  storage: {
    data_saver: false,
    preload_on_wifi: true,
  },
  support: {
    help_center_url: APP_CONFIG.urls.helpCenterUrl,
    contact_support_url: APP_CONFIG.urls.contactSupportUrl,
    report_bug_url: APP_CONFIG.urls.reportBugUrl,
    feature_request_url: APP_CONFIG.urls.featureRequestUrl,
  },
  about: {
    version: '',
    terms_url: APP_CONFIG.urls.termsUrl,
    privacy_url: APP_CONFIG.urls.privacyUrl,
    open_source_licenses_url: APP_CONFIG.urls.openSourceLicensesUrl,
  },
  account: {
    username: '',
    email: '',
    full_name: null,
    emoji: '🎙️',
    membership_label: `${APP_CONFIG.branding.appName} MEMBER`.toUpperCase(),
  },
};

const mergeDeep = (base, patch) => {
  const output = { ...(base || {}) };
  const nextPatch = patch || {};

  Object.keys(nextPatch).forEach((key) => {
    const value = nextPatch[key];
    const current = output[key];
    if (value && typeof value === 'object' && !Array.isArray(value) && current && typeof current === 'object' && !Array.isArray(current)) {
      output[key] = mergeDeep(current, value);
      return;
    }
    output[key] = value;
  });

  return output;
};

const ensureSettingsShape = (payload) => {
  return mergeDeep(DEFAULT_SETTINGS, payload || {});
};

const toThemeMode = (value) => {
  const normalized = `${value || ''}`.trim().toLowerCase();
  if (normalized === 'light' || normalized === 'dark' || normalized === 'system') {
    return normalized;
  }
  return APP_THEME_DEFAULT_MODE;
};

const isRemovableCacheKey = (key) => {
  if (!key) {
    return false;
  }

  if (AUTH_KEYS.has(key)) {
    return false;
  }

  if (key === LOCAL_PREFERENCES_KEY) {
    return false;
  }

  return true;
};

const estimateBytes = (value) => {
  if (typeof value !== 'string') {
    return 0;
  }

  return value.length * 2;
};

const loadLocalPreferences = async () => {
  const raw = await AsyncStorage.getItem(LOCAL_PREFERENCES_KEY);
  if (!raw) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_error) {
    return {};
  }
};

const saveLocalPreferences = async (preferences) => {
  const payload = {
    theme_mode: toThemeMode(preferences?.theme_mode),
    reduce_motion: Boolean(preferences?.reduce_motion),
  };

  await AsyncStorage.setItem(LOCAL_PREFERENCES_KEY, JSON.stringify(payload));
};

const SETTINGS_FRESH_TTL_MS = Math.max(
  1000,
  Number(APP_CONFIG?.behavior?.settingsFreshTtlMs || 60000),
);
const SETTINGS_FAILURE_COOLDOWN_MS = Math.max(
  1000,
  Number(APP_CONFIG?.behavior?.settingsFailureCooldownMs || 15000),
);
const SETTINGS_ERROR_MESSAGE_DEFAULT = 'Unable to load settings';

export const useSettingsStore = create((set, get) => ({
  status: 'idle',
  error: '',
  initializedLocal: false,
  currentLoadPromise: null,
  lastLoadedAtMs: 0,
  lastFailedAtMs: 0,
  consecutiveFailures: 0,
  settings: ensureSettingsShape(DEFAULT_SETTINGS),
  cacheSizeBytes: 0,
  blockedUsers: [],
  mutedUsers: [],
  blockedUsersCursor: null,
  mutedUsersCursor: null,
  loadingBlockedUsers: false,
  loadingMutedUsers: false,

  bootstrapLocalPreferences: async () => {
    if (get().initializedLocal) {
      return;
    }

    const local = await loadLocalPreferences();
    if (Object.keys(local).length === 0) {
      set({ initializedLocal: true });
      return;
    }

    set((state) => ({
      initializedLocal: true,
      settings: mergeDeep(state.settings, {
        appearance: {
          theme_mode: toThemeMode(local.theme_mode),
          reduce_motion: Boolean(local.reduce_motion),
        },
      }),
    }));
  },

  loadSettings: async (options = {}) => {
    const force = Boolean(options?.force);
    const ignoreCooldown = Boolean(options?.ignoreCooldown);
    const nowMs = Date.now();
    const state = get();

    if (state.currentLoadPromise) {
      return state.currentLoadPromise;
    }

    const lastLoadedAtMs = Number(state.lastLoadedAtMs || 0);
    const lastFailedAtMs = Number(state.lastFailedAtMs || 0);
    if (!force && lastLoadedAtMs > 0 && (nowMs - lastLoadedAtMs) < SETTINGS_FRESH_TTL_MS) {
      return state.settings;
    }

    if (
      !force &&
      !ignoreCooldown &&
      lastFailedAtMs > 0 &&
      (nowMs - lastFailedAtMs) < SETTINGS_FAILURE_COOLDOWN_MS
    ) {
      const cooldownError = new Error(state.error || SETTINGS_ERROR_MESSAGE_DEFAULT);
      cooldownError.reason = 'settings-cooldown';
      throw cooldownError;
    }

    set({
      status: 'loading',
      error: '',
    });

    const loadPromise = (async () => {
      try {
        const payload = await fetchSettings();
        const merged = ensureSettingsShape(payload);
        await saveLocalPreferences(merged.appearance);
        set({
          status: 'ready',
          error: '',
          settings: merged,
          lastLoadedAtMs: Date.now(),
          lastFailedAtMs: 0,
          consecutiveFailures: 0,
        });
        return merged;
      } catch (error) {
        set((previous) => ({
          status: 'error',
          error: error?.message || SETTINGS_ERROR_MESSAGE_DEFAULT,
          lastFailedAtMs: Date.now(),
          consecutiveFailures: Number(previous?.consecutiveFailures || 0) + 1,
        }));
        throw error;
      } finally {
        set({ currentLoadPromise: null });
      }
    })();

    set({ currentLoadPromise: loadPromise });
    return loadPromise;
  },

  patchSettings: async (patch) => {
    const previous = get().settings;
    const optimistic = ensureSettingsShape(mergeDeep(previous, patch || {}));

    set({ settings: optimistic, error: '' });

    try {
      const payload = await updateSettings(patch || {});
      const merged = ensureSettingsShape(payload);
      await saveLocalPreferences(merged.appearance);
      set({
        settings: merged,
        status: 'ready',
        lastLoadedAtMs: Date.now(),
        lastFailedAtMs: 0,
        consecutiveFailures: 0,
      });
      return merged;
    } catch (error) {
      set({ settings: previous, error: error?.message || 'Unable to update settings' });
      throw error;
    }
  },

  updateAppearanceLocally: async (patch) => {
    const next = ensureSettingsShape(
      mergeDeep(get().settings, {
        appearance: {
          ...(patch || {}),
        },
      }),
    );

    await saveLocalPreferences(next.appearance);
    set({ settings: next });
    return next;
  },

  refreshCacheSize: async () => {
    const keys = await AsyncStorage.getAllKeys();
    const removable = keys.filter(isRemovableCacheKey);

    if (removable.length === 0) {
      set({ cacheSizeBytes: 0 });
      return 0;
    }

    const values = await AsyncStorage.multiGet(removable);
    let total = 0;
    values.forEach(([key, value]) => {
      total += estimateBytes(key);
      total += estimateBytes(value);
    });

    set({ cacheSizeBytes: total });
    return total;
  },

  clearCache: async () => {
    const keys = await AsyncStorage.getAllKeys();
    const removable = keys.filter(isRemovableCacheKey);

    if (removable.length > 0) {
      await AsyncStorage.multiRemove(removable);
    }

    set({ cacheSizeBytes: 0 });
    return true;
  },

  loadBlockedUsers: async ({ cursor = null, reset = false } = {}) => {
    set({ loadingBlockedUsers: true });
    try {
      const response = await fetchBlockedUsers({ cursor, limit: 25 });
      const items = Array.isArray(response?.items) ? response.items : [];
      const nextCursor = response?.next_cursor || null;

      set((state) => ({
        blockedUsers: reset ? items : [...state.blockedUsers, ...items],
        blockedUsersCursor: nextCursor,
        loadingBlockedUsers: false,
      }));

      return {
        items,
        nextCursor,
      };
    } catch (error) {
      set({ loadingBlockedUsers: false, error: error?.message || 'Unable to load blocked users' });
      throw error;
    }
  },

  loadMutedUsers: async ({ cursor = null, reset = false } = {}) => {
    set({ loadingMutedUsers: true });
    try {
      const response = await fetchMutedUsers({ cursor, limit: 25 });
      const items = Array.isArray(response?.items) ? response.items : [];
      const nextCursor = response?.next_cursor || null;

      set((state) => ({
        mutedUsers: reset ? items : [...state.mutedUsers, ...items],
        mutedUsersCursor: nextCursor,
        loadingMutedUsers: false,
      }));

      return {
        items,
        nextCursor,
      };
    } catch (error) {
      set({ loadingMutedUsers: false, error: error?.message || 'Unable to load muted users' });
      throw error;
    }
  },

  performChangePassword: async ({ currentPassword, newPassword }) => {
    return changePassword({ currentPassword, newPassword });
  },

  performRequestEmailUpdateCode: async ({ email }) => {
    return requestEmailUpdateCode({ email });
  },

  performVerifyEmailUpdateCode: async ({ email, otp }) => {
    return verifyEmailUpdateCode({ email, otp });
  },

  performUpdateEmail: async ({ email, emailVerificationToken }) => {
    const response = await updateEmailAddress({ email, emailVerificationToken });
    set((state) => ({
      settings: mergeDeep(state.settings, {
        account: {
          email: response?.email || email,
        },
      }),
    }));
    return response;
  },

  performDeactivateAccount: async () => {
    return deactivateAccount();
  },

  performDeleteAccount: async () => {
    return deleteAccount();
  },

  performLogoutAllDevices: async () => {
    return logoutAllDevices();
  },

  resetForLogout: () => {
    set({
      status: 'idle',
      error: '',
      currentLoadPromise: null,
      lastLoadedAtMs: 0,
      lastFailedAtMs: 0,
      consecutiveFailures: 0,
      settings: ensureSettingsShape(DEFAULT_SETTINGS),
      blockedUsers: [],
      mutedUsers: [],
      blockedUsersCursor: null,
      mutedUsersCursor: null,
      loadingBlockedUsers: false,
      loadingMutedUsers: false,
      cacheSizeBytes: 0,
    });
  },
}));
