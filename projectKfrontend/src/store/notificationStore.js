import { create } from 'zustand';

import {
  fetchNotificationUnreadCount,
  fetchNotifications,
  mapLegacyNotificationSettingsToPreferences,
  markNotificationsRead,
  registerNotificationDeviceToken,
  updateNotificationPreferences,
} from '../services/notifications/notificationApi';

const DEFAULT_LIMIT = 20;

export const useNotificationStore = create((set, get) => ({
  status: 'idle',
  error: '',
  items: [],
  nextCursor: null,
  unreadCount: 0,
  hasNewSinceLastOpen: false,
  lastOpenedUnreadCount: 0,
  lastInboxOpenedAtMs: 0,
  loadingMore: false,
  markingRead: false,
  pendingFeedNotificationTap: null,

  loadNotifications: async ({ reset = false, limit = DEFAULT_LIMIT } = {}) => {
    const state = get();
    if (state.status === 'loading' && !reset) {
      return;
    }

    const cursor = reset ? null : state.nextCursor;

    set({
      status: 'loading',
      error: '',
      loadingMore: !reset,
    });

    try {
      const response = await fetchNotifications({ cursor, limit });
      const incomingItems = Array.isArray(response?.items) ? response.items : [];
      const nextCursor = response?.next_cursor || null;

      set((previous) => ({
        status: 'ready',
        error: '',
        nextCursor,
        loadingMore: false,
        items: reset ? incomingItems : [...previous.items, ...incomingItems],
      }));

      return incomingItems;
    } catch (error) {
      set({
        status: 'error',
        error: error?.message || 'Unable to load notifications',
        loadingMore: false,
      });
      throw error;
    }
  },

  loadMoreNotifications: async () => {
    const state = get();
    if (!state.nextCursor || state.loadingMore || state.status === 'loading') {
      return;
    }

    return get().loadNotifications({ reset: false });
  },

  refreshUnreadCount: async () => {
    try {
      const response = await fetchNotificationUnreadCount();
      const count = Number(response?.count || 0);
      const normalized = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
      set((state) => {
        const hasNewSinceLastOpen = Boolean(
          state.hasNewSinceLastOpen ||
            normalized > state.lastOpenedUnreadCount ||
            normalized > state.unreadCount
        );

        return {
          unreadCount: normalized,
          hasNewSinceLastOpen,
        };
      });
      return normalized;
    } catch (_error) {
      return get().unreadCount;
    }
  },

  markInboxOpened: () => {
    set((state) => ({
      hasNewSinceLastOpen: false,
      lastOpenedUnreadCount: Math.max(0, Number(state.unreadCount || 0)),
      lastInboxOpenedAtMs: Date.now(),
    }));
  },

  setPendingFeedNotificationTap: (payload) => {
    set({
      pendingFeedNotificationTap: payload || {
        queuedAtMs: Date.now(),
      },
    });
  },

  consumePendingFeedNotificationTap: () => {
    const payload = get().pendingFeedNotificationTap;
    if (!payload) {
      return null;
    }
    set({ pendingFeedNotificationTap: null });
    return payload;
  },

  markRead: async ({ notificationIds = [], markAll = false } = {}) => {
    set({ markingRead: true, error: '' });

    try {
      const response = await markNotificationsRead({
        notificationIds,
        markAll,
      });

      set((state) => {
        const ids = new Set(Array.isArray(notificationIds) ? notificationIds : []);
        const nowIso = new Date().toISOString();
        const nextItems = state.items.map((item) => {
          if (item?.read_at) {
            return item;
          }

          if (markAll || ids.has(item?.id)) {
            return {
              ...item,
              read_at: nowIso,
              updated_at: nowIso,
            };
          }

          return item;
        });

        return {
          items: nextItems,
          unreadCount: markAll
            ? 0
            : Math.max(0, state.unreadCount - Math.max(0, Number(response?.updated || 0))),
          markingRead: false,
        };
      });

      return response;
    } catch (error) {
      set({ markingRead: false, error: error?.message || 'Unable to update notifications' });
      throw error;
    }
  },

  syncLegacyNotificationPreferences: async (legacyNotifications) => {
    const payload = mapLegacyNotificationSettingsToPreferences(legacyNotifications);
    if (!payload || Object.keys(payload).length === 0) {
      return null;
    }

    try {
      return await updateNotificationPreferences(payload);
    } catch (_error) {
      return null;
    }
  },

  registerDeviceToken: async (payload) => {
    try {
      return await registerNotificationDeviceToken(payload);
    } catch (_error) {
      return null;
    }
  },

  resetForLogout: () => {
    set({
      status: 'idle',
      error: '',
      items: [],
      nextCursor: null,
      unreadCount: 0,
      hasNewSinceLastOpen: false,
      lastOpenedUnreadCount: 0,
      lastInboxOpenedAtMs: 0,
      loadingMore: false,
      markingRead: false,
      pendingFeedNotificationTap: null,
    });
  },
}));
