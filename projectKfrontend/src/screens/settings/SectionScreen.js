import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, Switch } from 'react-native';
import Slider from '@react-native-community/slider';
import LinearGradient from 'react-native-linear-gradient';
import { CommonActions, useFocusEffect } from '@react-navigation/native';

import { APP_ROUTES, TAB_ROUTES } from '../../navigation/routes';
import { useAuthStore } from '../../store/authStore';
import { useNotificationStore } from '../../store/notificationStore';
import { useSettingsStore } from '../../store/settingsStore';
import { ICONS } from '../../RivalarcUI/assets/icons';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RText } from '../../RivalarcUI/components/RText';
import { RTextField } from '../../RivalarcUI/components/RInput';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { useTheme } from '../../customStyles/main';
import { buildSettingsTheme } from './themeTokens';

const FALLBACK_ICON_POOL = ['user-circle', 'shield-check', 'bell', 'pin', 'edit-pen', 'cloud', 'headset', 'info-circle', 'logout', 'document'];
const LOCATION_RADIUS_MIN_METERS = 100;
const LOCATION_RADIUS_MAX_METERS = 1000;
const LOCATION_RADIUS_STEP_METERS = 25;
const LOCATION_RADIUS_APPLY_COOLDOWN_MS = 1800;

const clampRadiusMeters = (value) => {
  const parsed = Number(value || 0);
  if (!Number.isFinite(parsed)) {
    return LOCATION_RADIUS_MIN_METERS;
  }
  return Math.max(
    LOCATION_RADIUS_MIN_METERS,
    Math.min(LOCATION_RADIUS_MAX_METERS, Math.round(parsed)),
  );
};

