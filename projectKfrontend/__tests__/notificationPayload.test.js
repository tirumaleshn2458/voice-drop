import { APP_ROUTES } from '../src/navigation/routes';
import {
  parseNotificationPayload,
  parseOneSignalClickEventPayload,
  resolveNotificationNavigationTarget,
} from '../src/utils/notificationPayload';

describe('notification payload utilities', () => {
  it('parses basic notification payload safely', () => {
    const parsed = parseNotificationPayload({
      notification_type: 'new_follower',
      target_type: 'user',
      target_id: 'alice',
      grouped_key: 'new_follower:alice',
      metadata: { actor_username: 'bob' },
    });

    expect(parsed.notificationType).toBe('new_follower');
    expect(parsed.targetType).toBe('user');
    expect(parsed.targetId).toBe('alice');
    expect(parsed.username).toBe('');
    expect(parsed.dropId).toBe('');
    expect(parsed.groupedKey).toBe('new_follower:alice');
    expect(parsed.metadata.actor_username).toBe('bob');
  });

  it('parses direct voice_drop payload fields', () => {
    const parsed = parseNotificationPayload({
      type: 'voice_drop',
      drop_id: 'drop_12345',
    });

    expect(parsed.notificationType).toBe('voice_drop');
    expect(parsed.dropId).toBe('drop_12345');
    expect(parsed.targetId).toBe('drop_12345');
  });

  it('resolves new_follower to profile route when username exists', () => {
    const target = resolveNotificationNavigationTarget({
      notificationType: 'new_follower',
      targetType: 'user',
      targetId: 'alice',
      metadata: { actor_username: 'bob' },
    });

    expect(target.routeName).toBe(APP_ROUTES.PROFILE);
    expect(target.params).toEqual({ username: 'bob' });
  });

  it('falls back to notifications route when payload is incomplete', () => {
    const target = resolveNotificationNavigationTarget({
      notificationType: 'drop_reaction',
      targetType: 'drop',
      targetId: 'drop-1',
      metadata: {},
    });

    expect(target).toBeNull();
  });

  it('resolves voice_drop payloads to the drop detail route', () => {
    const target = resolveNotificationNavigationTarget({
      notificationType: 'voice_drop',
      dropId: 'drop_12345',
      targetId: 'drop_12345',
    });

    expect(target.routeName).toBe(APP_ROUTES.DROP_DETAIL);
    expect(target.params).toEqual({ dropId: 'drop_12345' });
  });

  it('ignores unsupported profile payloads that only provide user_id', () => {
    const target = resolveNotificationNavigationTarget({
      notificationType: 'profile',
      userId: 'abc123',
      targetId: 'abc123',
    });

    expect(target).toBeNull();
  });

  it('parses payload from OneSignal click event additionalData', () => {
    const parsed = parseOneSignalClickEventPayload({
      notification: {
        additionalData: {
          notification_type: 'nearby_activity_digest',
          target_type: 'feed',
        },
      },
    });

    expect(parsed.notificationType).toBe('nearby_activity_digest');
    expect(parsed.targetType).toBe('feed');
  });
});
