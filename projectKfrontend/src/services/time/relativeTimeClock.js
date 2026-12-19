import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const TICK_INTERVAL_MS = 30000;
const subscribers = new Set();
let snapshot = Date.now();
let intervalId = null;
let appStateSubscription = null;

const emitTick = () => {
  snapshot = Date.now();
  subscribers.forEach((subscriber) => subscriber());
};

const stopInterval = () => {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
};

const startInterval = () => {
  if (
    intervalId ||
    subscribers.size === 0 ||
    ['background', 'inactive'].includes(AppState.currentState)
  ) {
    return;
  }
  intervalId = setInterval(emitTick, TICK_INTERVAL_MS);
};

const ensureAppStateSubscription = () => {
  if (appStateSubscription) {
    return;
  }
  appStateSubscription = AppState.addEventListener('change', (nextState) => {
    if (nextState === 'active') {
      emitTick();
      startInterval();
    } else {
      stopInterval();
    }
  });
};

const subscribe = (subscriber) => {
  if (subscribers.size === 0) {
    snapshot = Date.now();
  }
  subscribers.add(subscriber);
  ensureAppStateSubscription();
  startInterval();
  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0) {
      stopInterval();
      appStateSubscription?.remove?.();
      appStateSubscription = null;
    }
  };
};

const getSnapshot = () => snapshot;

export const useRelativeTimeNow = () => (
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
);
