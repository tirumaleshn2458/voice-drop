import {
  __resetDeepLinkingForTests,
  buildDropShareUrl,
  buildProfileShareUrl,
  handleIncomingNavigationIntent,
  isValidDropId,
  isValidUsername,
  parseDeepLinkUrl,
  registerDeepLinkNavigationDelegate,
  setDeepLinkAuthState,
  setDeepLinkNavigationReady,
} from '../src/navigation/deepLinking';
import { APP_ROUTES } from '../src/navigation/routes';

describe('deep linking utilities', () => {
  beforeEach(() => {
    __resetDeepLinkingForTests();
  });

  it('validates usernames and drop ids conservatively', () => {
    expect(isValidUsername('voice_drop')).toBe(true);
    expect(isValidUsername('no')).toBe(false);
    expect(isValidDropId('drop_12345')).toBe(true);
    expect(isValidDropId('bad')).toBe(false);
  });

  it('builds share urls from centralized config defaults', () => {
    expect(buildProfileShareUrl('voice_drop')).toBe('https://projectk.app/profile/voice_drop');
    expect(buildDropShareUrl('drop_12345')).toBe('https://projectk.app/drop/drop_12345');
  });

  it('parses custom scheme and universal links safely', () => {
    const profileIntent = parseDeepLinkUrl('projectk://profile/voice_drop');
    const dropIntent = parseDeepLinkUrl('https://projectk.app/drop/drop_12345');

    expect(profileIntent.routeName).toBe(APP_ROUTES.PROFILE);
    expect(profileIntent.params).toEqual({ username: 'voice_drop' });
    expect(dropIntent.routeName).toBe(APP_ROUTES.DROP_DETAIL);
    expect(dropIntent.params).toEqual({ dropId: 'drop_12345' });
  });

  it('dedupes immediate repeated navigation intents', () => {
    const delegate = jest.fn(() => true);
    registerDeepLinkNavigationDelegate(delegate);
    setDeepLinkAuthState({ hasHydrated: true, authenticated: true });
    setDeepLinkNavigationReady(true);

    const intent = {
      routeName: APP_ROUTES.DROP_DETAIL,
      params: { dropId: 'drop_12345' },
      intentKey: `${APP_ROUTES.DROP_DETAIL}:${JSON.stringify({ dropId: 'drop_12345' })}`,
    };

    expect(handleIncomingNavigationIntent(intent, 'test')).toBe(true);
    expect(handleIncomingNavigationIntent(intent, 'test')).toBe(false);
    expect(delegate).toHaveBeenCalledTimes(1);
  });

  it('allows the same navigation intent again after the burst dedupe window', () => {
    jest.useFakeTimers();

    const delegate = jest.fn(() => true);
    registerDeepLinkNavigationDelegate(delegate);
    setDeepLinkAuthState({ hasHydrated: true, authenticated: true });
    setDeepLinkNavigationReady(true);

    const intent = {
      routeName: APP_ROUTES.DROP_DETAIL,
      params: { dropId: 'drop_12345' },
      intentKey: `${APP_ROUTES.DROP_DETAIL}:${JSON.stringify({ dropId: 'drop_12345' })}`,
    };

    expect(handleIncomingNavigationIntent(intent, 'test')).toBe(true);

    jest.advanceTimersByTime(1500);

    expect(handleIncomingNavigationIntent(intent, 'test')).toBe(true);
    expect(delegate).toHaveBeenCalledTimes(2);

    jest.useRealTimers();
  });
});
