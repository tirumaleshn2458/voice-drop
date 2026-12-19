import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';

import { APP_ROUTES, TAB_ROUTES } from '../../navigation/routes';
import { useSettingsStore } from '../../store/settingsStore';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { useTheme } from '../../customStyles/main';
import { APP_CONFIG } from '../../config';
import { buildSettingsTheme } from './themeTokens';

const RANDOM_FALLBACK_ICONS = [
  'user-circle',
  'shield-check',
  'bell',
  'pin',
  'edit-pen',
  'cloud',
  'headset',
  'info-circle',
  'logout',
  'document',
];

const SETTINGS_ROW_ICON_MAP = {
  account: 'user-circle',
  privacy: 'shield-check',
  notifications: 'bell',
  location: 'pin',
  appearance: 'edit-pen',
  storage: 'cloud',
  support: 'headset',
  about: 'info-circle',
  session: 'logout',
};

const resolveRowIcon = (rowKey, rowIndex) => {
  return SETTINGS_ROW_ICON_MAP[rowKey] || RANDOM_FALLBACK_ICONS[rowIndex % RANDOM_FALLBACK_ICONS.length];
};

const SettingsRow = ({ label, iconName, onPress, isLast, iconBubbleStyle, rowDividerStyle, iconTintColor }) => {
  return (
    <RTouch onPress={onPress} enableSpring springScale={0.98}>
      <RView style={[styles.sectionRow, !isLast && styles.sectionRowBorder, !isLast && rowDividerStyle]}>
        <RView row itemsCenter style={styles.sectionRowLeftBlock}>
          <RView style={[styles.sectionIconBubble, iconBubbleStyle]} center>
            <RIcon name={iconName} size={20} color={iconTintColor} />
          </RView>
          <RText type="T2" color="textHigh" numberOfLines={1} style={styles.sectionLabel}>
            {label}
          </RText>
        </RView>

        <RView style={styles.sectionChevronWrap}>
          <RIcon name="chevron-right" size={20} color={iconTintColor} />
        </RView>
      </RView>
    </RTouch>
  );
};

const SettingsScreen = () => {
  const navigation = useNavigation();
  const theme = useTheme();
  const colors = theme?.themeColors;
  const settingsTheme = useMemo(() => buildSettingsTheme(colors), [colors]);
  const dynamicStyles = useMemo(() => createStyles(colors, settingsTheme), [colors, settingsTheme]);

  const status = useSettingsStore((state) => state.status);
  const settings = useSettingsStore((state) => state.settings);
  const loadSettings = useSettingsStore((state) => state.loadSettings);

  useFocusEffect(
    useCallback(() => {
      loadSettings({ reason: 'settings_focus' }).catch(() => {});
    }, [loadSettings]),
  );

  const sectionRows = useMemo(() => {
    return [
      { key: 'account', label: 'Account' },
      { key: 'privacy', label: 'Privacy' },
      { key: 'notifications', label: 'Notifications' },
      { key: 'location', label: 'Location' },
      { key: 'appearance', label: 'Appearance' },
      { key: 'storage', label: 'Storage' },
      { key: 'support', label: 'Support' },
      { key: 'about', label: 'About' },
      { key: 'session', label: 'Session' },
    ];
  }, []);

  const appName = `${APP_CONFIG?.branding?.appName || 'Voice Drop'}`;
  const profileName = settings?.account?.full_name || settings?.account?.username || appName;
  const profileEmoji = settings?.account?.emoji || '😎';
  const membershipLabel = `${settings?.account?.membership_label || 'PREMIUM MEMBER'}`.toUpperCase();
  const appVersion = `${settings?.about?.version || '0.0.0'}`.replace(/^v/i, '');

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }

    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: TAB_ROUTES.RIVALS }],
      }),
    );
  }, [navigation]);

  return (
    <RView flex1 style={dynamicStyles.screenRoot}>

      <RScreen flex1 scroll>
        <RView flex1 px="lg" pb="xl" style={styles.contentWrap}>
          <RView style={styles.topHeaderWrap}>
            <RView row itemsCenter style={styles.topHeaderRow}>
              <RTouch onPress={handleBack} enableSpring springScale={0.92}>
                <RView center style={dynamicStyles.backButtonWrap}>
                  <RIcon name="nav-back" size={24} color={settingsTheme.iconColor} />
                </RView>
              </RTouch>

              <RText type="T1_Large" color="textInverse" numberOfLines={1} style={styles.screenTitle}>
                Settings
              </RText>

              <RView style={styles.headerSideSpacer} />
            </RView>
          </RView>

          {status === 'loading' && !settings?.account?.username ? (
            <RView flex1 center style={styles.loadingWrap}>
              <ActivityIndicator />
            </RView>
          ) : (
            <>
              <RView style={dynamicStyles.profileCard}>
                <LinearGradient
                  pointerEvents="none"
                  colors={[
                    settingsTheme.cardBackground,
                    settingsTheme.cardBackground,
                    settingsTheme.cardBackground,
                  ]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />

                <RView pointerEvents="none" style={dynamicStyles.profileCardGlowLeft} />
                <RView pointerEvents="none" style={dynamicStyles.profileCardGlowRight} />

                <RView center style={styles.profileCardContent}>
                  <RView style={dynamicStyles.avatarOuterRing} center>
                    <RView style={dynamicStyles.avatarInnerRing} center>
                      <RText style={styles.avatarEmoji}>{profileEmoji}</RText>
                    </RView>

                    <RTouch
                      style={dynamicStyles.avatarEditBadge}
                      onPress={() => navigation.navigate(APP_ROUTES.EDIT_PROFILE)}
                      enableSpring
                      springScale={0.88}
                    >
                      <RText type="T4" color="textInverse" weight="bold" style={styles.editBadgeText}>
                        ✎
                      </RText>
                    </RTouch>
                  </RView>

                  <RText type="T1_Large" color="textInverse" numberOfLines={1} style={styles.profileNameText}>
                    {profileName}
                  </RText>

                  <RText
                    type="T3_M"
                    color="textHigh"
                    numberOfLines={1}
                    style={styles.membershipLabelText}
                  >
                    {membershipLabel}
                  </RText>
                </RView>
              </RView>

              <RView style={dynamicStyles.sectionsWrap}>
                {sectionRows.map((row, index) => {
                  const isLast = index === sectionRows.length - 1;
                  return (
                    <SettingsRow
                      key={row.key}
                      label={row.label}
                      iconName={resolveRowIcon(row.key, index)}
                      isLast={isLast}
                      iconBubbleStyle={dynamicStyles.sectionIconBubble}
                      rowDividerStyle={dynamicStyles.sectionRowBorder}
                      iconTintColor={settingsTheme.iconColor}
                      onPress={() =>
                        navigation.navigate(APP_ROUTES.SETTINGS_SECTION, {
                          section: row.key,
                        })
                      }
                    />
                  );
                })}
              </RView>

              <RView center style={styles.versionWrap}>
                <RView center style={dynamicStyles.versionIconBubble}>
                  <RIcon name="info-circle" size={16} color={settingsTheme.iconColor} />
                </RView>
                <RText type="T4" color="textLow" style={styles.versionText}>
                  {appName.toUpperCase()} {appVersion}
                </RText>
              </RView>
            </>
          )}
        </RView>
      </RScreen>
    </RView>
  );
};

