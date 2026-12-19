import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { CommonActions } from '@react-navigation/native';

import { TAB_ROUTES } from '../../navigation/routes';
import { fetchMyProfile, updateMyProfile } from '../../services/profile/profileApi';
import { ICONS } from '../../RivalarcUI/assets/icons';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RText } from '../../RivalarcUI/components/RText';
import { RTextField } from '../../RivalarcUI/components/RInput';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { useTheme } from '../../customStyles/main';
import { buildSettingsTheme } from '../settings/themeTokens';

const FALLBACK_ICON_POOL = ['user-outline', 'mail', 'activity', 'document', 'shield-check', 'headset', 'cloud', 'hourglass', 'users', 'pin'];

const resolveIconName = (candidate, fallbackKey = 'default') => {
  if (candidate && ICONS[candidate]) {
    return candidate;
  }

  const hash = `${fallbackKey}`
    .split('')
    .reduce((sum, ch) => sum + ch.charCodeAt(0), 0);

  return FALLBACK_ICON_POOL[hash % FALLBACK_ICON_POOL.length];
};

const EditProfileScreen = ({ navigation }) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const settingsTheme = useMemo(() => buildSettingsTheme(colors), [colors]);
  const styles = useMemo(() => createStyles(colors, settingsTheme), [colors, settingsTheme]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    username: '',
    email: '',
    emoji: '',
    full_name: '',
    bio: '',
    avatar_url: '',
  });

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const profile = await fetchMyProfile();
      setForm({
        username: profile?.username || '',
        email: profile?.email || '',
        emoji: profile?.emoji || '',
        full_name: profile?.full_name || '',
        bio: profile?.bio || '',
        avatar_url: profile?.avatar_url || '',
      });
    } catch (error) {
      Alert.alert('Edit Profile', error?.message || 'Unable to load profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const onSave = useCallback(async () => {
    setSaving(true);
    try {
      await updateMyProfile({
        emoji: `${form.emoji || ''}`.trim() || undefined,
        full_name: `${form.full_name || ''}`.trim(),
        bio: `${form.bio || ''}`.trim(),
        avatar_url: `${form.avatar_url || ''}`.trim() || undefined,
      });
      navigation.goBack();
    } catch (error) {
      Alert.alert('Edit Profile', error?.message || 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  }, [form.avatar_url, form.bio, form.emoji, form.full_name, navigation]);

  const onBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }

    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: TAB_ROUTES.PROFILE }],
      }),
    );
  }, [navigation]);

  return (
    <RView flex1 style={styles.screenRoot}>
      <RScreen flex1 scroll>
        <RView flex1 px="lg" pb="xl" style={baseStyles.contentWrap}>
          <RView row itemsCenter style={baseStyles.headerRow}>
            <RTouch onPress={onBack} enableSpring springScale={0.92}>
              <RView center style={styles.backButtonWrap}>
                <RIcon name="nav-back" size={24} color={settingsTheme.iconColor} />
              </RView>
            </RTouch>

            <RText type="T1_Large" color="textInverse" center numberOfLines={1} style={baseStyles.titleText}>
              Edit Profile
            </RText>

            <RView style={baseStyles.headerSideSpacer} />
          </RView>

          <RView center>
            <RText type="T3" color="textLow" center style={baseStyles.subtitleText}>
              Update your information and manage how others see you.
            </RText>
          </RView>

          {loading ? (
            <RView center style={baseStyles.loadingWrap}>
              <ActivityIndicator />
            </RView>
          ) : (
            <RView mt="lg" gap="md">
              <RView gap="xs">
                <RText type="T5" color="textLow" style={baseStyles.fieldLabel}>USERNAME (READ ONLY)</RText>
                <RView style={[baseStyles.readOnlyField, styles.fieldSurface]}>
                  <RText type="T2" color="textMuted" numberOfLines={1}>@{form.username || 'unknown'}</RText>
                  <RIcon name={resolveIconName('user-outline', 'edit-profile-username')} size={19} color={settingsTheme.iconColor} />
                </RView>
              </RView>

              <RView gap="xs">
                <RText type="T5" color="textLow" style={baseStyles.fieldLabel}>EMAIL</RText>
                <RView style={[baseStyles.readOnlyField, styles.fieldSurface]}>
                  <RText type="T2" color="textMuted" numberOfLines={1}>{form.email || 'Not available'}</RText>
                  <RIcon name={resolveIconName('mail', 'edit-profile-email')} size={19} color={settingsTheme.iconColor} />
                </RView>
              </RView>

              <RView gap="xs">
                <RText type="T5" color="textLow" style={baseStyles.fieldLabel}>EMOJI</RText>
                <RTextField
                  value={form.emoji}
                  onChangeText={(value) => setForm((state) => ({ ...state, emoji: value }))}
                  placeholder="mic"
                  maxLength={8}
                  keyboardAvoidDynamic
                  keyboardAvoidPadding={10}
                  containerStyle={styles.inputSurface}
                  leftElement={<RText style={baseStyles.emojiValue}>{form.emoji || ':)'}</RText>}
                  rightElement={<RIcon name="chevron-right" size={19} color={settingsTheme.iconColor} />}
                />
              </RView>

              <RView gap="xs">
                <RText type="T5" color="textLow" style={baseStyles.fieldLabel}>DISPLAY NAME</RText>
                <RTextField
                  value={form.full_name}
                  onChangeText={(value) => setForm((state) => ({ ...state, full_name: value }))}
                  placeholder="Your display name"
                  maxLength={120}
                  keyboardAvoidDynamic
                  keyboardAvoidPadding={10}
                  containerStyle={styles.inputSurface}
                  leftElement={<RIcon name={resolveIconName('user-outline', 'edit-profile-display-name')} size={19} color={settingsTheme.iconColor} />}
                />
              </RView>

              <RView gap="xs">
                <RText type="T5" color="textLow" style={baseStyles.fieldLabel}>BIO</RText>
                <RTextField
                  value={form.bio}
                  onChangeText={(value) => setForm((state) => ({ ...state, bio: value }))}
                  placeholder="Tell others about your voice"
                  multiline
                  numberOfLines={4}
                  maxLength={220}
                  showCounter
                  keyboardAvoidDynamic
                  keyboardAvoidPadding={10}
                  containerStyle={[styles.inputSurface, baseStyles.bioInput]}
                  leftElement={<RIcon name={resolveIconName('activity', 'edit-profile-bio')} size={19} color={settingsTheme.iconColor} />}
                />
              </RView>

              <RView gap="xs">
                <RText type="T5" color="textLow" style={baseStyles.fieldLabel}>AVATAR URL (OPTIONAL)</RText>
                <RTextField
                  value={form.avatar_url}
                  onChangeText={(value) => setForm((state) => ({ ...state, avatar_url: value }))}
                  placeholder="https://..."
                  autoCapitalize="none"
                  keyboardType="url"
                  maxLength={500}
                  keyboardAvoidDynamic
                  keyboardAvoidPadding={10}
                  containerStyle={styles.inputSurface}
                  leftElement={<RIcon name={resolveIconName('document', 'edit-profile-avatar-url')} size={19} color={settingsTheme.iconColor} />}
                />
                <RText type="T4" color="textLow">Paste a link to your avatar image</RText>
              </RView>

              <RTouch
                onPress={onSave}
                enableSpring
                springScale={0.99}
                disabled={saving}
                style={baseStyles.saveButtonTouch}
              >
                <LinearGradient
                  colors={[colors?.primary, colors?.primary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[baseStyles.saveButtonGradient, saving && baseStyles.disabledButton]}
                >
                  <RText type="T2" color="textInverse">{saving ? 'Saving...' : 'Save Changes'}</RText>
                </LinearGradient>
              </RTouch>
            </RView>
          )}
        </RView>
      </RScreen>
    </RView>
  );
};

const baseStyles = StyleSheet.create({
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
    letterSpacing: -0.5,
    paddingHorizontal: 12,
  },
  subtitleText: {
    lineHeight: 30,
    maxWidth: 330,
  },
  loadingWrap: {
    minHeight: 260,
  },
  fieldLabel: {
    letterSpacing: 1.4,
  },
  readOnlyField: {
    minHeight: 74,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  emojiValue: {
    fontSize: 30,
    lineHeight: 34,
  },
  chevronText: {
    fontSize: 30,
    lineHeight: 30,
    marginTop: -2,
  },
  bioInput: {
    minHeight: 142,
    alignItems: 'flex-start',
  },
  saveButtonTouch: {
    marginTop: 8,
  },
  saveButtonGradient: {
    minHeight: 58,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.78,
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
    fieldSurface: {
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.cardBackground,
    },
    inputSurface: {
      borderRadius: 16,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.screenBackground,
    },
  });

export default EditProfileScreen;
