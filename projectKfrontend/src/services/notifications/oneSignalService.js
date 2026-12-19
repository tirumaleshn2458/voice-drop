import { LogLevel, OneSignal } from 'react-native-onesignal';

import { appLogger } from '../../utils/logger';

let initialized = false;
const subscriptionObservers = new Set();
const clickObservers = new Set();

const handleSubscriptionChange = (event) => {
  subscriptionObservers.forEach((listener) => {
    try {
      listener(event);
    } catch (_error) {
      // Ignore individual listener failures.
    }
  });
};

const handleNotificationClick = (event) => {
  clickObservers.forEach((listener) => {
    try {
      listener(event);
    } catch (_error) {
      // Ignore individual listener failures.
    }
  });
};

export const initializeOneSignal = ({ appId }) => {
  const normalizedAppId = `${appId || ''}`.trim();
  if (!normalizedAppId || initialized) {
    return false;
  }

  try {
    if (__DEV__) {
      OneSignal.Debug.setLogLevel(LogLevel.Warn);
    }
    OneSignal.initialize(normalizedAppId);
    OneSignal.User.pushSubscription.addEventListener('change', handleSubscriptionChange);
    OneSignal.Notifications.addEventListener('click', handleNotificationClick);
    initialized = true;
    return true;
  } catch (error) {
    appLogger.warn('onesignal_initialize_failed', {
      message: error?.message,
    });
    return false;
  }
};

export const isOneSignalInitialized = () => initialized;

export const addOneSignalSubscriptionObserver = (listener) => {
  if (typeof listener !== 'function') {
    return () => {};
  }

  subscriptionObservers.add(listener);
  return () => {
    subscriptionObservers.delete(listener);
  };
};

export const addOneSignalNotificationClickObserver = (listener) => {
  if (typeof listener !== 'function') {
    return () => {};
  }

  clickObservers.add(listener);
  return () => {
    clickObservers.delete(listener);
  };
};

export const loginOneSignalUser = async (externalId) => {
  const normalizedExternalId = `${externalId || ''}`.trim().toLowerCase();
  if (!initialized || !normalizedExternalId) {
    return false;
  }

  try {
    OneSignal.login(normalizedExternalId);
    return true;
  } catch (error) {
    appLogger.warn('onesignal_login_failed', {
      message: error?.message,
    });
    return false;
  }
};

export const logoutOneSignalUser = async () => {
  if (!initialized) {
    return false;
  }

  try {
    OneSignal.logout();
    return true;
  } catch (error) {
    appLogger.warn('onesignal_logout_failed', {
      message: error?.message,
    });
    return false;
  }
};

export const requestPushPermissionIfNeeded = async () => {
  if (!initialized) {
    return false;
  }

  try {
    const canRequest = await OneSignal.Notifications.canRequestPermission();
    if (!canRequest) {
      return false;
    }

    return await OneSignal.Notifications.requestPermission(false);
  } catch (error) {
    appLogger.warn('onesignal_permission_request_failed', {
      message: error?.message,
    });
    return false;
  }
};

export const getCurrentPushSubscriptionState = async () => {
  if (!initialized) {
    return {
      id: null,
      token: null,
      optedIn: false,
    };
  }

  try {
    const [id, token, optedIn] = await Promise.all([
      OneSignal.User.pushSubscription.getIdAsync(),
      OneSignal.User.pushSubscription.getTokenAsync(),
      OneSignal.User.pushSubscription.getOptedInAsync(),
    ]);

    return {
      id: id || null,
      token: token || null,
      optedIn: Boolean(optedIn),
    };
  } catch (error) {
    appLogger.warn('onesignal_subscription_state_failed', {
      message: error?.message,
    });
    return {
      id: null,
      token: null,
      optedIn: false,
    };
  }
};
