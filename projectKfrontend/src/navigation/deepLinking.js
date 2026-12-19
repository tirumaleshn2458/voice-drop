import { APP_CONFIG } from '../config';
import { APP_ROUTES } from './routes';
import { appLogger } from '../utils/logger';

const USERNAME_REGEX = /^[a-z0-9_]{3,40}$/;
const DROP_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{4,127}$/;
const HANDLED_INTENT_TTL_MS = 1200;
const MAX_PENDING_INTENTS = 8;

const handledIntentTimestamps = new Map();
const pendingIntents = [];

let navigationReady = false;
let authHydrated = false;
let isAuthenticated = false;
let navigationDelegate = null;

const linkingConfig = APP_CONFIG?.linking || {};
const linkingScheme = `${linkingConfig?.scheme || 'projectk'}`.trim().toLowerCase() || 'projectk';
const linkingHost = `${linkingConfig?.host || 'projectk.app'}`.trim().toLowerCase() || 'projectk.app';
const profilePathName = `${linkingConfig?.profilePath || 'profile'}`.trim().toLowerCase() || 'profile';
const dropPathName = `${linkingConfig?.dropPath || 'drop'}`.trim().toLowerCase() || 'drop';
const webBaseUrl = `${linkingConfig?.webBaseUrl || `https://${linkingHost}`}`.trim().replace(/\/+$/, '');

const normalizeText = (value) => {
  if (value === null || typeof value === 'undefined') {
    return '';
  }
  return `${value}`.trim();
};

const sanitizePathSegment = (value) => normalizeText(value).replace(/^\/+|\/+$/g, '');

const normalizeUrlForLogging = (value) => {
  const normalized = normalizeText(value);
  if (!normalized) {
    return '';
  }
  return normalized.length > 300 ? `${normalized.slice(0, 297)}...` : normalized;
};

