import { Platform } from 'react-native';
import { create } from 'zustand';

import {
  bootstrapAuth,
  checkUsernameAvailability,
  completeAccountSetup,
  confirmForgotPassword,
  loginWithCredentials,
  logoutAccount,
  requestRegisterEmailCode,
  registerAccount,
  requestForgotPassword,
  socialLogin,
  verifyRegisterEmailCode,
  verifyForgotPasswordOtp,
} from '../services/auth/authService';
import { logoutOneSignalUser } from '../services/notifications/oneSignalService';
import { registerAuthInvalidationHandler } from '../requests/api';
import { useNotificationStore } from './notificationStore';
import { useSettingsStore } from './settingsStore';

export const resolveStatusFromSession = (session) => {
  if (!session?.username) {
    return 'unauthenticated';
  }
  if (session?.needs_setup === true || session?.setup_completed === false) {
    return 'setup_required';
  }
  return 'authenticated';
};

const normalizeUsername = (value) => `${value || ''}`.trim().toLowerCase();

const cleanupNotificationIdentity = async ({ username = '', deactivateRemote = false } = {}) => {
  const normalizedUsername = normalizeUsername(username);
  const notificationState = useNotificationStore.getState();

  if (deactivateRemote && normalizedUsername) {
    await notificationState
      .registerDeviceToken({
        external_user_id: normalizedUsername,
        platform: Platform.OS,
        is_active: false,
      })
      .catch(() => null);
  }

  await logoutOneSignalUser().catch(() => null);
  notificationState.resetForLogout();
};

export const useAuthStore = create((set, get) => ({
  status: 'idle',
  hasHydrated: false,
  session: null,
  error: '',

  bootstrap: async () => {
    const state = get();
    if (state.status === 'bootstrapping') {
      return;
    }

    set({ status: 'bootstrapping', error: '' });

    try {
      const session = await bootstrapAuth();
      set({ status: resolveStatusFromSession(session), hasHydrated: true, session, error: '' });
    } catch (error) {
      set({ status: 'unauthenticated', hasHydrated: true, session: null, error: '' });
    }
  },

  login: async ({ input, password }) => {
    set({ status: 'bootstrapping', error: '' });
    try {
      const session = await loginWithCredentials({ input, password });
      set({ status: resolveStatusFromSession(session), session, error: '' });
    } catch (error) {
      set({ status: 'unauthenticated', error: error?.message || 'Unable to login' });
      throw error;
    }
  },

  register: async ({ username, email, password, emailVerificationToken, fullName, emoji, bio }) => {
    set({ status: 'bootstrapping', error: '' });
    try {
      const session = await registerAccount({
        username,
        email,
        password,
        emailVerificationToken,
        fullName,
        emoji,
        bio,
      });
      set({ status: resolveStatusFromSession(session), session, error: '' });
    } catch (error) {
      set({ status: 'unauthenticated', error: error?.message || 'Unable to register' });
      throw error;
    }
  },

  checkUsernameAvailability: async ({ username }) => {
    return checkUsernameAvailability({ username });
  },

  requestRegisterEmailCode: async ({ email }) => {
    return requestRegisterEmailCode({ email });
  },

  verifyRegisterEmailCode: async ({ email, otp }) => {
    return verifyRegisterEmailCode({ email, otp });
  },

  loginWithSocial: async ({ provider, token, email, providerUserId, fullName }) => {
    set({ status: 'bootstrapping', error: '' });
    try {
      const session = await socialLogin({ provider, token, email, providerUserId, fullName });
      set({ status: resolveStatusFromSession(session), session, error: '' });
    } catch (error) {
      set({ status: 'unauthenticated', error: error?.message || 'Unable to authenticate' });
      throw error;
    }
  },

  completeSetup: async ({ emoji, fullName }) => {
    set({ status: 'bootstrapping', error: '' });
    try {
      const session = await completeAccountSetup({ emoji, fullName });
      set({ status: resolveStatusFromSession(session), session, error: '' });
      return session;
    } catch (error) {
      const previousSession = get().session;
      set({ status: resolveStatusFromSession(previousSession), error: error?.message || 'Unable to finish setup' });
      throw error;
    }
  },

  startForgotPassword: async ({ input }) => {
    return requestForgotPassword({ input });
  },

  verifyForgotPasswordOtp: async ({ input, otp }) => {
    return verifyForgotPasswordOtp({ input, otp });
  },

  completeForgotPassword: async ({ resetToken, newPassword }) => {
    return confirmForgotPassword({ resetToken, newPassword });
  },

  logout: async () => {
    const previousUsername = normalizeUsername(get().session?.username);
    await cleanupNotificationIdentity({ username: previousUsername, deactivateRemote: true });
    await logoutAccount();
    useSettingsStore.getState().resetForLogout();
    set({ status: 'unauthenticated', hasHydrated: true, session: null, error: '' });
  },

  clearError: () => {
    set({ error: '' });
  },
}));

registerAuthInvalidationHandler(() => {
  const previousUsername = normalizeUsername(useAuthStore.getState().session?.username);
  cleanupNotificationIdentity({ username: previousUsername, deactivateRemote: false }).catch(() => null);
  useSettingsStore.getState().resetForLogout();
  useAuthStore.setState({ status: 'unauthenticated', hasHydrated: true, session: null, error: '' });
});
