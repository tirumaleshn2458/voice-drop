import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';

import { APP_ROUTES } from '../../navigation/routes';
import { ICONS } from '../../RivalarcUI/assets/icons';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { useTheme } from '../../customStyles/main';
import { buildSettingsTheme } from '../settings/themeTokens';
import { useNotificationStore } from '../../store/notificationStore';
import {
  parseNotificationPayload,
  resolveNotificationNavigationTarget,
} from '../../utils/notificationPayload';

const FALLBACK_ICON_POOL = ['bell', 'users', 'activity', 'pin', 'shield-check', 'document', 'listens'];

const TYPE_ICON_MAP = {
  new_follower: 'users',
  drop_reaction: 'activity',
  drop_saved: 'document',
  report_status: 'shield-check',
  content_status: 'shield-check',
  listen_milestone: 'listens',
  nearby_activity_digest: 'pin',
};

const resolveIconName = (candidate, fallbackKey = 'notification') => {
  if (candidate && ICONS[candidate]) {
    return candidate;
  }

  const hash = `${fallbackKey}`
    .split('')
    .reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return FALLBACK_ICON_POOL[hash % FALLBACK_ICON_POOL.length];
};

const formatTimestamp = (value) => {
  if (!value) {
    return 'Just now';
  }

  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Just now';
  }

  const diffMs = Date.now() - parsed.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMinutes < 1) {
    return 'Just now';
  }
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }

  return parsed.toLocaleDateString();
};

const resolveNotificationIcon = (item) => {
  const parsedPayload = parseNotificationPayload({
    notification_type: item?.type,
    target_type: item?.target_type,
    target_id: item?.target_id,
    grouped_key: item?.grouped_key,
    metadata: item?.metadata || {},
  });

  const iconName = TYPE_ICON_MAP[parsedPayload.notificationType] || 'bell';
  return resolveIconName(iconName, `${parsedPayload.notificationType || 'notification'}-${item?.id || ''}`);
};

// Reference accent discipline: live/celebratory (listen milestones, first-listen)
// render in coral; safety/security in amber; everything else in structural blue.
const TYPE_ACCENT = {
  listen_milestone: 'live',
  report_status: 'warning',
  content_status: 'warning',
};

const ACCENT_TOKENS = {
  live: { icon: 'live', bubble: 'liveSoft', border: 'liveBorder' },
  warning: { icon: 'warning', bubble: 'warningSoft', border: 'warning' },
  primary: { icon: 'primary', bubble: 'primaryFade', border: null },
};

const resolveNotificationAccent = (item) => {
  const parsedPayload = parseNotificationPayload({
    notification_type: item?.type,
    target_type: item?.target_type,
    target_id: item?.target_id,
    grouped_key: item?.grouped_key,
    metadata: item?.metadata || {},
  });
  const type = parsedPayload.notificationType || item?.type || '';
  const hay = `${type} ${item?.title || ''}`.toLowerCase();
  let key = TYPE_ACCENT[type];
  if (!key) {
    if (/login|security|verify|password|safety/.test(hay)) key = 'warning';
    else if (/listen|milestone|first|live/.test(hay)) key = 'live';
    else key = 'primary';
  }
  return ACCENT_TOKENS[key] || ACCENT_TOKENS.primary;
};

const NotificationRow = ({ item, onPress, dynamicStyles, settingsTheme }) => {
  const unread = !item?.read_at;
  const iconName = resolveNotificationIcon(item);
  const accent = resolveNotificationAccent(item);
  const highlighted = accent.border !== null;

  return (
    <RTouch
      onPress={onPress}
      enableSpring
      springScale={0.99}
      delayPressIn={85}
      pressRetentionOffset={{
        top: 14,
        bottom: 14,
        left: 14,
        right: 14,
      }}
    >
      <RView
        bw={highlighted ? 1 : undefined}
        bc={highlighted ? accent.border : undefined}
        style={[
          styles.rowCard,
          dynamicStyles.rowCard,
          unread && dynamicStyles.rowCardUnread,
        ]}
      >
        <RView row itemsCenter style={styles.rowMain}>
          <RView center bg={accent.bubble} style={styles.rowIconBubble}>
            <RIcon name={iconName} size={20} color={accent.icon} />
          </RView>

          <RView style={styles.rowContent}>
            <RView row itemsCenter style={styles.rowTop}>
              <RText type="T2" color="textHigh" style={styles.rowTitle} numberOfLines={2}>
                {item?.title || 'Notification'}
              </RText>
              {unread ? <RView style={[styles.unreadDot, dynamicStyles.unreadDot]} /> : null}
            </RView>

            <RText type="T3" color="textLow" numberOfLines={3}>
              {item?.body || ''}
            </RText>

            <RView row itemsCenter style={styles.rowMeta}>
              <RText type="T5" color={highlighted ? accent.icon : 'textLow'}>
                {formatTimestamp(item?.created_at)}
              </RText>
              <RView center style={styles.rowChevronWrap}>
                <RIcon name="chevron-right" size={18} color={settingsTheme.iconColor} />
              </RView>
            </RView>
          </RView>
        </RView>
      </RView>
    </RTouch>
  );
};

