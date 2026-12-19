import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';

import { TAB_ROUTES } from '../../navigation/routes';
import { unblockUser, unmuteUser } from '../../services/profile/profileApi';
import { ICONS } from '../../RivalarcUI/assets/icons';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { useSettingsStore } from '../../store/settingsStore';
import { useTheme } from '../../customStyles/main';
import { buildSettingsTheme } from './themeTokens';

const FALLBACK_ICON_POOL = ['user-outline', 'shield-check', 'users', 'pin', 'hourglass', 'mail', 'document', 'cloud', 'headset', 'info-circle'];

const LIST_META = {
  blocked: {
    title: 'Blocked Users',
    subtitle: "Users you've blocked can't view your profile or interact with you.",
    actionLabel: 'Unblock',
    footerHint: 'Blocking helps keep your experience safe and comfortable.',
  },
  muted: {
    title: 'Muted Users',
    subtitle: "Users you've muted won't be able to notify or bother you.",
    actionLabel: 'Unmute',
    footerHint: 'Muting helps you focus on what matters without unwanted interruptions.',
  },
};

const resolveIconName = (candidate, fallbackKey = 'default') => {
  if (candidate && ICONS[candidate]) {
    return candidate;
  }

  const hash = `${fallbackKey}`
    .split('')
    .reduce((sum, ch) => sum + ch.charCodeAt(0), 0);

  return FALLBACK_ICON_POOL[hash % FALLBACK_ICON_POOL.length];
};

const UserRow = ({ item, actionLabel, onAction, isLast, dynamicStyles, iconTintColor }) => {
  return (
    <RView style={[styles.userRowWrap, !isLast && styles.userRowDivider, !isLast && dynamicStyles.rowDivider]}>
      <RView row itemsCenter style={styles.userRowLeft}>
        <RView center style={[styles.avatarBubble, dynamicStyles.avatarBubble]}>
          <RIcon
            name={resolveIconName(item?.emoji ? '' : 'user-outline', `user-${item?.username || 'unknown'}`)}
            size={22}
            color={iconTintColor}
          />
        </RView>

        <RView flex={1} style={styles.userTextWrap}>
          <RText type="T2" color="textInverse" numberOfLines={1}>
            {item?.display_name || item?.username || 'Unknown'}
          </RText>
          <RText type="T3" color="textLow" numberOfLines={1} style={styles.usernameText}>
            @{item?.username || 'unknown'}
          </RText>
        </RView>
      </RView>

      <RTouch onPress={onAction} enableSpring springScale={0.98}>
        <RView center style={[styles.actionButton, dynamicStyles.actionButton]}>
          <RText type="T3_M" color="textHigh" style={styles.iconTintText}>{actionLabel}</RText>
        </RView>
      </RTouch>
    </RView>
  );
};

