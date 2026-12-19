import { appLogger } from '../../utils/logger';
import { getApi, postApi } from '../../requests/api';
import {
  clearAuthState,
  getRefreshToken,
  setAuthTokens,
  setStoredSession,
} from '../session/sessionStorage';

const parseAuthPayload = (payload) => {
  const accessToken = payload?.access_token || null;
  const refreshToken = payload?.refresh_token || null;
  const session = payload?.session || null;

  if (!accessToken || !refreshToken || !session) {
    throw new Error('Invalid authentication payload');
  }

  return {
    accessToken,
    refreshToken,
    session,
  };
};

const persistAuthPayload = async (payload) => {
  const parsed = parseAuthPayload(payload);
  await setAuthTokens({
    accessToken: parsed.accessToken,
    refreshToken: parsed.refreshToken,
  });
  await setStoredSession(parsed.session);
  return parsed.session;
};

export const bootstrapAuth = async () => {
  try {
    const autoLoginData = await getApi('/api/auth/auto-login');
    if (autoLoginData?.username) {
      await setStoredSession(autoLoginData);
      appLogger.info('auth_bootstrap_auto_login_success', { username: autoLoginData.username });
      return autoLoginData;
    }
  } catch (error) {
    appLogger.warn('auth_bootstrap_auto_login_failed', { message: error?.message });
  }

  try {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      const refreshed = await postApi('/api/auth/refresh-token', { refresh_token: refreshToken }, { skipAuth: true });
      await persistAuthPayload(refreshed);

      const session = await getApi('/api/auth/auto-login');
      if (session?.username) {
        await setStoredSession(session);
        appLogger.info('auth_bootstrap_refresh_success', { username: session.username });
        return session;
      }
    }
  } catch (error) {
    appLogger.warn('auth_bootstrap_refresh_failed', { message: error?.message });
  }

  await clearAuthState();
  throw new Error('Authentication required');
};

export const loginWithCredentials = async ({ input, password }) => {
  const payload = await postApi('/api/auth/login', { input, password }, { skipAuth: true });
  return persistAuthPayload(payload);
};

export const registerAccount = async ({ username, email, password, emailVerificationToken, fullName, emoji, bio }) => {
  const payload = await postApi(
    '/api/auth/register',
    {
      username,
      email,
      password,
      email_verification_token: emailVerificationToken,
      full_name: fullName || undefined,
      emoji: emoji || undefined,
      bio: bio || undefined,
    },
    { skipAuth: true }
  );

  return persistAuthPayload(payload);
};

export const checkUsernameAvailability = async ({ username }) => {
  return postApi(
    '/api/auth/check-username',
    {
      username,
    },
    { skipAuth: true }
  );
};

export const requestRegisterEmailCode = async ({ email }) => {
  return postApi('/api/auth/register/email/request-code', { email }, { skipAuth: true });
};

export const verifyRegisterEmailCode = async ({ email, otp }) => {
  return postApi('/api/auth/register/email/verify-code', { email, otp }, { skipAuth: true });
};

export const requestForgotPassword = async ({ input }) => {
  return postApi('/api/auth/forgot-password', { input }, { skipAuth: true });
};

export const verifyForgotPasswordOtp = async ({ input, otp }) => {
  return postApi(
    '/api/auth/forgot-password/verify',
    {
      input,
      otp,
    },
    { skipAuth: true }
  );
};

export const confirmForgotPassword = async ({ resetToken, newPassword }) => {
  return postApi(
    '/api/auth/forgot-password/confirm',
    {
      reset_token: resetToken,
      new_password: newPassword,
    },
    { skipAuth: true }
  );
};

export const socialLogin = async ({ provider, token, email, providerUserId, fullName }) => {
  const endpoint = provider === 'apple' ? '/api/auth/social/apple' : '/api/auth/social/google';
  const payload = await postApi(
    endpoint,
    {
      token,
      email: email || undefined,
      provider_user_id: providerUserId || undefined,
      full_name: fullName || undefined,
    },
    { skipAuth: true }
  );
  return persistAuthPayload(payload);
};

export const completeAccountSetup = async ({ emoji, fullName }) => {
  const session = await postApi('/api/auth/complete-setup', {
    emoji: emoji || undefined,
    full_name: fullName || undefined,
  });
  if (!session?.username) {
    throw new Error('Invalid setup completion payload');
  }
  await setStoredSession(session);
  return session;
};

export const logoutAccount = async () => {
  try {
    await postApi('/api/auth/logout', {});
  } catch (error) {
    appLogger.warn('auth_logout_remote_failed', { message: error?.message });
  } finally {
    await clearAuthState();
  }
};
