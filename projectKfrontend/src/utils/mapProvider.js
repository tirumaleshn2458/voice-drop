import { APP_CONFIG } from '../config';

/**
 * Provider selection is explicit and platform-consistent. Native API keys are
 * supplied through Android manifest placeholders and the iOS Info.plist/Xcode
 * build setting, so JavaScript must not attempt to infer native key presence.
 */
export const shouldUseGoogleMapsProvider = () => {
  const provider = `${APP_CONFIG?.map?.provider || 'google'}`.trim().toLowerCase();
  return provider === 'google';
};
