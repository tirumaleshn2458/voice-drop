import { APP_ROUTES } from '../navigation/routes';
import { isValidDropId, isValidUsername } from '../navigation/deepLinking';

const toSafeString = (value) => {
  if (value === null || typeof value === 'undefined') {
    return '';
  }
  return `${value}`.trim();
};

const toMaybeObject = (value) => {
  if (!value) {
    return {};
  }

  if (typeof value === 'object' && !Array.isArray(value)) {
    return value;
  }

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
      return {};
    } catch (_error) {
      return {};
    }
  }

  return {};
};

export const parseNotificationPayload = (rawPayload = {}) => {
  const payload = toMaybeObject(rawPayload);

  const notificationType = toSafeString(payload.notification_type || payload.type);
  const targetType = toSafeString(payload.target_type || payload.targetType);
  const dropId = toSafeString(payload.drop_id || payload.dropId);
  const username = toSafeString(payload.username);
  const userId = toSafeString(payload.user_id || payload.userId);
  const targetId = toSafeString(payload.target_id || payload.targetId || dropId || username || userId);
  const groupedKey = toSafeString(payload.grouped_key || payload.groupedKey);
  const metadata = toMaybeObject(payload.metadata);

  return {
    notificationType,
    targetType,
    targetId,
    dropId,
    username,
    userId,
    groupedKey,
    metadata,
  };
};

const buildProfileTarget = (username) => {
  const normalizedUsername = toSafeString(username).toLowerCase();
  if (!isValidUsername(normalizedUsername)) {
    return null;
  }

  return {
    routeName: APP_ROUTES.PROFILE,
    params: { username: normalizedUsername },
  };
};

const buildDropTarget = (dropId) => {
  const normalizedDropId = toSafeString(dropId);
  if (!isValidDropId(normalizedDropId)) {
    return null;
  }

  return {
    routeName: APP_ROUTES.DROP_DETAIL,
    params: { dropId: normalizedDropId },
  };
};

export const resolveNotificationNavigationTarget = (parsedPayload = {}) => {
  const payload = parsedPayload || {};
  const notificationType = toSafeString(payload.notificationType);
  const targetType = toSafeString(payload.targetType);
  const targetId = toSafeString(payload.targetId);
  const metadata = toMaybeObject(payload.metadata);

  if (notificationType === 'voice_drop') {
    const dropTarget = buildDropTarget(metadata.drop_id || payload.dropId || targetId);
    if (dropTarget) {
      return dropTarget;
    }
  }

  if (notificationType === 'profile') {
    const profileTarget = buildProfileTarget(metadata.username || payload.username);
    if (profileTarget) {
      return profileTarget;
    }
    return null;
  }

  if (notificationType === 'new_follower') {
    const username =
      toSafeString(metadata.actor_username || metadata.username || metadata.follower_username || targetId).toLowerCase();
    const profileTarget = buildProfileTarget(username);
    if (profileTarget) {
      return profileTarget;
    }
  }

  if (notificationType === 'nearby_activity_digest') {
    return {
      routeName: APP_ROUTES.FEED,
      params: {},
    };
  }

  if (notificationType === 'report_status') {
    return {
      routeName: APP_ROUTES.NOTIFICATIONS,
      params: {},
    };
  }

  if (
    notificationType === 'drop_reaction' ||
    notificationType === 'drop_saved' ||
    notificationType === 'listen_milestone' ||
    notificationType === 'content_status'
  ) {
    const profileUsername =
      toSafeString(
        metadata.profile_username ||
          metadata.owner_username ||
          metadata.username ||
          (targetType === 'user' ? targetId : '')
      ).toLowerCase();

    const profileTarget = buildProfileTarget(profileUsername);
    if (profileTarget) {
      return profileTarget;
    }
  }

  return null;
};

export const parseOneSignalClickEventPayload = (event) => {
  const notification = event?.notification || {};
  const additionalData = toMaybeObject(notification?.additionalData);
  if (Object.keys(additionalData).length > 0) {
    return parseNotificationPayload(additionalData);
  }

  const rawPayload = notification?.rawPayload;
  const rawObject = toMaybeObject(rawPayload);
  const rawData =
    toMaybeObject(rawObject?.custom?.a) ||
    toMaybeObject(rawObject?.data) ||
    toMaybeObject(rawObject?.additionalData);

  return parseNotificationPayload(rawData);
};