const SettingsUserListScreen = ({ route }) => {
  const navigation = useNavigation();
  const theme = useTheme();
  const colors = theme?.themeColors;
  const settingsTheme = useMemo(() => buildSettingsTheme(colors), [colors]);
  const dynamicStyles = useMemo(() => createStyles(colors, settingsTheme), [colors, settingsTheme]);

  const listType = `${route?.params?.listType || 'blocked'}`;
  const meta = LIST_META[listType] || LIST_META.blocked;

  const blockedUsers = useSettingsStore((state) => state.blockedUsers);
  const mutedUsers = useSettingsStore((state) => state.mutedUsers);
  const blockedUsersCursor = useSettingsStore((state) => state.blockedUsersCursor);
  const mutedUsersCursor = useSettingsStore((state) => state.mutedUsersCursor);
  const loadingBlockedUsers = useSettingsStore((state) => state.loadingBlockedUsers);
  const loadingMutedUsers = useSettingsStore((state) => state.loadingMutedUsers);
  const loadBlockedUsers = useSettingsStore((state) => state.loadBlockedUsers);
  const loadMutedUsers = useSettingsStore((state) => state.loadMutedUsers);

  const isBlockedList = listType === 'blocked';
  const items = isBlockedList ? blockedUsers : mutedUsers;
  const loading = isBlockedList ? loadingBlockedUsers : loadingMutedUsers;
  const nextCursor = isBlockedList ? blockedUsersCursor : mutedUsersCursor;

  const refreshList = useCallback(() => {
    if (isBlockedList) {
      return loadBlockedUsers({ reset: true, cursor: null });
    }
    return loadMutedUsers({ reset: true, cursor: null });
  }, [isBlockedList, loadBlockedUsers, loadMutedUsers]);

  useFocusEffect(
    useCallback(() => {
      refreshList().catch(() => {});
    }, [refreshList]),
  );

  const onLoadMore = useCallback(() => {
    if (!nextCursor || loading) {
      return;
    }

    if (isBlockedList) {
      loadBlockedUsers({ cursor: nextCursor, reset: false }).catch(() => {});
      return;
    }

    loadMutedUsers({ cursor: nextCursor, reset: false }).catch(() => {});
  }, [isBlockedList, loadBlockedUsers, loadMutedUsers, loading, nextCursor]);

  const onActionPress = useCallback(async (username) => {
    try {
      if (isBlockedList) {
        await unblockUser(username);
      } else {
        await unmuteUser(username);
      }
      await refreshList();
    } catch (error) {
      Alert.alert('Settings', error?.message || 'Unable to update user state');
    }
  }, [isBlockedList, refreshList]);

  const onBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }

    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: TAB_ROUTES.SETTINGS }],
      }),
    );
  }, [navigation]);

  return (
    <RView flex1 style={dynamicStyles.screenRoot}>
      <RScreen flex1 scroll>
        <RView flex1 px="lg" pb="xl" style={styles.contentWrap}>
          <RView row itemsCenter style={styles.headerRow}>
            <RTouch onPress={onBack} enableSpring springScale={0.92}>
              <RView center style={dynamicStyles.backButtonWrap}>
                <RIcon name="nav-back" size={24} color={settingsTheme.iconColor} />
              </RView>
            </RTouch>

            <RText type="T1_Large" color="textHigh" center numberOfLines={1} style={styles.titleText}>
              {meta.title}
            </RText>

            <RView style={styles.headerSideSpacer} />
          </RView>

          <RView center>
            <RText type="T3" color="textLow" center style={styles.subtitleText}>
              {meta.subtitle}
            </RText>
          </RView>

          <RView style={[styles.usersCard, dynamicStyles.usersCard]}>
            {loading && items.length === 0 ? (
              <RView center style={styles.loadingWrap}>
                <ActivityIndicator />
              </RView>
            ) : items.length === 0 ? (
              <RView center style={styles.emptyWrap}>
                <RText type="T3_M" color="textHigh">No users found</RText>
                <RText type="T4" color="textLow" style={styles.emptyHint}>
                  {isBlockedList ? 'Blocked users will appear here.' : 'Muted users will appear here.'}
                </RText>
              </RView>
            ) : (
              <>
                {items.map((item, index) => (
                  <UserRow
                    key={`${listType}-${item?.username || `row-${index}`}`}
                    item={item}
                    actionLabel={meta.actionLabel}
                    onAction={() => onActionPress(item?.username)}
                    isLast={index === items.length - 1 && !nextCursor}
                    dynamicStyles={dynamicStyles}
                    iconTintColor={settingsTheme.iconColor}
                  />
                ))}

                {nextCursor ? (
                  <RTouch onPress={onLoadMore} disabled={loading}>
                    <RView center style={[styles.loadMoreButton, dynamicStyles.loadMoreButton]}>
                      <RText type="T3_M" color={loading ? 'textMuted' : 'primary'}>
                        {loading ? 'Loading...' : 'Load More'}
                      </RText>
                    </RView>
                  </RTouch>
                ) : null}
              </>
            )}
          </RView>

          <RView style={[styles.infoCard, dynamicStyles.infoCard]}>
            <RView row itemsCenter gap={'sm'}>
              <RView center>
                <RIcon name={resolveIconName('shield-check', `${listType}-hint`)} size={18} color={settingsTheme.iconColor} />
              </RView>

              <RText type="T3" color="textLow" style={styles.infoText}>
                {meta.footerHint}
              </RText>
            </RView>
          </RView>
        </RView>
      </RScreen>
    </RView>
  );
};

const styles = StyleSheet.create({
  contentWrap: {
    paddingTop: 6,
  },
  headerRow: {
    minHeight: 56,
    alignItems: 'center',
    marginBottom: 10,
  },
  headerSideSpacer: {
    width: 56,
    height: 56,
  },
  titleText: {
    flex: 1,
    textAlign: 'center',
    letterSpacing: -0.4,
    paddingHorizontal: 12,
  },
  subtitleText: {
    maxWidth: 330,
    lineHeight: 30,
  },
  usersCard: {
    marginTop: 18,
    borderRadius: 24,
    overflow: 'hidden',
  },
  loadingWrap: {
    minHeight: 220,
  },
  emptyWrap: {
    minHeight: 180,
    paddingVertical: 26,
  },
  emptyHint: {
    marginTop: 5,
  },
  userRowWrap: {
    minHeight: 112,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  userRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  userRowLeft: {
    flex: 1,
    minWidth: 0,
  },
  avatarBubble: {
    width: 58,
    height: 58,
    borderRadius: 29,
    marginRight: 14,
  },
  userTextWrap: {
    minWidth: 0,
  },
  usernameText: {
    marginTop: 5,
  },
  actionButton: {
    minWidth: 122,
    height: 52,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  loadMoreButton: {
    margin: 16,
    minHeight: 48,
    borderRadius: 12,
  },
  infoCard: {
    marginTop: 16,
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
  },
  infoIconBubble: {
    marginRight: 14,
  },
  infoText: {
    flex: 1,
    lineHeight: 28,
  },
  iconTintText: {},
});

const createStyles = (colors = {}, settingsTheme = buildSettingsTheme(colors)) =>
  StyleSheet.create({
    screenRoot: {
      backgroundColor: settingsTheme.screenBackground,
    },
    backButtonWrap: {
      width: 56,
      height: 56,
      borderRadius: 28,
      borderWidth: 1,
      borderColor: colors.strokeHigh || 'rgba(162,124,255,0.36)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    usersCard: {
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.cardBackground,
    },
    rowDivider: {
      borderBottomColor: colors.divider || 'rgba(90,48,173,0.18)',
    },
    avatarBubble: {
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    actionButton: {
      borderWidth: 1,
      borderColor: colors.stateActive || colors.primary || '#4DA6FF',
      backgroundColor: 'transparent',
    },
    loadMoreButton: {
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.screenBackground,
    },
    infoCard: {
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.cardBackground,
    },
  });

export default SettingsUserListScreen;
