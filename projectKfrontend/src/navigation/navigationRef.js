import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

const queuedActions = [];
const navigationReadyListeners = new Set();
let didSignalNavigationReady = false;

const flushQueuedActions = () => {
  if (!navigationRef.isReady()) {
    return;
  }

  while (queuedActions.length > 0) {
    const action = queuedActions.shift();
    if (!action) {
      continue;
    }

    const { name, params } = action;
    try {
      navigationRef.navigate(name, params);
    } catch (_error) {
      // Swallow navigation failures to avoid app crashes when route payload is stale.
    }
  }
};

export const navigateSafe = (name, params) => {
  if (!name) {
    return false;
  }

  if (navigationRef.isReady()) {
    try {
      navigationRef.navigate(name, params);
      return true;
    } catch (_error) {
      return false;
    }
  }

  queuedActions.push({ name, params });
  return false;
};

export const onNavigationReady = () => {
  didSignalNavigationReady = true;
  flushQueuedActions();
  navigationReadyListeners.forEach((listener) => {
    try {
      listener();
    } catch (_error) {
      // Ignore individual listener failures.
    }
  });
};

export const addNavigationReadyListener = (listener) => {
  if (typeof listener !== 'function') {
    return () => {};
  }

  navigationReadyListeners.add(listener);
  if (didSignalNavigationReady || navigationRef.isReady()) {
    try {
      listener();
    } catch (_error) {
      // Ignore individual listener failures.
    }
  }

  return () => {
    navigationReadyListeners.delete(listener);
  };
};