const SECTION_META = {
  account: {
    title: 'Account',
    subtitle: 'Manage your profile, credentials, and account status.',
    heroIcon: 'user-circle',
  },
  privacy: {
    title: 'Privacy',
    subtitle: 'Control who can see your profile and interact with you.',
    heroIcon: 'shield-check',
  },
  notifications: {
    title: 'Notifications',
    subtitle: 'Choose what you want to be notified about.',
    heroIcon: 'bell',
  },
  appearance: {
    title: 'Appearance',
    subtitle: 'Customize how the app looks for you.',
    heroIcon: 'edit-pen',
  },
  location: {
    title: 'Location',
    subtitle: 'Control how location powers nearby discovery.',
    heroIcon: 'pin',
  },
  storage: {
    title: 'Storage',
    subtitle: 'Manage your data and storage preferences.',
    heroIcon: 'cloud',
  },
  support: {
    title: 'Support',
    subtitle: 'Find answers and get the support you need.',
    heroIcon: 'headset',
  },
  about: {
    title: 'About',
    subtitle: 'Learn more about the app and our policies.',
    heroIcon: 'info-circle',
  },
  session: {
    title: 'Session',
    subtitle: 'Manage your session and keep your account secure.',
    heroIcon: 'logout',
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

const openExternalLink = async (url) => {
  if (!url) {
    return;
  }

  try {
    await Linking.openURL(url);
  } catch (_error) {
    Alert.alert('Link', 'Unable to open link');
  }
};

const TopHeader = ({
  title,
  subtitle,
  onBack,
  backButtonStyle,
  showHero = false,
  heroIcon = 'edit-pen',
  heroWrapStyle,
  iconTintColor,
}) => {
  return (
    <RView>
      <RView row itemsCenter style={styles.headerRow}>
        <RTouch onPress={onBack} enableSpring springScale={0.92}>
          <RView center style={backButtonStyle}>
            <RIcon name="nav-back" size={24} color={iconTintColor} />
          </RView>
        </RTouch>

        <RText type="T1_Large" color="textHigh" center numberOfLines={1} style={styles.headerTitle}>
          {title}
        </RText>

        <RView style={styles.headerSideSpacer} />
      </RView>

      <RView center>
        <RText type="T3" color="textLow" center style={styles.headerSubtitle}>
          {subtitle}
        </RText>
      </RView>

      {showHero ? (
        <RView center>
          <RView center mt="md" style={heroWrapStyle}>
            <RIcon name={heroIcon} size={42} color={iconTintColor} />
          </RView>
        </RView>
      ) : null}
    </RView>
  );
};

const RowSwitch = ({ enabled, onToggle, iconTintColor }) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const resolvedIconTintColor = iconTintColor || colors?.stateActive || colors?.primary || '#4DA6FF';

  return (
    <Switch
      value={Boolean(enabled)}
      onValueChange={onToggle}
      trackColor={{
        false: colors?.bgMuted || '#1B2440',
        true: resolvedIconTintColor,
      }}
      thumbColor={'white'}
    />
  );
};

const ListRow = ({
  title,
  description,
  icon,
  fallbackKey,
  danger = false,
  onPress,
  rightValue,
  trailing,
  isLast,
  showChevron = true,
  rowDividerStyle,
  iconBubbleStyle,
  valuePillStyle,
  iconTintColor = 'stateActive',
}) => {
  const iconName = resolveIconName(icon, fallbackKey);

  return (
    <RTouch onPress={onPress} disabled={!onPress} enableSpring springScale={0.99}>
      <RView style={[styles.listRowWrap, !isLast && styles.listRowDivider, !isLast && rowDividerStyle]}>
        <RView row itemsCenter style={styles.listRowMain}>
          <RView center style={[styles.iconBubble, iconBubbleStyle]}>
            <RIcon name={iconName} size={20} color={danger ? 'error' : iconTintColor} />
          </RView>

          <RView flex={1} style={styles.listRowTextWrap}>
            <RText type="T2" color={danger ? 'error' : 'textHigh'} numberOfLines={1}>
              {title}
            </RText>
            {description ? (
              <RText type="T3" color={danger ? 'error' : 'textLow'} style={styles.listRowDescription}>
                {description}
              </RText>
            ) : null}
          </RView>
        </RView>

        {trailing ? (
          trailing
        ) : rightValue ? (
          <RView style={[styles.valuePill, valuePillStyle]}>
            <RText type="T3_M" color="stateActive">{rightValue}</RText>
          </RView>
        ) : showChevron ? (
          <RView style={styles.chevronWrap}>
            <RIcon
              name="chevron-right"
              size={20}
              color={danger ? 'error' : iconTintColor}
            />
          </RView>
        ) : null}
      </RView>
    </RTouch>
  );
};

const ThemeTile = ({
  label,
  icon,
  active,
  onPress,
  tileStyle,
  tileActiveStyle,
  checkBubbleStyle,
  iconTintColor = 'stateActive',
}) => {
  return (
    <RTouch onPress={onPress} enableSpring springScale={0.98} style={[styles.themeTile, tileStyle, active && tileActiveStyle]}>
      <RIcon name={icon} size={32} color={iconTintColor} />
      <RText type="T2" color={active ? 'stateActive' : 'textHigh'}>
        {label}
      </RText>      
    </RTouch>
  );
};

const GradientButton = ({ title, onPress, colors, disabled = false }) => {
  return (
    <RTouch onPress={onPress} enableSpring springScale={0.99} disabled={disabled}>
      <LinearGradient
        colors={[colors?.primary, colors?.primary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.gradientButton, disabled && styles.disabledButton]}
      >
        <RText type="T2" color="textInverse">{title}</RText>
      </LinearGradient>
    </RTouch>
  );
};

const SettingsSectionScreen = ({ route, navigation }) => {
  const section = `${route?.params?.section || 'account'}`;
  const theme = useTheme();
  const colors = theme?.themeColors;
  const settingsTheme = useMemo(() => buildSettingsTheme(colors), [colors]);
  const dynamicStyles = useMemo(() => createStyles(colors, settingsTheme), [colors, settingsTheme]);

  const logout = useAuthStore((state) => state.logout);

  const settings = useSettingsStore((state) => state.settings);
  const patchSettings = useSettingsStore((state) => state.patchSettings);
  const cacheSizeBytes = useSettingsStore((state) => state.cacheSizeBytes);
  const refreshCacheSize = useSettingsStore((state) => state.refreshCacheSize);
  const clearCache = useSettingsStore((state) => state.clearCache);
  const loadSettings = useSettingsStore((state) => state.loadSettings);
  const performLogoutAllDevices = useSettingsStore((state) => state.performLogoutAllDevices);
  const performChangePassword = useSettingsStore((state) => state.performChangePassword);
  const performDeactivateAccount = useSettingsStore((state) => state.performDeactivateAccount);
  const performDeleteAccount = useSettingsStore((state) => state.performDeleteAccount);
  const performRequestEmailUpdateCode = useSettingsStore((state) => state.performRequestEmailUpdateCode);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const refreshUnreadCount = useNotificationStore((state) => state.refreshUnreadCount);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [email, setEmail] = useState(settings?.account?.email || '');
  const [radiusDraftMeters, setRadiusDraftMeters] = useState(() =>
    clampRadiusMeters(settings?.location?.explore_radius_meters || LOCATION_RADIUS_MIN_METERS),
  );
  const [radiusEditorOpen, setRadiusEditorOpen] = useState(false);
  const [radiusApplyPending, setRadiusApplyPending] = useState(false);
  const [radiusCooldownUntilMs, setRadiusCooldownUntilMs] = useState(0);

  useEffect(() => {
    if (section === 'storage') {
      refreshCacheSize().catch(() => {});
    }
  }, [refreshCacheSize, section]);

  useEffect(() => {
    if (section !== 'notifications') {
      return;
    }
    refreshUnreadCount().catch(() => {});
  }, [refreshUnreadCount, section]);

  useFocusEffect(
    useCallback(() => {
      loadSettings({ reason: 'settings_section_focus' }).catch(() => {});
    }, [loadSettings]),
  );

  useEffect(() => {
    setEmail(settings?.account?.email || '');
  }, [settings?.account?.email]);

  useEffect(() => {
    if (radiusEditorOpen) {
      return;
    }

    setRadiusDraftMeters(
      clampRadiusMeters(settings?.location?.explore_radius_meters || LOCATION_RADIUS_MIN_METERS),
    );
  }, [radiusEditorOpen, settings?.location?.explore_radius_meters]);

  const cacheSizeLabel = useMemo(() => {
    if (cacheSizeBytes <= 0) {
      return '0 KB';
    }

    const kb = cacheSizeBytes / 1024;
    if (kb < 1024) {
      return `${kb.toFixed(1)} KB`;
    }

    return `${(kb / 1024).toFixed(2)} MB`;
  }, [cacheSizeBytes]);

  const onToggleSetting = useCallback(
    async (patch) => {
      try {
        await patchSettings(patch);
      } catch (error) {
        Alert.alert('Settings', error?.message || 'Unable to update setting');
      }
    },
    [patchSettings],
  );

  const onChangePassword = useCallback(async () => {
    if (!currentPassword.trim() || !newPassword.trim()) {
      Alert.alert('Password', 'Enter current and new password');
      return;
    }

    try {
      await performChangePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      Alert.alert('Password', 'Password updated successfully');
    } catch (error) {
      Alert.alert('Password', error?.message || 'Unable to change password');
    }
  }, [currentPassword, newPassword, performChangePassword]);

  const onStartEmailVerification = useCallback(async () => {
    const normalizedEmail = `${email || ''}`.trim().toLowerCase();
    if (!normalizedEmail) {
      Alert.alert('Email', 'Enter an email address');
      return;
    }

    try {
      const response = await performRequestEmailUpdateCode({ email: normalizedEmail });
      navigation.navigate(APP_ROUTES.SETTINGS_EMAIL_VERIFY, {
        email: normalizedEmail,
        resendAfterSeconds: Number(response?.resend_after_seconds || 30),
      });
    } catch (error) {
      Alert.alert('Email', error?.message || 'Unable to send verification code');
    }
  }, [email, navigation, performRequestEmailUpdateCode]);

  const onDeactivateAccount = useCallback(() => {
    Alert.alert('Deactivate Account', 'This will disable login until reactivated by support.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Deactivate',
        style: 'destructive',
        onPress: async () => {
          try {
            await performDeactivateAccount();
            await logout();
          } catch (error) {
            Alert.alert('Deactivate', error?.message || 'Unable to deactivate account');
          }
        },
      },
    ]);
  }, [logout, performDeactivateAccount]);

  const onDeleteAccount = useCallback(() => {
    Alert.alert('Delete Account', 'This permanently deletes your account and associated data.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await performDeleteAccount();
            await logout();
          } catch (error) {
            Alert.alert('Delete', error?.message || 'Unable to delete account');
          }
        },
      },
    ]);
  }, [logout, performDeleteAccount]);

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

  const confirmAndApplyRadius = useCallback(async () => {
    const currentRadius = clampRadiusMeters(settings?.location?.explore_radius_meters || LOCATION_RADIUS_MIN_METERS);
    const nextRadius = clampRadiusMeters(radiusDraftMeters);
    if (nextRadius === currentRadius || radiusApplyPending) {
      setRadiusEditorOpen(false);
      return;
    }

    const nowMs = Date.now();
    if (radiusCooldownUntilMs > nowMs) {
      Alert.alert('Location', 'Please wait a moment before updating your radius again.');
      return;
    }

    setRadiusApplyPending(true);
    setRadiusCooldownUntilMs(nowMs + LOCATION_RADIUS_APPLY_COOLDOWN_MS);
    try {
      await patchSettings({
        location: {
          explore_radius_meters: nextRadius,
        },
      });
      setRadiusEditorOpen(false);
    } catch (error) {
      setRadiusCooldownUntilMs(0);
      Alert.alert('Location', error?.message || 'Unable to update explore radius');
    } finally {
      setRadiusApplyPending(false);
    }
  }, [
    patchSettings,
    radiusApplyPending,
    radiusCooldownUntilMs,
    radiusDraftMeters,
    settings?.location?.explore_radius_meters,
  ]);

  const requestRadiusApplyConfirmation = useCallback(() => {
    const currentRadius = clampRadiusMeters(settings?.location?.explore_radius_meters || LOCATION_RADIUS_MIN_METERS);
    const nextRadius = clampRadiusMeters(radiusDraftMeters);
    if (nextRadius === currentRadius) {
      setRadiusEditorOpen(false);
      return;
    }

    Alert.alert(
      'Update Explore Radius',
      `Use ${nextRadius}m for nearby discovery?`,
      [
        {
          text: 'Keep Current',
          style: 'cancel',
        },
        {
          text: 'Apply Radius',
          onPress: () => {
            confirmAndApplyRadius();
          },
        },
      ],
    );
  }, [confirmAndApplyRadius, radiusDraftMeters, settings?.location?.explore_radius_meters]);

  const sectionMeta = SECTION_META[section] || SECTION_META.account;
  const isRadiusCoolingDown = radiusCooldownUntilMs > Date.now();

  return (
    <RView flex1 style={dynamicStyles.screenRoot}>
      <RScreen flex1 scroll>
        <RView flex1 px="lg" pb="xl" style={styles.screenContent}>
          <TopHeader
            title={sectionMeta.title}
            subtitle={sectionMeta.subtitle}
            onBack={onBack}
            backButtonStyle={dynamicStyles.backButtonWrap}
            showHero={section === 'privacy'}
            heroIcon={resolveIconName(sectionMeta.heroIcon, `${section}-hero`)}
            heroWrapStyle={dynamicStyles.heroIconWrap}
            iconTintColor={settingsTheme.iconColor}
          />

          {section === 'account' ? (
            <>
              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <ListRow
                  title="Edit Profile"
                  description="Update your public profile information."
                  icon="user-outline"
                  fallbackKey="account-edit-profile"
                  isLast
                  onPress={() => navigation.navigate(APP_ROUTES.EDIT_PROFILE)}
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
              </RView>

              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <RView style={styles.formCardBlock}>
                  <RText type="T2" color="textHigh" style={styles.formCardTitle}>Change Password</RText>

                  <RTextField
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                    placeholder="Current password"
                    secureTextEntry
                    keyboardAvoidDynamic
                    keyboardAvoidPadding={10}
                    containerStyle={dynamicStyles.textFieldContainer}
                    leftElement={<RIcon name={resolveIconName('lock-square', 'account-current-password')} size={19} color={settingsTheme.iconColor} />}
                  />

                  <RTextField
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="New password"
                    secureTextEntry
                    keyboardAvoidDynamic
                    keyboardAvoidPadding={10}
                    containerStyle={dynamicStyles.textFieldContainer}
                    leftElement={<RIcon name={resolveIconName('lock-square', 'account-new-password')} size={19} color={settingsTheme.iconColor} />}
                  />

                  <GradientButton title="Update Password" onPress={onChangePassword} colors={colors} />
                </RView>
              </RView>

              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <RView style={styles.formCardBlock}>
                  <RText type="T2" color="textHigh" style={styles.formCardTitle}>Email Address</RText>

                  <RTextField
                    value={email}
                    onChangeText={setEmail}
                    placeholder="Email"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    keyboardAvoidDynamic
                    keyboardAvoidPadding={10}
                    containerStyle={dynamicStyles.textFieldContainer}
                    leftElement={<RIcon name={resolveIconName('mail', 'account-email')} size={19} color={settingsTheme.iconColor} />}
                  />

                  <GradientButton title="Update Email" onPress={onStartEmailVerification} colors={colors} />
                </RView>
              </RView>

              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <ListRow
                  title="Deactivate Account"
                  description="Temporarily disable your account."
                  icon="user-remove"
                  fallbackKey="account-deactivate"
                  danger
                  onPress={onDeactivateAccount}
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
                <ListRow
                  title="Delete Account"
                  description="Permanently delete your account and data."
                  icon="trash"
                  fallbackKey="account-delete"
                  danger
                  isLast
                  onPress={onDeleteAccount}
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
              </RView>
            </>
          ) : null}

          {section === 'privacy' ? (
            <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
              <ListRow
                title="Private Profile"
                description="Only approved followers can see your content and profile."
                icon="lock-square"
                fallbackKey="privacy-private-profile"
                trailing={
                  <RowSwitch
                    enabled={settings?.privacy?.profile_visibility === 'private'}
                    onToggle={(enabled) =>
                      onToggleSetting({
                        privacy: {
                          profile_visibility: enabled ? 'private' : 'public',
                        },
                      })
                    }
                  />
                }
                showChevron={false}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Blocked Users"
                description="Manage users you've blocked."
                icon="user-remove"
                fallbackKey="privacy-blocked"
                onPress={() => navigation.navigate(APP_ROUTES.SETTINGS_USER_LIST, { listType: 'blocked' })}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Muted Users"
                description="Manage users you've muted."
                icon="volume-off"
                fallbackKey="privacy-muted"
                isLast
                onPress={() => navigation.navigate(APP_ROUTES.SETTINGS_USER_LIST, { listType: 'muted' })}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />
            </RView>
          ) : null}

          {section === 'notifications' ? (
            <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
              <ListRow
                title="Notification Inbox"
                description="Open your in-app notification history."
                icon="bell"
                fallbackKey="notifications-inbox"
                rightValue={unreadCount > 0 ? `${unreadCount}` : null}
                onPress={() => navigation.navigate(APP_ROUTES.NOTIFICATIONS)}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Likes"
                description="Get notified when someone likes your voice."
                icon="activity"
                fallbackKey="notifications-likes"
                trailing={<RowSwitch enabled={settings?.notifications?.likes} onToggle={(enabled) => onToggleSetting({ notifications: { likes: enabled } })} />}
                showChevron={false}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Followers"
                description="Get notified when someone follows you."
                icon="users"
                fallbackKey="notifications-followers"
                trailing={<RowSwitch enabled={settings?.notifications?.followers} onToggle={(enabled) => onToggleSetting({ notifications: { followers: enabled } })} />}
                showChevron={false}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Nearby Activity"
                description="Get notified about voice activity near you."
                icon="activity"
                fallbackKey="notifications-nearby"
                trailing={<RowSwitch enabled={settings?.notifications?.nearby_activity} onToggle={(enabled) => onToggleSetting({ notifications: { nearby_activity: enabled } })} />}
                showChevron={false}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Safety Alerts"
                description="Get important safety and security alerts."
                icon="shield-check"
                fallbackKey="notifications-safety"
                trailing={<RowSwitch enabled={settings?.notifications?.safety_alerts} onToggle={(enabled) => onToggleSetting({ notifications: { safety_alerts: enabled } })} />}
                showChevron={false}
                isLast
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />
            </RView>
          ) : null}

          {section === 'appearance' ? (
            <>
              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <RText type="T4" color="textLow" style={styles.themeTitle}>THEME</RText>

                <RView row style={styles.themeRow} around gap={'sm'}>
                  <RView flex1>
                    <ThemeTile
                      label="Light"
                      icon="sun"
                      active={settings?.appearance?.theme_mode === 'light'}
                      onPress={() => onToggleSetting({ appearance: { theme_mode: 'light' } })}
                      tileStyle={dynamicStyles.themeTile}
                      tileActiveStyle={dynamicStyles.themeTileActive}
                      checkBubbleStyle={dynamicStyles.themeCheckBubble}
                    />
                  </RView>

                  <RView flex1>
                    <ThemeTile
                      label="Dark"
                      icon="moon"
                      active={settings?.appearance?.theme_mode === 'dark'}
                      onPress={() => onToggleSetting({ appearance: { theme_mode: 'dark' } })}
                      tileStyle={dynamicStyles.themeTile}
                      tileActiveStyle={dynamicStyles.themeTileActive}
                      checkBubbleStyle={dynamicStyles.themeCheckBubble}
                    />
                  </RView>

                  <RView flex1>
                    <ThemeTile
                      label="System"
                      icon="device-mobile"
                      active={settings?.appearance?.theme_mode === 'system'}
                      onPress={() => onToggleSetting({ appearance: { theme_mode: 'system' } })}
                      tileStyle={dynamicStyles.themeTile}
                      tileActiveStyle={dynamicStyles.themeTileActive}
                      checkBubbleStyle={dynamicStyles.themeCheckBubble}
                    />
                  </RView>
                </RView>

                <RText type="T3" color="textLow" style={styles.themeDescription}>
                  Follow your device setting. The app will switch between light and dark automatically.
                </RText>

                <RView style={[styles.cardDivider, dynamicStyles.rowDivider]} />

                <ListRow
                  title="Reduce Motion"
                  description="Minimize animations and motion effects throughout the app."
                  icon="hourglass"
                  fallbackKey="appearance-reduce-motion"
                  trailing={
                    <RowSwitch
                      enabled={settings?.appearance?.reduce_motion}
                      onToggle={(enabled) => onToggleSetting({ appearance: { reduce_motion: enabled } })}
                    />
                  }
                  showChevron={false}
                  isLast
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
              </RView>

              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <ListRow
                  title="Why does it matter?"
                  description="Using system theme helps reduce eye strain and saves battery on OLED screens."
                  icon="bulb"
                  fallbackKey="appearance-why-it-matters"
                  showChevron={false}
                  isLast
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
              </RView>
            </>
          ) : null}

          {section === 'location' ? (
            <>
              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <ListRow
                  title="Location Access"
                  description="Allow the app to access your location for nearby features."
                  icon="pin"
                  fallbackKey="location-access"
                  trailing={
                    <RowSwitch
                      enabled={settings?.location?.location_access}
                      onToggle={(enabled) => onToggleSetting({ location: { location_access: enabled } })}
                    />
                  }
                  showChevron={false}
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />

                <ListRow
                  title="Location Precision"
                  description="Choose precise or approximate location accuracy."
                  icon="activity"
                  fallbackKey="location-precision"
                  rightValue={settings?.location?.precision === 'approximate' ? 'Approx.' : 'Precise'}
                  onPress={() =>
                    onToggleSetting({
                      location: {
                        precision: settings?.location?.precision === 'approximate' ? 'precise' : 'approximate',
                      },
                    })
                  }
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />

                <ListRow
                  title="Auto-center Map"
                  description="Center the map on your position when opening feed."
                  icon="device-mobile"
                  fallbackKey="location-auto-center"
                  trailing={
                    <RowSwitch
                      enabled={settings?.location?.auto_center_map}
                      onToggle={(enabled) => onToggleSetting({ location: { auto_center_map: enabled } })}
                    />
                  }
                  showChevron={false}
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />

                <ListRow
                  title="Explore Radius"
                  description="Distance used to find nearby voice drops."
                  icon="pin"
                  fallbackKey="location-explore-radius"
                  rightValue={`${Math.round(Number(settings?.location?.explore_radius_meters || LOCATION_RADIUS_MIN_METERS))}m`}
                  onPress={() => setRadiusEditorOpen((previous) => !previous)}
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />

                {radiusEditorOpen ? (
                  <RView style={[styles.radiusEditorWrap, dynamicStyles.rowDivider]}>
                    <RView row itemsCenter style={styles.radiusEditorHeaderRow}>
                      <RText type="T3_M" color="textLow">
                        Adjust Radius
                      </RText>
                      <RText type="T2" color="textHigh">
                        {radiusDraftMeters}m
                      </RText>
                    </RView>

                    <Slider
                      minimumValue={LOCATION_RADIUS_MIN_METERS}
                      maximumValue={LOCATION_RADIUS_MAX_METERS}
                      step={LOCATION_RADIUS_STEP_METERS}
                      value={radiusDraftMeters}
                      onValueChange={(nextValue) => setRadiusDraftMeters(clampRadiusMeters(nextValue))}
                      minimumTrackTintColor={settingsTheme.iconColor}
                      maximumTrackTintColor={colors?.divider || 'rgba(90,48,173,0.24)'}
                      thumbTintColor={settingsTheme.iconColor}
                      disabled={radiusApplyPending}
                    />

                    <RView row itemsCenter style={styles.radiusBoundsRow}>
                      <RText type="T4" color="textLow">{LOCATION_RADIUS_MIN_METERS}m</RText>
                      <RView flex1 />
                      <RText type="T4" color="textLow">{LOCATION_RADIUS_MAX_METERS}m</RText>
                    </RView>

                    {isRadiusCoolingDown ? (
                      <RText type="T4" color="textLow" style={styles.radiusCooldownNote}>
                        Please wait a moment before applying another radius change.
                      </RText>
                    ) : null}

                    <RView row style={styles.radiusActionRow}>
                      <RTouch
                        onPress={() => {
                          setRadiusDraftMeters(
                            clampRadiusMeters(
                              settings?.location?.explore_radius_meters || LOCATION_RADIUS_MIN_METERS,
                            ),
                          );
                          setRadiusEditorOpen(false);
                        }}
                        enableSpring
                        springScale={0.98}
                        disabled={radiusApplyPending}
                        style={[styles.radiusSecondaryAction, dynamicStyles.valuePill]}
                      >
                        <RText type="T3_M" color="textHigh">Cancel</RText>
                      </RTouch>

                      <RTouch
                        onPress={requestRadiusApplyConfirmation}
                        enableSpring
                        springScale={0.98}
                        disabled={radiusApplyPending || isRadiusCoolingDown}
                        style={[
                          styles.radiusPrimaryAction,
                          dynamicStyles.radiusPrimaryAction,
                          (radiusApplyPending || isRadiusCoolingDown)
                            ? dynamicStyles.radiusPrimaryActionDisabled
                            : null,
                        ]}
                      >
                        {radiusApplyPending ? (
                          <ActivityIndicator size="small" color={colors?.textInverse || '#FFFFFF'} />
                        ) : (
                          <RText type="T3_M" color="textInverse">Apply Radius</RText>
                        )}
                      </RTouch>
                    </RView>
                  </RView>
                ) : null}

                <ListRow
                  title="Distance Unit"
                  description="Choose miles or kilometers for distance labels."
                  icon="document"
                  fallbackKey="location-distance-unit"
                  rightValue={settings?.location?.distance_unit === 'km' ? 'Kilometers' : 'Miles'}
                  onPress={() =>
                    onToggleSetting({
                      location: {
                        distance_unit: settings?.location?.distance_unit === 'km' ? 'mi' : 'km',
                      },
                    })
                  }
                  isLast
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
              </RView>

              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <ListRow
                  title="Location guidance"
                  description="Approximate mode and a smaller radius can improve privacy and reduce battery usage."
                  icon="shield-check"
                  fallbackKey="location-guidance"
                  showChevron={false}
                  isLast
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
              </RView>
            </>
          ) : null}

          {section === 'storage' ? (
            <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
              <ListRow
                title="Cache Size"
                description="Amount of temporary data stored"
                icon="cloud"
                fallbackKey="storage-cache-size"
                rightValue={cacheSizeLabel}
                onPress={() => refreshCacheSize()}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Clear Cache"
                description="Remove temporary files"
                icon="trash"
                fallbackKey="storage-clear-cache"
                onPress={async () => {
                  try {
                    await clearCache();
                    Alert.alert('Storage', 'Cache cleared');
                  } catch (error) {
                    Alert.alert('Storage', error?.message || 'Unable to clear cache');
                  }
                }}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Data Saver"
                description="Reduce data usage"
                icon="hourglass"
                fallbackKey="storage-data-saver"
                trailing={<RowSwitch enabled={settings?.storage?.data_saver} onToggle={(enabled) => onToggleSetting({ storage: { data_saver: enabled } })} />}
                showChevron={false}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Preload on Wi-Fi"
                description="Preload content when connected to Wi-Fi"
                icon="wifi"
                fallbackKey="storage-preload-wifi"
                trailing={<RowSwitch enabled={settings?.storage?.preload_on_wifi} onToggle={(enabled) => onToggleSetting({ storage: { preload_on_wifi: enabled } })} />}
                showChevron={false}
                isLast
                iconBubbleStyle={dynamicStyles.iconBubble}
              />
            </RView>
          ) : null}

          {section === 'support' ? (
            <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
              <ListRow
                title="Help Center"
                description="Find FAQs, guides, and articles to help you."
                icon="headset"
                fallbackKey="support-help-center"
                onPress={() => openExternalLink(settings?.support?.help_center_url)}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Contact Support"
                description="Get in touch with our support team."
                icon="mail"
                fallbackKey="support-contact"
                onPress={() => openExternalLink(settings?.support?.contact_support_url)}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Report Bug"
                description="Found something that isn't working? Let us know."
                icon="bug"
                fallbackKey="support-report-bug"
                onPress={() => openExternalLink(settings?.support?.report_bug_url)}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Feature Request"
                description="Have an idea to improve the app? We'd love to hear it."
                icon="bulb"
                fallbackKey="support-feature-request"
                onPress={() => openExternalLink(settings?.support?.feature_request_url)}
                isLast
                iconBubbleStyle={dynamicStyles.iconBubble}
              />
            </RView>
          ) : null}

          {section === 'about' ? (
            <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <ListRow
                  title="App Version"
                  description="You're using the latest version."
                  icon="info-circle"
                  fallbackKey="about-version"
                  rightValue={`${settings?.about?.version || '0.0.0'}`.replace(/^v/i, '')}
                  valuePillStyle={dynamicStyles.valuePill}
                  onPress={() => {}}
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />

              <ListRow
                title="Terms of Service"
                description="Read the terms and conditions for using our app."
                icon="document"
                fallbackKey="about-terms"
                onPress={() => openExternalLink(settings?.about?.terms_url)}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Privacy Policy"
                description="Learn how we collect, use, and protect your data."
                icon="shield-check"
                fallbackKey="about-privacy"
                onPress={() => openExternalLink(settings?.about?.privacy_url)}
                rowDividerStyle={dynamicStyles.rowDivider}
                iconBubbleStyle={dynamicStyles.iconBubble}
              />

              <ListRow
                title="Open Source Licenses"
                description="View licenses for open source software used in this app."
                icon="document"
                fallbackKey="about-open-source"
                isLast
                onPress={() =>
                  openExternalLink(
                    settings?.about?.open_source_licenses_url || settings?.support?.help_center_url
                  )
                }
                iconBubbleStyle={dynamicStyles.iconBubble}
              />
            </RView>
          ) : null}

          {section === 'session' ? (
            <>
              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <ListRow
                  title="Logout"
                  description="Sign out from this device and end your session."
                  icon="logout"
                  fallbackKey="session-logout"
                  onPress={() => {
                    Alert.alert('Logout', 'Do you want to logout from this device?', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Logout',
                        style: 'destructive',
                        onPress: async () => {
                          try {
                            await logout();
                          } catch (error) {
                            Alert.alert('Session', error?.message || 'Unable to logout');
                          }
                        },
                      },
                    ]);
                  }}
                  rowDividerStyle={dynamicStyles.rowDivider}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />

                <ListRow
                  title="Logout All Devices"
                  description="Sign out from all devices except this one."
                  icon="device-mobile"
                  fallbackKey="session-logout-all"
                  isLast
                  onPress={() => {
                    Alert.alert('Logout All Devices', 'This will end sessions on all devices, including this one.', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Logout All',
                        style: 'destructive',
                        onPress: async () => {
                          try {
                            await performLogoutAllDevices();
                            await logout();
                          } catch (error) {
                            Alert.alert('Session', error?.message || 'Unable to logout all devices');
                          }
                        },
                      },
                    ]);
                  }}
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
              </RView>

              <RView style={[styles.sectionCard, dynamicStyles.sectionCard]}>
                <ListRow
                  title="Keep your account secure"
                  description="Logging out from all devices is a good way to protect your account if you suspect unauthorized access."
                  icon="shield-check"
                  fallbackKey="session-safe"
                  showChevron={false}
                  isLast
                  iconBubbleStyle={dynamicStyles.iconBubble}
                />
              </RView>
            </>
          ) : null}
        </RView>
      </RScreen>
    </RView>
  );
};

