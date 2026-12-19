import { getApi, postApi, putApi } from '../../requests/api';

const withPaging = (basePath, cursor, limit) => {
  const search = new URLSearchParams();
  if (cursor) {
    search.append('cursor', cursor);
  }
  if (typeof limit === 'number') {
    search.append('limit', `${limit}`);
  }

  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
};

export const registerNotificationDeviceToken = async (payload) => {
  return postApi('/notifications/device-token', payload || {});
};

export const fetchNotifications = async ({ cursor = null, limit = 20 } = {}) => {
  return getApi(withPaging('/notifications', cursor, limit));
};

export const fetchNotificationUnreadCount = async () => {
  return getApi('/notifications/unread-count');
};

export const markNotificationsRead = async ({ notificationIds = [], markAll = false } = {}) => {
  return postApi('/notifications/mark-read', {
    notification_ids: Array.isArray(notificationIds) ? notificationIds : [],
    mark_all: Boolean(markAll),
  });
};

export const updateNotificationPreferences = async (payload) => {
  return putApi('/settings/notifications', payload || {});
};

export const mapLegacyNotificationSettingsToPreferences = (legacyNotifications = {}) => {
  const mapped = {};

  if (typeof legacyNotifications.followers === 'boolean') {
    mapped.push_new_follower = legacyNotifications.followers;
    mapped.inapp_new_follower = legacyNotifications.followers;
  }

  if (typeof legacyNotifications.nearby_activity === 'boolean') {
    mapped.push_nearby_activity_digest = legacyNotifications.nearby_activity;
    mapped.inapp_nearby_activity_digest = legacyNotifications.nearby_activity;
  }

  if (typeof legacyNotifications.safety_alerts === 'boolean') {
    mapped.push_report_status = legacyNotifications.safety_alerts;
    mapped.inapp_report_status = legacyNotifications.safety_alerts;
    mapped.push_content_status = legacyNotifications.safety_alerts;
    mapped.inapp_content_status = legacyNotifications.safety_alerts;
  }

  if (typeof legacyNotifications.likes === 'boolean') {
    mapped.inapp_drop_reaction = legacyNotifications.likes;
    mapped.inapp_drop_saved = legacyNotifications.likes;
    mapped.inapp_listen_milestone = legacyNotifications.likes;
  }

  return mapped;
};
