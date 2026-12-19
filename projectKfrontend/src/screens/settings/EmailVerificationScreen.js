import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation, useRoute } from '@react-navigation/native';

import { useSettingsStore } from '../../store/settingsStore';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { useTheme } from '../../customStyles/main';
import { buildSettingsTheme } from './themeTokens';

const OTP_LENGTH = 6;

const SettingsEmailVerificationScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const theme = useTheme();
  const colors = theme?.themeColors;
  const settingsTheme = useMemo(() => buildSettingsTheme(colors), [colors]);
  const styles = useMemo(() => createStyles(colors, settingsTheme), [colors, settingsTheme]);

  const email = `${route?.params?.email || ''}`.trim().toLowerCase();
  const initialResendAfter = Number(route?.params?.resendAfterSeconds || 30);

  const performRequestEmailUpdateCode = useSettingsStore((state) => state.performRequestEmailUpdateCode);
  const performVerifyEmailUpdateCode = useSettingsStore((state) => state.performVerifyEmailUpdateCode);
  const performUpdateEmail = useSettingsStore((state) => state.performUpdateEmail);
  const loadSettings = useSettingsStore((state) => state.loadSettings);

  const [otp, setOtp] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(Math.max(0, initialResendAfter));

  const otpInputRef = useRef(null);

  useEffect(() => {
    if (resendSeconds <= 0) {
      return undefined;
    }

    const timer = setInterval(() => {
      setResendSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [resendSeconds]);

  const onChangeOtp = useCallback((value) => {
    const normalized = `${value || ''}`.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH);
    setOtp(normalized);
  }, []);

  const onResend = useCallback(async () => {
    if (!email || resending || resendSeconds > 0) {
      return;
    }

    setResending(true);
    try {
      const response = await performRequestEmailUpdateCode({ email });
      const nextCooldown = Number(response?.resend_after_seconds || 30);
      setResendSeconds(Math.max(0, nextCooldown));
      Alert.alert('Verification', 'A new verification code has been sent.');
    } catch (error) {
      Alert.alert('Verification', error?.message || 'Unable to resend verification code');
    } finally {
      setResending(false);
    }
  }, [email, performRequestEmailUpdateCode, resendSeconds, resending]);

  const onVerify = useCallback(async () => {
    const normalizedOtp = `${otp || ''}`.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH);
    if (normalizedOtp.length !== OTP_LENGTH) {
      Alert.alert('Verification', 'Enter the 6-digit verification code.');
      return;
    }

    if (!email) {
      Alert.alert('Verification', 'Missing email for verification. Please go back and try again.');
      return;
    }

    setVerifying(true);
    try {
      const verifyResponse = await performVerifyEmailUpdateCode({ email, otp: normalizedOtp });
      const token = `${verifyResponse?.email_verification_token || ''}`.trim();
      if (!token) {
        throw new Error('Unable to verify code');
      }

      await performUpdateEmail({
        email,
        emailVerificationToken: token,
      });
      await loadSettings({
        force: true,
        reason: 'settings_email_updated',
      });
      Alert.alert('Email', 'Email updated successfully.');
      navigation.goBack();
    } catch (error) {
      Alert.alert('Verification', error?.message || 'Invalid or expired verification code');
    } finally {
      setVerifying(false);
    }
  }, [email, loadSettings, navigation, otp, performUpdateEmail, performVerifyEmailUpdateCode]);

  const otpBoxes = Array.from({ length: OTP_LENGTH }, (_, index) => otp[index] || '');

  return (
    <RView flex1 style={styles.screenRoot}>
      <RScreen flex1 scroll>
        <RView flex1 px="lg" pb="xl" style={styles.contentWrap}>
          <RView row itemsCenter style={styles.headerRow}>
            <RTouch onPress={() => navigation.goBack()} enableSpring springScale={0.92}>
              <RView center style={styles.backButtonWrap}>
                <RIcon name="nav-back" size={24} color={settingsTheme.iconColor} />
              </RView>
            </RTouch>

            <RText type="T1_Large" color="textInverse" center numberOfLines={1} style={styles.titleText}>
              Verify Your Email
            </RText>

            <RView style={styles.headerSideSpacer} />
          </RView>

          <RView center>
            <RView center style={styles.heroIconWrap}>
              <RIcon name="mail" size={38} color={settingsTheme.iconColor} />
            </RView>

            <RText type="T3" color="textLow" center style={styles.subtitleText}>
              Enter the 6-digit code sent to
            </RText>
            <RText type="T3_M" color="textHigh" center numberOfLines={1} style={[styles.emailText, styles.iconTintText]}>
              {email || 'unknown@email.com'}
            </RText>
          </RView>

          <RView style={styles.tipCard}>
            <RView row itemsCenter gap="md">
              <RView center style={styles.tipIconBubble}>
                <RIcon name="shield-check" size={17} color={settingsTheme.iconColor} />
              </RView>
              <RView flex={1}>
                <RText type="T3_M" color="textHigh">Can't find the email?</RText>
                <RText type="T4" color="textLow" style={styles.tipSubText}>
                  Check your spam or junk folder.
                </RText>
              </RView>
              <RTouch onPress={onResend} disabled={resending || resendSeconds > 0}>
                <RText
                  type="T3_M"
                  color={resending || resendSeconds > 0 ? 'textMuted' : 'textHigh'}
                  style={[styles.resendInlineText, !resending && resendSeconds <= 0 && styles.iconTintText]}
                >
                  {resending ? 'Sending...' : 'Resend'}
                </RText>
              </RTouch>
            </RView>
          </RView>

          <RText type="T2" color="textInverse" center style={styles.otpLabelText}>
            Enter Verification Code
          </RText>

          <RTouch onPress={() => otpInputRef.current?.focus()}>
            <RView row between style={styles.otpRow}>
              {otpBoxes.map((value, index) => {
                const active = index === otp.length && otp.length < OTP_LENGTH;
                return (
                  <RView key={`settings-email-otp-${index}`} center style={[styles.otpCell, active && styles.otpCellActive]}>
                    <RText type="T2" color="textInverse">
                      {value || '-'}
                    </RText>
                  </RView>
                );
              })}
            </RView>
          </RTouch>

          <TextInput
            ref={otpInputRef}
            value={otp}
            onChangeText={onChangeOtp}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            maxLength={OTP_LENGTH}
            style={styles.hiddenInput}
          />

          <RView center mt="md">
            <RText type="T4" color="textLow">
              Didn't receive a code?
            </RText>
            <RTouch onPress={onResend} disabled={resending || resendSeconds > 0}>
              <RText
                type="T3_M"
                color={resending || resendSeconds > 0 ? 'textMuted' : 'textHigh'}
                style={[styles.resendText, !resending && resendSeconds <= 0 && styles.iconTintText]}
              >
                {resending ? 'Sending...' : resendSeconds > 0 ? `Resend Code (${resendSeconds}s)` : 'Resend Code'}
              </RText>
            </RTouch>
          </RView>

          <RTouch
            onPress={onVerify}
            enableSpring
            springScale={0.98}
            disabled={verifying}
            style={styles.verifyButtonTouch}
          >
            <LinearGradient
              colors={[colors?.primary || '#4DA6FF', colors?.secondary || '#4DA6FF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.verifyButtonGradient}
            >
              <RText type="T2" color="textInverse">{verifying ? 'Verifying...' : 'Verify Code'}</RText>
            </LinearGradient>
          </RTouch>

          <RView style={styles.privacyCard}>
            <RView row itemsCenter gap="md">
              <RView center style={styles.tipIconBubble}>
                <RIcon name="shield-check" size={16} color={settingsTheme.iconColor} />
              </RView>
              <RView flex={1}>
                <RText type="T3_M" color="textHigh">Secure & Private</RText>
                <RText type="T4" color="textLow" style={styles.tipSubText}>
                  We never share your account details with anyone.
                </RText>
              </RView>
            </RView>
          </RView>
        </RView>
      </RScreen>
    </RView>
  );
};

const createStyles = (colors = {}, settingsTheme = buildSettingsTheme(colors)) =>
  StyleSheet.create({
    screenRoot: {
      backgroundColor: settingsTheme.screenBackground,
    },
    contentWrap: {
      paddingTop: 6,
      gap: 14,
    },
    headerRow: {
      minHeight: 56,
      alignItems: 'center',
    },
    headerSideSpacer: {
      width: 56,
      height: 56,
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
      width: 142,
      height: 142,
      borderRadius: 71,
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    titleText: {
      flex: 1,
      textAlign: 'center',
      letterSpacing: -0.5,
      paddingHorizontal: 12,
    },
    subtitleText: {
      marginTop: 12,
    },
    emailText: {
      marginTop: 4,
      maxWidth: '100%',
    },
    tipCard: {
      marginTop: 6,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.cardBackground,
      padding: 14,
    },
    tipIconBubble: {
      width: 42,
      height: 42,
      borderRadius: 21,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    tipSubText: {
      marginTop: 4,
      lineHeight: 20,
    },
    resendInlineText: {
      letterSpacing: 0.1,
    },
    otpLabelText: {
      marginTop: 6,
    },
    otpRow: {
      marginTop: 8,
      gap: 8,
    },
    otpCell: {
      flex: 1,
      minHeight: 62,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.screenBackground,
    },
    otpCellActive: {
      borderColor: colors.stateActive || colors.primary || '#4DA6FF',
    },
    hiddenInput: {
      width: 1,
      height: 1,
      opacity: 0,
      position: 'absolute',
      bottom: -24,
    },
    resendText: {
      marginTop: 6,
    },
    verifyButtonTouch: {
      marginTop: 14,
    },
    verifyButtonGradient: {
      minHeight: 58,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    privacyCard: {
      marginTop: 4,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.cardBackground,
      padding: 14,
      marginBottom: 20,
    },
    iconTintText: {
      color: settingsTheme.iconColor,
    },
  });

export default SettingsEmailVerificationScreen;
