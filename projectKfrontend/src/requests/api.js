import axios from 'axios';
import { NativeModules, Platform } from 'react-native';

import { APP_CONFIG } from '../config';
import { getDeviceId } from '../utils/device';
import {
  clearAuthState,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from '../services/session/sessionStorage';

const API_PORT = Math.max(1, Number(APP_CONFIG?.api?.defaultDevPort || 4000));
const DEFAULT_TIMEOUT_MS = Math.max(1000, Number(APP_CONFIG?.api?.timeoutMs || 15000));
const PRODUCTION_BASE_URL = `${APP_CONFIG?.api?.baseUrl || ''}`.trim();

const normalizeBaseUrl = (value) => {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) {
    return '';
  }
  return raw.replace(/\/+$/, '');
};

const getMetroHost = () => {
  const scriptURL = NativeModules?.SourceCode?.scriptURL;
  if (!scriptURL) {
    return null;
  }

  const match = scriptURL.match(/https?:\/\/([^/:]+)(?::\d+)?/i);
  return match?.[1] || null;
};

const resolveBaseUrl = () => {
  if (__DEV__) {
    return 'http://192.168.0.224:8000'
  }
  const runtimeGlobal = typeof global !== 'undefined' ? global : {};
  const envOverride = normalizeBaseUrl(
    runtimeGlobal?.process?.env?.API_BASE_URL ||
      runtimeGlobal?.process?.env?.PROJECTK_API_BASE_URL ||
      runtimeGlobal?.process?.env?.VOICE_DROP_API_BASE_URL
  );
  if (envOverride) {
    return envOverride;
  }

  const runtimeOverride = normalizeBaseUrl(
    runtimeGlobal?.__PROJECTK_API_BASE_URL ||
      runtimeGlobal?.__VOICE_DROP_CONFIG?.apiBaseUrl
  );
  if (runtimeOverride) {
    return runtimeOverride;
  }

  return normalizeBaseUrl(PRODUCTION_BASE_URL);
};

export const API_BASE_URL = resolveBaseUrl();
export const API_BASE_URL_CONFIGURED = Boolean(`${API_BASE_URL || ''}`.trim());

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: DEFAULT_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise = null;
let authInvalidationHandler = null;

export const registerAuthInvalidationHandler = (handler) => {
  authInvalidationHandler = typeof handler === 'function' ? handler : null;
};

const notifyAuthInvalidation = () => {
  if (typeof authInvalidationHandler === 'function') {
    authInvalidationHandler();
  }
};

const normalizeApiError = (error) => {
  if (!error?.response) {
    return {
      status: null,
      message: 'Network error. Please check your connection and try again.',
      code: error?.code || 'NETWORK_ERROR',
      details: null,
      isNetworkError: true,
    };
  }

  const status = error.response.status;
  const responseData = error.response.data || {};

  return {
    status,
    message: responseData?.message || `Request failed with status ${status}`,
    reason: responseData?.reason || null,
    code: error?.code || 'REQUEST_FAILED',
    details: responseData?.data || null,
    isNetworkError: false,
  };
};

const refreshTokens = async () => {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    if (!API_BASE_URL_CONFIGURED) {
      await clearAuthState();
      notifyAuthInvalidation();
      return null;
    }

    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      notifyAuthInvalidation();
      return null;
    }

    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/auth/refresh-token`,
        { refresh_token: refreshToken },
        {
          timeout: DEFAULT_TIMEOUT_MS,
          headers: {
            'Content-Type': 'application/json',
            'X-Device-ID': getDeviceId(),
          },
        }
      );

      const payload = response?.data?.data || {};
      const accessToken = payload?.access_token || null;
      const nextRefreshToken = payload?.refresh_token || null;

      if (!accessToken || !nextRefreshToken) {
        await clearAuthState();
        notifyAuthInvalidation();
        return null;
      }

      await setAuthTokens({
        accessToken,
        refreshToken: nextRefreshToken,
      });

      return accessToken;
    } catch {
      await clearAuthState();
      notifyAuthInvalidation();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

export const ensureApiAccessToken = async ({ allowRefresh = true } = {}) => {
  const currentAccessToken = await getAccessToken();
  if (currentAccessToken) {
    return currentAccessToken;
  }

  if (!allowRefresh) {
    return null;
  }

  return refreshTokens();
};

apiClient.interceptors.request.use(
  async (config) => {
    const nextConfig = { ...config };
    if (!API_BASE_URL_CONFIGURED) {
      return Promise.reject({
        status: null,
        message: 'API base URL is not configured for this build.',
        code: 'API_BASE_URL_MISSING',
        details: null,
        isNetworkError: false,
      });
    }

    nextConfig.headers = {
      ...(nextConfig.headers || {}),
      'X-Device-ID': getDeviceId(),
    };

    if (!nextConfig.skipAuth) {
      const accessToken = await getAccessToken();
      if (accessToken) {
        nextConfig.headers.Authorization = `Bearer ${accessToken}`;
      }
    }

    return nextConfig;
  },
  (error) => Promise.reject(normalizeApiError(error))
);

apiClient.interceptors.response.use(
  (response) => response?.data?.data ?? response?.data,
  async (error) => {
    const originalRequest = error?.config;
    const shouldTryRefresh =
      error?.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.skipAuth;

    if (shouldTryRefresh) {
      originalRequest._retry = true;
      const freshAccessToken = await refreshTokens();
      if (freshAccessToken) {
        originalRequest.headers = {
          ...(originalRequest.headers || {}),
          Authorization: `Bearer ${freshAccessToken}`,
          'X-Device-ID': getDeviceId(),
        };
        return apiClient(originalRequest);
      }
    }

    if (error?.response?.status === 401 && originalRequest && !originalRequest.skipAuth) {
      notifyAuthInvalidation();
    }

    return Promise.reject(normalizeApiError(error));
  }
);

export const getApi = async (apiName, options = {}) => {
  return apiClient.get(apiName, options);
};

export const postApi = async (apiName, payload = {}, options = {}) => {
  return apiClient.post(apiName, payload, options);
};

export const putApi = async (apiName, payload = {}, options = {}) => {
  return apiClient.put(apiName, payload, options);
};

export const patchApi = async (apiName, payload = {}, options = {}) => {
  return apiClient.patch(apiName, payload, options);
};

export const deleteApi = async (apiName, options = {}) => {
  return apiClient.delete(apiName, options);
};
