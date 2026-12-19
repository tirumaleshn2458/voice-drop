import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AUTH_ROUTES } from '../../navigation/routes';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../customStyles/main';
import { AuthBrandHeader } from './components/AuthBrandHeader';
import { RText as Text } from '../../RivalarcUI/components/RText';

const OTP_LENGTH = 6;

const ForgotPasswordScreen = ({ navigation }) => {
  const [phase, setPhase] = useState('request');
  const [input, setInput] = useState('');
  const [otp, setOtp] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  const startForgotPassword = useAuthStore((state) => state.startForgotPassword);
  const verifyOtp = useAuthStore((state) => state.verifyForgotPasswordOtp);
  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (resendSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setResendSeconds((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const requestOtp = async ({ showSuccessAlert }) => {
    const normalizedInput = `${input || ''}`.trim();
    if (!normalizedInput) {
      setFieldError('Enter your username or email');
      return false;
    }

    setFieldError('');
    setLoading(true);
    try {
      const response = await startForgotPassword({ input: normalizedInput });
      const nextResendSeconds = Number(response?.resend_after_seconds || 30);
      setResendSeconds(Number.isFinite(nextResendSeconds) ? Math.max(0, Math.round(nextResendSeconds)) : 30);
      setPhase('verify');
      if (showSuccessAlert) {
        Alert.alert('Code Sent', 'Check your email for a 6-digit verification code.');
      }
      return true;
    } catch (error) {
      Alert.alert('Request failed', error?.message || 'Unable to send verification code');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const onRequestCode = async () => {
    await requestOtp({ showSuccessAlert: true });
  };

  const onVerifyCode = async () => {
    if (`${otp || ''}`.trim().length !== OTP_LENGTH) {
      setFieldError('Enter the 6-digit code');
      return;
    }

    setFieldError('');
    setLoading(true);
    try {
      const response = await verifyOtp({
        input: `${input || ''}`.trim(),
        otp: `${otp || ''}`.trim(),
      });
      const resetToken = `${response?.reset_token || ''}`.trim();
      if (!resetToken) {
        throw new Error('Unable to verify code');
      }

      navigation.navigate(AUTH_ROUTES.SET_NEW_PASSWORD, {
        resetToken,
        input: `${input || ''}`.trim(),
      });
    } catch (error) {
      Alert.alert('Verify Code', error?.message || 'Invalid or expired code');
    } finally {
      setLoading(false);
    }
  };

  const onResendCode = async () => {
    if (resendSeconds > 0 || loading) {
      return;
    }
    await requestOtp({ showSuccessAlert: false });
  };

  return (
    <View style={styles.container}>
      <AuthBrandHeader
        compact
        title="Forgot Password"
        subtitle={
          phase === 'request'
            ? 'Enter your username or email'
            : 'Enter the 6-digit code we sent'
        }
      />

      {phase === 'request' ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="Username or Email"
            placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
            autoCapitalize="none"
            autoCorrect={false}
            value={input}
            onChangeText={setInput}
            editable={!loading}
          />
          <Pressable style={styles.primaryButton} onPress={onRequestCode} disabled={loading}>
            <Text style={styles.primaryButtonText}>{loading ? 'Please wait...' : 'Send Code'}</Text>
          </Pressable>
        </>
      ) : null}

      {phase === 'verify' ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="6-digit code"
            placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            value={otp}
            onChangeText={(value) => {
              const digitsOnly = `${value || ''}`.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH);
              setOtp(digitsOnly);
            }}
            editable={!loading}
            maxLength={OTP_LENGTH}
          />

          <Pressable style={styles.primaryButton} onPress={onVerifyCode} disabled={loading}>
            <Text style={styles.primaryButtonText}>{loading ? 'Please wait...' : 'Verify Code'}</Text>
          </Pressable>

          <Pressable style={styles.linkButton} onPress={onResendCode} disabled={loading || resendSeconds > 0}>
            <Text style={styles.linkButtonText}>
              {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : 'Resend Code'}
            </Text>
          </Pressable>
        </>
      ) : null}

      {!!fieldError && <Text style={styles.errorText}>{fieldError}</Text>}
    </View>
  );
};

const createStyles = (colors = {}) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bgMain || '#0A0E1A',
      paddingHorizontal: 24,
      paddingTop: 88,
    },
    header: {
      fontSize: 30,
      fontWeight: '700',
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    subtitle: {
      marginTop: 8,
      marginBottom: 20,
      color: colors.textSecondary || colors.textMedium || '#C6CDDD',
    },
    input: {
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
      backgroundColor: colors.bgInput || '#0F1526',
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      marginBottom: 12,
    },
    primaryButton: {
      backgroundColor: colors.buttonPrimaryBg || colors.primary || '#4DA6FF',
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: 'center',
      marginBottom: 12,
    },
    primaryButtonText: {
      color: colors.buttonPrimaryText || colors.textInverse || '#0A0E1A',
      fontWeight: '600',
    },
    linkButton: {
      alignItems: 'center',
      paddingVertical: 8,
    },
    linkButtonText: {
      color: colors.textLow || '#8A93A8',
      fontWeight: '600',
    },
    errorText: {
      color: colors.error || '#FF4D5E',
    },
  });

export default ForgotPasswordScreen;
