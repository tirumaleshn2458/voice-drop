import React from 'react';
import { Linking, Platform, StyleSheet, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';

import { ThemeProvider } from './src/customStyles/main';
import { AppNavigator } from './src/navigation/AppNavigator';
import {
  addNavigationReadyListener,
  navigateSafe,
} from './src/navigation/navigationRef';
import { DS } from './src/RivalarcUI/designSystem';
import { useAuthStore } from './src/store/authStore';
import { useNotificationStore } from './src/store/notificationStore';
import { useSettingsStore } from './src/store/settingsStore';
import { APP_CONFIG, APP_THEME_DEFAULT_MODE } from './src/config';
import {
  handleIncomingDeepLinkUrl,
  handleIncomingNavigationIntent,
  registerDeepLinkNavigationDelegate,
  setDeepLinkAuthState,
  setDeepLinkNavigationReady,
} from './src/navigation/deepLinking';
import {
  addOneSignalNotificationClickObserver,
  addOneSignalSubscriptionObserver,
  getCurrentPushSubscriptionState,
  initializeOneSignal,
  loginOneSignalUser,
  requestPushPermissionIfNeeded,
} from './src/services/notifications/oneSignalService';
import { parseOneSignalClickEventPayload, resolveNotificationNavigationTarget } from './src/utils/notificationPayload';
import { appLogger } from './src/utils/logger';
import { AudioPlaybackHost } from './src/services/audio/audioPlayback';

let BottomSheetModalProvider = ({ children }) => children;
try {
  const bottomSheetModule = require('@gorhom/bottom-sheet');
  if (bottomSheetModule?.BottomSheetModalProvider) {
    BottomSheetModalProvider = bottomSheetModule.BottomSheetModalProvider;
  }
} catch (_error) {
  BottomSheetModalProvider = ({ children }) => children;
}

const AppRoot = () => {
  const systemColorScheme = useColorScheme();
  const authStatus = useAuthStore((state) => state.status);
  const session = useAuthStore((state) => state.session);
  const settingsStatus = useSettingsStore((state) => state.status);
  const settingsLastFailedAtMs = useSettingsStore((state) => state.lastFailedAtMs);
  const settings = useSettingsStore((state) => state.settings);
  const bootstrapLocalPreferences = useSettingsStore((state) => state.bootstrapLocalPreferences);
  const loadSettings = useSettingsStore((state) => state.loadSettings);
  const registerDeviceToken = useNotificationStore((state) => state.registerDeviceToken);
  const refreshUnreadCount = useNotificationStore((state) => state.refreshUnreadCount);
  const syncLegacyNotificationPreferences = useNotificationStore((state) => state.syncLegacyNotificationPreferences);
  const bootstrapRetryScheduledRef = React.useRef(false);
  const bootstrapRetryTimeoutRef = React.useRef(null);
  const pushPromptedForUserRef = React.useRef('');
  const oneSignalInitAppIdRef = React.useRef('');
  const isAuthenticated = authStatus === 'authenticated' && Boolean(session?.username);
  const notificationsConfig = APP_CONFIG?.notifications || {};
  const oneSignalAppId = `${notificationsConfig?.oneSignalAppId || ''}`.trim();
  const settingsBootstrapRetryDelayMs = Math.max(
    250,
    Number(APP_CONFIG?.behavior?.settingsBootstrapRetryDelayMs || 2000),
  );

  React.useEffect(() => {
    bootstrapLocalPreferences();
  }, [bootstrapLocalPreferences]);

  React.useEffect(() => {
    setDeepLinkAuthState({
      hasHydrated: useAuthStore.getState().hasHydrated,
      authenticated: isAuthenticated,
    });
  }, [isAuthenticated]);

  React.useEffect(() => {
    const unsubscribeDelegate = registerDeepLinkNavigationDelegate((intent) => {
      const routeName = `${intent?.routeName || ''}`.trim();
      if (!routeName) {
        return false;
      }
      return navigateSafe(routeName, intent?.params || {});
    });

    const unsubscribeReady = addNavigationReadyListener(() => {
      setDeepLinkNavigationReady(true);
    });

    return () => {
      unsubscribeReady();
      unsubscribeDelegate();
      setDeepLinkNavigationReady(false);
    };
  }, []);

  React.useEffect(() => {
    const syncAuthState = () => {
      const currentAuthState = useAuthStore.getState();
      setDeepLinkAuthState({
        hasHydrated: currentAuthState?.hasHydrated,
        authenticated: currentAuthState?.status === 'authenticated' && Boolean(currentAuthState?.session?.username),
      });
    };

    syncAuthState();
    const unsubscribeAuthStore = useAuthStore.subscribe(syncAuthState);
    return () => {
      unsubscribeAuthStore();
    };
  }, []);

  React.useEffect(() => {
    Linking.getInitialURL()
      .then((url) => {
        if (!url) {
          return;
        }
        handleIncomingDeepLinkUrl(url, 'url_initial');
      })
      .catch((error) => {
        appLogger.warn('deep_link_initial_url_failed', {
          message: error?.message || String(error),
        });
      });

    const subscription = Linking.addEventListener('url', (event) => {
      const url = `${event?.url || ''}`.trim();
      if (!url) {
        return;
      }
      handleIncomingDeepLinkUrl(url, 'url_runtime');
    });

    return () => {
      subscription?.remove?.();
    };
  }, []);

  React.useEffect(() => {
    if (!oneSignalAppId) {
      return;
    }

    if (oneSignalInitAppIdRef.current === oneSignalAppId) {
      return;
    }

    oneSignalInitAppIdRef.current = oneSignalAppId;
    initializeOneSignal({ appId: oneSignalAppId });
  }, [oneSignalAppId]);

  React.useEffect(() => {
    if (!oneSignalAppId) {
      return () => {};
    }

    const unsubscribeSubscription = addOneSignalSubscriptionObserver((event) => {
      if (!isAuthenticated || !session?.username) {
        return;
      }

      const current = event?.current || {};
      registerDeviceToken({
        onesignal_subscription_id: current?.id || null,
        push_token: current?.token || null,
        external_user_id: `${session.username}`.trim().toLowerCase(),
        platform: Platform.OS,
        is_active: Boolean(current?.optedIn),
      }).catch(() => {});
    });

    const unsubscribeClick = addOneSignalNotificationClickObserver((event) => {
      const payload = parseOneSignalClickEventPayload(event);
      const target = resolveNotificationNavigationTarget(payload) || null;
      if (!target) {
        appLogger.warn('notification_tap_invalid_payload', {
          notificationType: payload?.notificationType || null,
          targetType: payload?.targetType || null,
          targetId: payload?.targetId || null,
        });
        return;
      }

      handleIncomingNavigationIntent(target, 'notification_tap');
    });

    return () => {
      unsubscribeSubscription();
      unsubscribeClick();
    };
  }, [isAuthenticated, oneSignalAppId, registerDeviceToken, session?.username]);

  React.useEffect(() => {
    if (!isAuthenticated || !session?.username) {
      return;
    }

    const normalizedUsername = `${session.username}`.trim().toLowerCase();
    if (!normalizedUsername) {
      return;
    }

    loginOneSignalUser(normalizedUsername).catch(() => {});

    getCurrentPushSubscriptionState()
      .then((state) =>
        registerDeviceToken({
          onesignal_subscription_id: state?.id || null,
          push_token: state?.token || null,
          external_user_id: normalizedUsername,
          platform: Platform.OS,
          is_active: Boolean(state?.optedIn),
        })
      )
      .catch(() => {});

    if (pushPromptedForUserRef.current !== normalizedUsername) {
      pushPromptedForUserRef.current = normalizedUsername;
      setTimeout(() => {
        requestPushPermissionIfNeeded().catch(() => {});
      }, 1200);
    }

    refreshUnreadCount().catch(() => {});
  }, [isAuthenticated, refreshUnreadCount, registerDeviceToken, session?.username]);

  React.useEffect(() => {
    const legacyNotifications = settings?.notifications;
    if (!isAuthenticated || !legacyNotifications) {
      return;
    }

    syncLegacyNotificationPreferences(legacyNotifications).catch(() => {});
  }, [isAuthenticated, settings?.notifications, syncLegacyNotificationPreferences]);

  React.useEffect(() => {
    return () => {
      if (bootstrapRetryTimeoutRef.current) {
        clearTimeout(bootstrapRetryTimeoutRef.current);
        bootstrapRetryTimeoutRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (authStatus !== 'authenticated') {
      bootstrapRetryScheduledRef.current = false;
      if (bootstrapRetryTimeoutRef.current) {
        clearTimeout(bootstrapRetryTimeoutRef.current);
        bootstrapRetryTimeoutRef.current = null;
      }
      return;
    }

    if (settingsStatus === 'idle') {
      loadSettings({ reason: 'app_bootstrap_initial' }).catch(() => {});
      return;
    }

    if (settingsStatus !== 'error') {
      if (bootstrapRetryTimeoutRef.current) {
        clearTimeout(bootstrapRetryTimeoutRef.current);
        bootstrapRetryTimeoutRef.current = null;
      }
      return;
    }

    if (bootstrapRetryScheduledRef.current) {
      return;
    }

    bootstrapRetryScheduledRef.current = true;
    const nowMs = Date.now();
    const lastFailedAtMs = Number(settingsLastFailedAtMs || 0);
    const failureAgeMs = lastFailedAtMs > 0 ? Math.max(0, nowMs - lastFailedAtMs) : 0;
    const retryDelayMs = Math.max(0, settingsBootstrapRetryDelayMs - failureAgeMs);
    bootstrapRetryTimeoutRef.current = setTimeout(() => {
      bootstrapRetryTimeoutRef.current = null;
      loadSettings({
        force: true,
        ignoreCooldown: true,
        reason: 'app_bootstrap_retry_once',
      }).catch(() => {});
    }, retryDelayMs);
  }, [authStatus, loadSettings, settingsBootstrapRetryDelayMs, settingsLastFailedAtMs, settingsStatus]);

  const preferredThemeMode = `${settings?.appearance?.theme_mode || APP_THEME_DEFAULT_MODE}`.toLowerCase();
  const resolvedMode =
    preferredThemeMode === 'system'
      ? systemColorScheme === 'light'
        ? 'light'
        : 'dark'
      : preferredThemeMode === 'light'
        ? 'light'
        : 'dark';

  const themeValue = React.useMemo(() => {
    const isLight = resolvedMode === 'light';
    return {
      mode: resolvedMode,
      themeColors: isLight ? DS.COLORS_LIGHT : DS.COLORS_DARK,
      themeGradients: isLight ? DS.GRADIENTS_LIGHT : DS.GRADIENTS_DARK,
    };
  }, [resolvedMode]);

  return (
    <ThemeProvider value={themeValue}>
      <AppNavigator />
    </ThemeProvider>
  );
};

function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <BottomSheetModalProvider>
          <AppRoot />
          <AudioPlaybackHost />
          <Toast />
        </BottomSheetModalProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default App;
