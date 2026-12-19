/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('../src/navigation/AppNavigator', () => ({
  AppNavigator: () => null,
}));
jest.mock('../src/navigation/navigationRef', () => ({
  navigateSafe: jest.fn(() => true),
  onNavigationReady: jest.fn(),
  addNavigationReadyListener: jest.fn(() => () => {}),
  navigationRef: { current: null },
}));
jest.mock('react-native/Libraries/Linking/Linking', () => ({
  getInitialURL: jest.fn(async () => null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }) => children,
}));
jest.mock('react-native-toast-message', () => () => null);
jest.mock('react-native-audio-api', () => {
  const ReactModule = require('react');
  return {
    Audio: ReactModule.forwardRef(() => null),
    AudioManager: {
      setAudioSessionOptions: jest.fn(),
      setAudioSessionActivity: jest.fn(async () => undefined),
    },
    getAudioDuration: jest.fn(async () => 0),
  };
});
jest.mock('react-native-onesignal', () => ({
  LogLevel: { Warn: 1 },
  OneSignal: {
    Debug: { setLogLevel: jest.fn() },
    initialize: jest.fn(),
    login: jest.fn(),
    logout: jest.fn(),
    Notifications: {
      addEventListener: jest.fn(),
      canRequestPermission: jest.fn(async () => false),
      requestPermission: jest.fn(async () => false),
    },
    User: {
      pushSubscription: {
        addEventListener: jest.fn(),
        getIdAsync: jest.fn(async () => null),
        getTokenAsync: jest.fn(async () => null),
        getOptedInAsync: jest.fn(async () => false),
      },
    },
  },
}));
jest.mock('react-native-device-info', () => ({
  getUniqueIdSync: () => 'jest-device-id',
}));
jest.mock('react-native-keychain', () => ({
  getGenericPassword: jest.fn(async () => false),
  setGenericPassword: jest.fn(async () => true),
  resetGenericPassword: jest.fn(async () => true),
  ACCESSIBLE: {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  },
}), { virtual: true });
jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import App from '../App';

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});