const RowSeparator = () => <RView style={styles.rowSpacer} />;

const NotificationsScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const theme = useTheme();
  const colors = theme?.themeColors;
  const settingsTheme = useMemo(() => buildSettingsTheme(colors), [colors]);
  const stylesMemo = useMemo(() => createStyles(colors, settingsTheme), [colors, settingsTheme]);

  const status = useNotificationStore((state) => state.status);
  const items = useNotificationStore((state) => state.items);
  const nextCursor = useNotificationStore((state) => state.nextCursor);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const loadingMore = useNotificationStore((state) => state.loadingMore);
  const loadNotifications = useNotificationStore((state) => state.loadNotifications);
  const loadMoreNotifications = useNotificationStore((state) => state.loadMoreNotifications);
  const markRead = useNotificationStore((state) => state.markRead);
  const markInboxOpened = useNotificationStore((state) => state.markInboxOpened);
  const refreshUnreadCount = useNotificationStore((state) => state.refreshUnreadCount);
  const setPendingFeedNotificationTap = useNotificationStore((state) => state.setPendingFeedNotificationTap);
  const openedFromFeed = route?.params?.sourceRoute === APP_ROUTES.FEED;

  useFocusEffect(
    useCallback(() => {
      markInboxOpened();
      loadNotifications({ reset: true }).catch(() => {});
      refreshUnreadCount().catch?.(() => {});
    }, [loadNotifications, markInboxOpened, refreshUnreadCount]),
  );

  const onPressItem = useCallback(
    async (item) => {
      const payload = parseNotificationPayload({
        notification_type: item?.type,
        target_type: item?.target_type,
        target_id: item?.target_id,
        grouped_key: item?.grouped_key,
        metadata: item?.metadata || {},
      });
      const target = resolveNotificationNavigationTarget(payload);

      if (!item?.read_at && item?.id) {
        await markRead({ notificationIds: [item.id], markAll: false }).catch(() => {});
        refreshUnreadCount().catch?.(() => {});
      }

      const routeName = `${target?.routeName || ''}`.trim();
      if (!routeName) {
        navigation.navigate(APP_ROUTES.NOTIFICATIONS);
        return;
      }

      if (openedFromFeed && routeName === APP_ROUTES.FEED && navigation.canGoBack()) {
        setPendingFeedNotificationTap({
          queuedAtMs: Date.now(),
          target,
          payload,
          notificationId: item?.id || null,
        });
        navigation.goBack();
        return;
      }

      try {
        navigation.navigate(routeName, target?.params || {});
      } catch (_error) {
        navigation.navigate(APP_ROUTES.NOTIFICATIONS);
      }
    },
    [markRead, navigation, openedFromFeed, refreshUnreadCount, setPendingFeedNotificationTap],
  );

  const onMarkAll = useCallback(() => {
    markRead({ markAll: true })
      .then(() => refreshUnreadCount())
      .catch(() => {});
  }, [markRead, refreshUnreadCount]);

  const unreadLabel = unreadCount > 0 ? `${unreadCount} unread` : 'All caught up';

  return (
    <RView flex1 style={stylesMemo.root} px={'lg'}>
      <RScreen flex1>
        <RView style={styles.screenContent}>
          <RView style={styles.headerBlock}>
            <RView row itemsCenter style={styles.headerRow}>
              <RTouch onPress={() => navigation.goBack()} enableSpring springScale={0.92}>
                <RView center style={stylesMemo.backButtonWrap}>
                  <RIcon name="nav-back" size={24} color={settingsTheme.iconColor} />
                </RView>
              </RTouch>

              <RText type="T1_Large" color="textHigh" center numberOfLines={1} style={styles.headerTitle}>
                Activity
              </RText>

              <RView style={styles.headerSideSpacer} />
            </RView>

            <RText type="T3" color="textLow" center style={styles.headerSubtitle}>
              Track account, activity, and safety updates.
            </RText>

            <RView row itemsCenter style={styles.headerActions}>
              <RView row itemsCenter style={[styles.unreadPill, stylesMemo.unreadPill]}>
                <RIcon name="bell" size={14} color={settingsTheme.iconColor} />
                <RText type="T5" color="textLow" style={styles.unreadPillText}>
                  {unreadLabel}
                </RText>
              </RView>

              <RTouch
                onPress={onMarkAll}
                enableSpring
                springScale={0.97}
                disabled={items.length === 0}
              >
                <RView style={[styles.markAllButton, stylesMemo.markAllButton, items.length === 0 && styles.markAllButtonDisabled]}>
                  <RText type="T4" color="stateActive">Mark all</RText>
                </RView>
              </RTouch>
            </RView>
          </RView>

          {status === 'loading' && items.length === 0 ? (
            <RView center style={stylesMemo.centerWrap}>
              <ActivityIndicator color={settingsTheme.iconColor} />
            </RView>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item, index) => `${item?.id || `notification-${index}`}`}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              ItemSeparatorComponent={RowSeparator}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              nestedScrollEnabled
              renderItem={({ item }) => (
                <NotificationRow
                  item={item}
                  onPress={() => onPressItem(item)}
                  dynamicStyles={stylesMemo}
                  settingsTheme={settingsTheme}
                />
              )}
              onEndReachedThreshold={0.35}
              onEndReached={() => {
                if (nextCursor && !loadingMore) {
                  loadMoreNotifications().catch(() => {});
                }
              }}
              ListEmptyComponent={
                <RView style={[styles.emptyCard, stylesMemo.emptyCard]}>
                  <RView center style={[styles.emptyIconBubble, stylesMemo.iconBubble]}>
                    <RIcon name="bell" size={22} color={settingsTheme.iconColor} />
                  </RView>
                  <RText type="T2" color="textHigh" center style={styles.emptyTitle}>
                    No notifications yet
                  </RText>
                  <RText type="T3" color="textLow" center style={styles.emptySubtitle}>
                    You will see new activity updates here.
                  </RText>
                </RView>
              }
              ListFooterComponent={
                loadingMore ? (
                  <RView py="md" center>
                    <ActivityIndicator color={settingsTheme.iconColor} />
                  </RView>
                ) : null
              }
            />
          )}
        </RView>
      </RScreen>
    </RView>
  );
};