const parseCustomSchemeSegments = (rawUrl) => {
  const normalizedUrl = normalizeText(rawUrl);
  const pattern = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)(\/[^?#]*)?/i;
  const match = normalizedUrl.match(pattern);
  if (!match) {
    return null;
  }

  const protocol = normalizeText(match[1]).toLowerCase();
  const host = sanitizePathSegment(match[2]).toLowerCase();
  const pathname = normalizeText(match[3] || '/');
  if (protocol !== linkingScheme) {
    return null;
  }

  const pathnameSegments = pathname
    .split('/')
    .map((segment) => sanitizePathSegment(segment))
    .filter(Boolean);
  const segments = [host, ...pathnameSegments].filter(Boolean);

  appLogger.info('deep_link_parse_scheme_segments', {
    url: normalizeUrlForLogging(rawUrl),
    protocol,
    host,
    pathname,
    segments,
    linkingScheme,
    profilePathName,
    dropPathName,
    parser: 'manual',
  });

  return segments;
};

const pruneHandledIntentTimestamps = (nowMs = Date.now()) => {
  const expireBeforeMs = nowMs - HANDLED_INTENT_TTL_MS;
  for (const [key, timestampMs] of handledIntentTimestamps.entries()) {
    if (!key || !Number.isFinite(timestampMs) || timestampMs < expireBeforeMs) {
      handledIntentTimestamps.delete(key);
    }
  }
};

const isIntentRecentlyHandled = (intentKey, nowMs = Date.now()) => {
  pruneHandledIntentTimestamps(nowMs);
  const previousTimestampMs = Number(handledIntentTimestamps.get(intentKey) || 0);
  return previousTimestampMs > 0 && nowMs - previousTimestampMs < HANDLED_INTENT_TTL_MS;
};

const markIntentHandled = (intentKey, nowMs = Date.now()) => {
  if (!intentKey) {
    return;
  }
  pruneHandledIntentTimestamps(nowMs);
  handledIntentTimestamps.set(intentKey, nowMs);
};

export const isValidUsername = (value) => USERNAME_REGEX.test(normalizeText(value).toLowerCase());

export const isValidDropId = (value) => DROP_ID_REGEX.test(normalizeText(value));

export const buildProfileShareUrl = (username) => {
  const normalizedUsername = normalizeText(username).toLowerCase();
  if (!isValidUsername(normalizedUsername)) {
    return '';
  }
  return `${webBaseUrl}/${profilePathName}/${normalizedUsername}`;
};

export const buildDropShareUrl = (dropId) => {
  const normalizedDropId = normalizeText(dropId);
  if (!isValidDropId(normalizedDropId)) {
    return '';
  }
  return `${webBaseUrl}/${dropPathName}/${encodeURIComponent(normalizedDropId)}`;
};

const buildIntent = (routeName, params, source) => {
  const normalizedRouteName = normalizeText(routeName);
  if (!normalizedRouteName) {
    return null;
  }

  const intentKey = `${normalizedRouteName}:${JSON.stringify(params || {})}`;
  return {
    routeName: normalizedRouteName,
    params: params || {},
    source: normalizeText(source) || 'unknown',
    intentKey,
  };
};

const parseUrlSegments = (rawUrl) => {
  const normalizedUrl = normalizeText(rawUrl);
  if (!normalizedUrl) {
    appLogger.warn('deep_link_parse_empty_url', {
      linkingScheme,
      linkingHost,
      profilePathName,
      dropPathName,
    });
    return null;
  }

  const customSchemeSegments = parseCustomSchemeSegments(normalizedUrl);
  if (customSchemeSegments) {
    return customSchemeSegments;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(normalizedUrl);
  } catch (_error) {
    appLogger.warn('deep_link_parse_invalid_url', {
      url: normalizeUrlForLogging(rawUrl),
      linkingScheme,
      linkingHost,
      profilePathName,
      dropPathName,
    });
    return null;
  }

  const protocol = normalizeText(parsedUrl.protocol).replace(/:$/, '').toLowerCase();
  const host = normalizeText(parsedUrl.host).toLowerCase();
  const pathnameSegments = parsedUrl.pathname
    .split('/')
    .map((segment) => sanitizePathSegment(segment))
    .filter(Boolean);

  if (protocol === linkingScheme) {
    const firstSegment = sanitizePathSegment(parsedUrl.host).toLowerCase();
    const segments = [firstSegment, ...pathnameSegments];
    appLogger.info('deep_link_parse_scheme_segments', {
      url: normalizeUrlForLogging(rawUrl),
      protocol,
      host,
      pathname: parsedUrl.pathname || '',
      segments,
      linkingScheme,
      profilePathName,
      dropPathName,
      parser: 'url',
    });
    return segments.filter(Boolean);
  }

  if ((protocol === 'http' || protocol === 'https') && host === linkingHost) {
    const segments = pathnameSegments.map((segment) => segment.toLowerCase() === profilePathName ? profilePathName : segment.toLowerCase() === dropPathName ? dropPathName : segment);
    appLogger.info('deep_link_parse_web_segments', {
      url: normalizeUrlForLogging(rawUrl),
      protocol,
      host,
      pathname: parsedUrl.pathname || '',
      segments,
      linkingHost,
      profilePathName,
      dropPathName,
    });
    return segments;
  }

  appLogger.warn('deep_link_parse_host_mismatch', {
    url: normalizeUrlForLogging(rawUrl),
    protocol,
    host,
    pathname: parsedUrl.pathname || '',
    linkingScheme,
    linkingHost,
    profilePathName,
    dropPathName,
  });
  return null;
};

export const parseDeepLinkUrl = (rawUrl) => {
  const segments = parseUrlSegments(rawUrl);
  if (!segments || segments.length !== 2) {
    appLogger.warn('deep_link_parse_unexpected_segments', {
      url: normalizeUrlForLogging(rawUrl),
      segments,
      profilePathName,
      dropPathName,
    });
    return null;
  }

  const [routeSegment, valueSegmentRaw] = segments;
  const valueSegment = normalizeText(decodeURIComponent(valueSegmentRaw || ''));

  if (routeSegment === profilePathName) {
    const username = valueSegment.toLowerCase();
    if (!isValidUsername(username)) {
      appLogger.warn('deep_link_parse_invalid_username', {
        url: normalizeUrlForLogging(rawUrl),
        routeSegment,
        username,
      });
      return null;
    }
    return buildIntent(APP_ROUTES.PROFILE, { username }, 'url');
  }

  if (routeSegment === dropPathName) {
    if (!isValidDropId(valueSegment)) {
      appLogger.warn('deep_link_parse_invalid_drop_id', {
        url: normalizeUrlForLogging(rawUrl),
        routeSegment,
        dropId: valueSegment,
      });
      return null;
    }
    return buildIntent(APP_ROUTES.DROP_DETAIL, { dropId: valueSegment }, 'url');
  }

  appLogger.warn('deep_link_parse_unknown_route', {
    url: normalizeUrlForLogging(rawUrl),
    routeSegment,
    valueSegment,
    profilePathName,
    dropPathName,
  });
  return null;
};

const queueIntent = (intent) => {
  if (!intent?.intentKey) {
    return false;
  }

  const hasQueuedIntent = pendingIntents.some((item) => item?.intentKey === intent.intentKey);
  if (hasQueuedIntent) {
    return false;
  }

  pendingIntents.push(intent);
  while (pendingIntents.length > MAX_PENDING_INTENTS) {
    pendingIntents.shift();
  }
  return true;
};

const canFlushPendingIntents = () => navigationReady && authHydrated && isAuthenticated && typeof navigationDelegate === 'function';

const flushPendingIntents = () => {
  if (!canFlushPendingIntents()) {
    return;
  }

  let nextIntent = pendingIntents.shift();
  while (nextIntent) {
    if (isIntentRecentlyHandled(nextIntent.intentKey)) {
      nextIntent = pendingIntents.shift();
      continue;
    }

    let didNavigate = false;
    try {
      didNavigate = navigationDelegate(nextIntent) === true;
    } catch (error) {
      appLogger.warn('deep_link_navigation_delegate_failed', {
        routeName: nextIntent.routeName,
        message: error?.message || String(error),
      });
    }

    if (didNavigate) {
      markIntentHandled(nextIntent.intentKey);
      nextIntent = pendingIntents.shift();
      continue;
    }

    pendingIntents.unshift(nextIntent);
    break;
  }
};

const handleResolvedIntent = (intent, source, metadata = {}) => {
  if (!intent?.intentKey) {
    appLogger.warn('deep_link_rejected', {
      source: normalizeText(source) || 'unknown',
      ...metadata,
    });
    return false;
  }

  if (isIntentRecentlyHandled(intent.intentKey)) {
    appLogger.info('deep_link_deduped', {
      routeName: intent.routeName,
      source: normalizeText(source) || intent.source || 'unknown',
    });
    return false;
  }

  queueIntent({
    ...intent,
    source: normalizeText(source) || intent.source || 'unknown',
  });
  flushPendingIntents();
  return true;
};

export const registerDeepLinkNavigationDelegate = (delegate) => {
  navigationDelegate = typeof delegate === 'function' ? delegate : null;
  flushPendingIntents();
  return () => {
    if (navigationDelegate === delegate) {
      navigationDelegate = null;
    }
  };
};

export const setDeepLinkNavigationReady = (value) => {
  navigationReady = Boolean(value);
  flushPendingIntents();
};

export const setDeepLinkAuthState = ({ hasHydrated, authenticated }) => {
  authHydrated = Boolean(hasHydrated);
  isAuthenticated = Boolean(authenticated);
  flushPendingIntents();
};

export const handleIncomingDeepLinkUrl = (rawUrl, source = 'url') => {
  const intent = parseDeepLinkUrl(rawUrl);
  return handleResolvedIntent(intent, source, {
    url: normalizeUrlForLogging(rawUrl),
  });
};

export const handleIncomingNavigationIntent = (intent, source = 'internal') => {
  return handleResolvedIntent(intent, source, {
    routeName: intent?.routeName || null,
  });
};

export const APP_LINKING = {
  prefixes: [`${linkingScheme}://`, webBaseUrl],
  config: {
    screens: {
      [APP_ROUTES.PROFILE]: `${profilePathName}/:username`,
      [APP_ROUTES.DROP_DETAIL]: `${dropPathName}/:dropId`,
    },
  },
  async getInitialURL() {
    return null;
  },
  subscribe() {
    return () => {};
  },
};

export const __resetDeepLinkingForTests = () => {
  handledIntentTimestamps.clear();
  pendingIntents.splice(0, pendingIntents.length);
  navigationReady = false;
  authHydrated = false;
  isAuthenticated = false;
  navigationDelegate = null;
};