const styles = StyleSheet.create({
  contentWrap: {
    paddingTop: 6,
  },
  topHeaderWrap: {
    marginBottom: 4,
  },
  topHeaderRow: {
    minHeight: 56,
    alignItems: 'center',
  },
  screenTitle: {
    flex: 1,
    textAlign: 'center',
    letterSpacing: -0.8,
    paddingHorizontal: 12,
  },
  headerSideSpacer: {
    width: 56,
    height: 56,
  },
  loadingWrap: {
    minHeight: 260,
  },
  profileCardContent: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  avatarEmoji: {
    fontSize: 54,
    lineHeight: 64,
  },
  editBadgeText: {
    lineHeight: 16,
  },
  profileNameText: {
    marginTop: 18,
    width: '100%',
    textAlign: 'center',
    paddingHorizontal: 18,
    letterSpacing: -0.3,
  },
  membershipLabelText: {
    marginTop: 8,
    letterSpacing: 3.2,
    width: '100%',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  sectionRow: {
    minHeight: 78,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  sectionRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionRowLeftBlock: {
    flex: 1,
    minWidth: 0,
    marginRight: 10,
  },
  sectionIconBubble: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 14,
  },
  sectionLabel: {
    flexShrink: 1,
    minWidth: 0,
  },
  sectionChevronWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  versionWrap: {
    marginTop: 24,
  },
  versionText: {
    marginTop: 8,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
  },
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
    profileCard: {
      marginTop: 18,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.cardBackground,
      minHeight: 340,
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden',
      paddingVertical: 26,
    },
    profileCardGlowLeft: {
      position: 'absolute',
      left: -35,
      top: '40%',
      width: 180,
      height: 70,
      borderRadius: 48,
      backgroundColor: colors.primaryFade || 'rgba(122,74,242,0.26)',
      opacity: 0.45,
      transform: [{ rotate: '-7deg' }],
    },
    profileCardGlowRight: {
      position: 'absolute',
      right: -30,
      top: '44%',
      width: 170,
      height: 66,
      borderRadius: 44,
      backgroundColor: colors.secondaryFade || 'rgba(101,46,235,0.34)',
      opacity: 0.45,
      transform: [{ rotate: '6deg' }],
    },
    avatarOuterRing: {
      width: 152,
      height: 152,
      borderRadius: 76,
      borderWidth: 2,
      borderColor: colors.stateActive || colors.primary || '#4DA6FF',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    avatarInnerRing: {
      width: 134,
      height: 134,
      borderRadius: 67,
      borderWidth: 2,
      borderColor: colors.strokeHigh || 'rgba(162,124,255,0.36)',
      backgroundColor: settingsTheme.cardBackground,
    },
    avatarEditBadge: {
      position: 'absolute',
      right: 2,
      bottom: 4,
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: settingsTheme.iconColor,
      borderWidth: 2,
      borderColor: settingsTheme.cardBackground,
    },
    sectionsWrap: {
      marginTop: 22,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.cardBackground,
      overflow: 'hidden',
    },
    sectionRowBorder: {
      borderBottomColor: colors.divider || 'rgba(90,48,173,0.18)',
    },
    sectionIconBubble: {
      backgroundColor: settingsTheme.iconBubbleBackground,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
    },
    versionIconBubble: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
  });

export default SettingsScreen;