const styles = StyleSheet.create({
  screenContent: {
    flex: 1,
    paddingHorizontal: 2.5,
    paddingTop: 6,
    paddingBottom: 12,
  },
  headerBlock: {
    gap: 10,
    marginBottom: 10,
  },
  headerRow: {
    minHeight: 56,
    alignItems: 'center',
    marginBottom: 8,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    letterSpacing: -0.5,
    paddingHorizontal: 12,
  },
  headerSideSpacer: {
    width: 56,
    height: 56,
  },
  headerSubtitle: {
    maxWidth: 340,
    alignSelf: 'center',
    lineHeight: 30,
  },
  headerActions: {
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginTop: 2,
  },
  unreadPill: {
    minHeight: 38,
    borderRadius: 18,
    paddingHorizontal: 13,
    gap: 8,
  },
  unreadPillText: {
    lineHeight: 19,
  },
  markAllButton: {
    minHeight: 38,
    borderRadius: 12,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  markAllButtonDisabled: {
    opacity: 0.5,
  },
  listContent: {
    flexGrow: 1,
    paddingTop: 2,
    paddingBottom: 42,
  },
  list: {
    flex: 1,
  },
  rowSpacer: {
    height: 10,
  },
  rowCard: {
    borderWidth: 1,
    borderRadius: 24,
    minHeight: 96,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  rowIconBubble: {
    width: 58,
    height: 58,
    borderRadius: 29,
    marginRight: 14,
  },
  rowContent: {
    flex: 1,
    minWidth: 0,
  },
  rowTop: {
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  rowTitle: {
    flex: 1,
    minWidth: 0,
  },
  rowMeta: {
    justifyContent: 'space-between',
    marginTop: 8,
  },
  rowChevronWrap: {
    width: 20,
    height: 20,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 26,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 228,
    marginTop: 6,
  },
  emptyIconBubble: {
    width: 62,
    height: 62,
    borderRadius: 31,
    marginBottom: 12,
  },
  emptyTitle: {
    marginBottom: 6,
  },
  emptySubtitle: {
    lineHeight: 28,
  },
});

const createStyles = (colors = {}, settingsTheme = buildSettingsTheme(colors)) =>
  StyleSheet.create({
    root: {
      backgroundColor: settingsTheme.screenBackground,
    },
    centerWrap: {
      minHeight: 240,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24,
    },
    backButtonWrap: {
      width: 56,
      height: 56,
      borderRadius: 28,
      borderWidth: 1,
      borderColor: colors.strokeHigh || 'rgba(162,124,255,0.36)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    unreadPill: {
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    markAllButton: {
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    rowCard: {
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.cardBackground,
    },
    rowCardUnread: {
      borderColor: colors.strokeHigh || 'rgba(162,124,255,0.36)',
    },
    iconBubble: {
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    unreadDot: {
      backgroundColor: settingsTheme.iconColor,
    },
    emptyCard: {
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.cardBackground,
    },
  });

export default NotificationsScreen;
