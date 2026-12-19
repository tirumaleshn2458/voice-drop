import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { appleAuth } from '@invertase/react-native-apple-authentication';

import { APP_CONFIG } from '../../config';

const getGoogleWebClientId = () => {
  const configClientId = `${APP_CONFIG?.auth?.providers?.google?.webClientId || ''}`.trim();
  if (configClientId) {
    return configClientId;
  }

  const runtimeGlobal = typeof global !== 'undefined' ? global : {};
  const envClientId =
    runtimeGlobal?.process?.env?.GOOGLE_WEB_CLIENT_ID ||
    runtimeGlobal?.process?.env?.PROJECTK_GOOGLE_WEB_CLIENT_ID ||
    runtimeGlobal?.process?.env?.VOICE_DROP_GOOGLE_WEB_CLIENT_ID;
  if (typeof envClientId === 'string' && envClientId.trim().length > 0) {
    return envClientId.trim();
  }

  const runtimeClientId =
    runtimeGlobal?.__PROJECTK_GOOGLE_WEB_CLIENT_ID ||
    runtimeGlobal?.__VOICE_DROP_CONFIG?.googleWebClientId;
  if (typeof runtimeClientId === 'string' && runtimeClientId.trim().length > 0) {
    return runtimeClientId.trim();
  }
  return null;
};

const joinNameParts = (...parts) => {
  return parts
    .map((value) => `${value || ''}`.trim())
    .filter(Boolean)
    .join(' ')
    .trim();
};

export const signInWithGoogleProvider = async () => {
  if (!APP_CONFIG?.features?.enableGoogleSignIn || !APP_CONFIG?.auth?.providers?.google?.enabled) {
    throw new Error('Google sign-in is disabled on this build');
  }

  const webClientId = getGoogleWebClientId();
  if (!webClientId) {
    throw new Error('Google sign-in is not configured on this build');
  }

  GoogleSignin.configure({ webClientId });
  await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();

  const idToken = result?.data?.idToken || result?.idToken;
  const email = result?.data?.user?.email || result?.user?.email || null;
  const providerUserId = result?.data?.user?.id || result?.user?.id || null;
  const fullName =
    joinNameParts(
      result?.data?.user?.givenName || result?.user?.givenName,
      result?.data?.user?.familyName || result?.user?.familyName
    ) ||
    `${result?.data?.user?.name || result?.user?.name || ''}`.trim() ||
    null;

  if (!idToken) {
    throw new Error('Google sign-in did not return an ID token');
  }

  return {
    token: idToken,
    email,
    providerUserId,
    fullName,
  };
};

export const signInWithAppleProvider = async () => {
  if (!APP_CONFIG?.features?.enableAppleSignIn || !APP_CONFIG?.auth?.providers?.apple?.enabled) {
    throw new Error('Apple sign-in is disabled on this build');
  }

  if (Platform.OS !== 'ios' || !appleAuth?.isSupported) {
    throw new Error('Apple sign-in is only supported on iOS');
  }

  const response = await appleAuth.performRequest({
    requestedOperation: appleAuth.Operation.LOGIN,
    requestedScopes: [appleAuth.Scope.EMAIL, appleAuth.Scope.FULL_NAME],
  });

  if (!response?.identityToken) {
    throw new Error('Apple sign-in did not return an identity token');
  }

  const appleFullName = joinNameParts(response?.fullName?.givenName, response?.fullName?.familyName) || null;

  return {
    token: response.identityToken,
    email: response.email || null,
    providerUserId: response?.user || null,
    fullName: appleFullName,
  };
};
