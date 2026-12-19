import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';

const ACCESS_TOKEN_KEY = 'projectk.access_token';
const REFRESH_TOKEN_KEY = 'projectk.refresh_token';
const SESSION_KEY = 'projectk.session';
const AUTH_SERVICE_KEY = 'projectk.auth.v1';

let migrationPromise = null;
let keychainUsable =
  typeof Keychain?.getGenericPassword === 'function' &&
  typeof Keychain?.setGenericPassword === 'function' &&
  typeof Keychain?.resetGenericPassword === 'function';

const disableKeychain = () => {
  keychainUsable = false;
};

const parseSession = (raw) => {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const readLegacyAuthState = async () => {
  const legacyRows = await AsyncStorage.multiGet([ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, SESSION_KEY]);
  return {
    accessToken: legacyRows[0]?.[1] || null,
    refreshToken: legacyRows[1]?.[1] || null,
    session: parseSession(legacyRows[2]?.[1] || null),
  };
};

const writeLegacyAuthState = async ({ accessToken, refreshToken, session }) => {
  const writes = [];
  if (accessToken) {
    writes.push([ACCESS_TOKEN_KEY, accessToken]);
  }
  if (refreshToken) {
    writes.push([REFRESH_TOKEN_KEY, refreshToken]);
  }
  if (session) {
    writes.push([SESSION_KEY, JSON.stringify(session)]);
  }

  if (writes.length > 0) {
    await AsyncStorage.multiSet(writes);
  }

  const removals = [];
  if (!accessToken) {
    removals.push(ACCESS_TOKEN_KEY);
  }
  if (!refreshToken) {
    removals.push(REFRESH_TOKEN_KEY);
  }
  if (!session) {
    removals.push(SESSION_KEY);
  }
  if (removals.length > 0) {
    await AsyncStorage.multiRemove(removals);
  }
};

const readSecureAuthState = async () => {
  if (!keychainUsable) {
    return null;
  }

  let credentials = null;
  try {
    credentials = await Keychain.getGenericPassword({ service: AUTH_SERVICE_KEY });
  } catch {
    disableKeychain();
    return null;
  }

  if (!credentials?.password) {
    return {
      accessToken: null,
      refreshToken: null,
      session: null,
    };
  }

  try {
    const parsed = JSON.parse(credentials.password);
    return {
      accessToken: parsed?.accessToken || null,
      refreshToken: parsed?.refreshToken || null,
      session: parsed?.session || null,
    };
  } catch {
    return {
      accessToken: null,
      refreshToken: null,
      session: null,
    };
  }
};

const writeSecureAuthState = async ({ accessToken, refreshToken, session }) => {
  if (!keychainUsable) {
    return false;
  }

  const payload = {
    accessToken: accessToken || null,
    refreshToken: refreshToken || null,
    session: session || null,
  };

  const hasAnyValue = Boolean(payload.accessToken || payload.refreshToken || payload.session);
  if (!hasAnyValue) {
    try {
      await Keychain.resetGenericPassword({ service: AUTH_SERVICE_KEY });
      return true;
    } catch {
      disableKeychain();
      return false;
    }
  }

  try {
    await Keychain.setGenericPassword('auth', JSON.stringify(payload), {
      service: AUTH_SERVICE_KEY,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return true;
  } catch {
    disableKeychain();
    return false;
  }
};

const ensureMigrated = async () => {
  if (!keychainUsable) {
    return;
  }

  if (migrationPromise) {
    return migrationPromise;
  }

  migrationPromise = (async () => {
    const secureState = await readSecureAuthState();
    if (!secureState) {
      return;
    }
    if (secureState.accessToken || secureState.refreshToken || secureState.session) {
      return;
    }

    const legacyState = await readLegacyAuthState();
    const accessToken = legacyState.accessToken;
    const refreshToken = legacyState.refreshToken;
    const legacySession = legacyState.session;

    if (!accessToken && !refreshToken && !legacySession) {
      return;
    }

    const didWrite = await writeSecureAuthState({
      accessToken,
      refreshToken,
      session: legacySession,
    });
    if (didWrite) {
      await AsyncStorage.multiRemove([ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, SESSION_KEY]);
    }
  })();

  try {
    await migrationPromise;
  } finally {
    migrationPromise = null;
  }
};

export const getAccessToken = async () => {
  await ensureMigrated();
  const state = (await readSecureAuthState()) || (await readLegacyAuthState());
  return state.accessToken;
};

export const getRefreshToken = async () => {
  await ensureMigrated();
  const state = (await readSecureAuthState()) || (await readLegacyAuthState());
  return state.refreshToken;
};

export const setAuthTokens = async ({ accessToken, refreshToken }) => {
  await ensureMigrated();
  const state = (await readSecureAuthState()) || (await readLegacyAuthState());
  const nextState = {
    accessToken: accessToken || state.accessToken,
    refreshToken: refreshToken || state.refreshToken,
    session: state.session,
  };
  const wroteSecure = await writeSecureAuthState(nextState);
  if (!wroteSecure) {
    await writeLegacyAuthState(nextState);
  } else {
    await AsyncStorage.multiRemove([ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, SESSION_KEY]);
  }
};

export const getStoredSession = async () => {
  await ensureMigrated();
  const state = (await readSecureAuthState()) || (await readLegacyAuthState());
  return state.session || null;
};

export const setStoredSession = async (session) => {
  await ensureMigrated();
  const state = (await readSecureAuthState()) || (await readLegacyAuthState());
  const nextState = {
    accessToken: state.accessToken,
    refreshToken: state.refreshToken,
    session: session || null,
  };
  const wroteSecure = await writeSecureAuthState(nextState);
  if (!wroteSecure) {
    await writeLegacyAuthState(nextState);
  } else {
    await AsyncStorage.multiRemove([ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, SESSION_KEY]);
  }
};

export const clearAuthState = async () => {
  if (keychainUsable) {
    try {
      await Keychain.resetGenericPassword({ service: AUTH_SERVICE_KEY });
    } catch {
      disableKeychain();
    }
  }
  await AsyncStorage.multiRemove([ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, SESSION_KEY]);
};