const styles = StyleSheet.create({
  screenContent: {
    paddingTop: 6,
    gap: 14,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    letterSpacing: -0.5,
    paddingHorizontal: 12,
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
  headerSubtitle: {
    textAlign: 'center',
    maxWidth: 340,
    lineHeight: 30,
  },
  sectionCard: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  listRowWrap: {
    minHeight: 96,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  listRowMain: {
    flex: 1,
    minWidth: 0,
  },
  listRowTextWrap: {
    minWidth: 0,
  },
  listRowDescription: {
    marginTop: 5,
    lineHeight: 28,
    flexShrink: 1,
  },
  listRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBubble: {
    width: 58,
    height: 58,
    borderRadius: 29,
    marginRight: 14,
  },
  chevronWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTintText: {},
  valuePill: {
    minWidth: 78,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  formCardBlock: {
    padding: 16,
    gap: 12,
  },
  formCardTitle: {
    marginBottom: 2,
  },
  gradientButton: {
    minHeight: 58,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.78,
  },
  themeTitle: {
    letterSpacing: 1.6,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  themeRow: {
    paddingHorizontal: 12,
    marginTop: 12    
  },
  themeTile: {
    flex: 1,
    minHeight: 124,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    position: 'relative',
  },
  themeEmoji: {
    fontSize: 34,
    lineHeight: 38,
  },
  themeCheckBubble: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  themeDescription: {
    paddingHorizontal: 16,
    lineHeight: 30,
    marginTop: 4,
    marginBottom: 10,
  },
  cardDivider: {
    marginHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  radiusEditorWrap: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  radiusEditorHeaderRow: {
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  radiusBoundsRow: {
    marginTop: 2,
    marginBottom: 10,
  },
  radiusActionRow: {
    gap: 10,
  },
  radiusSecondaryAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radiusPrimaryAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radiusCooldownNote: {
    marginTop: 4,
    marginBottom: 8,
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
    heroIconWrap: {
      width: 168,
      height: 168,
      borderRadius: 84,
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    sectionCard: {
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.cardBackground,
    },
    rowDivider: {
      borderBottomColor: colors.divider || 'rgba(90,48,173,0.18)',
    },
    iconBubble: {
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    valuePill: {
      backgroundColor: settingsTheme.iconBubbleBackground,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
    },
    textFieldContainer: {
      borderRadius: 14,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.screenBackground,
    },
    themeTile: {
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.screenBackground,
    },
    themeTileActive: {
      borderColor: settingsTheme.iconColor,
      backgroundColor: 'rgba(134,108,244,0.18)',
    },
    themeCheckBubble: {
      backgroundColor: settingsTheme.iconColor,
    },
    radiusPrimaryAction: {
      backgroundColor: settingsTheme.iconColor,
    },
    radiusPrimaryActionDisabled: {
      opacity: 0.72,
    },
  });

export default SettingsSectionScreen;
