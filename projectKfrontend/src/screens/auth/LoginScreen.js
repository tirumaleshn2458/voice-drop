import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AUTH_ROUTES } from '../../navigation/routes';
import { useAuthStore } from '../../store/authStore';
import {
  signInWithAppleProvider,
  signInWithGoogleProvider,
} from '../../services/auth/socialProviders';
import { APP_CONFIG } from '../../config';
import { useTheme } from '../../customStyles/main';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RText as Text } from '../../RivalarcUI/components/RText';
import { AuthBrandHeader } from './components/AuthBrandHeader';
import { AuthSocialButtons } from './components/AuthSocialButtons';

const LoginScreen = ({ navigation }) => {
  const [input, setInput] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const status = useAuthStore((state) => state.status);
  const login = useAuthStore((state) => state.login);
  const loginWithSocial = useAuthStore((state) => state.loginWithSocial);
  const clearError = useAuthStore((state) => state.clearError);
  const error = useAuthStore((state) => state.error);
  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const openExternalUrl = async (url) => {
    const target = `${url || ''}`.trim();
    if (!target) {
      return;
    }

    try {
      await Linking.openURL(target);
    } catch (_error) {
      Alert.alert('Link', 'Unable to open link');
    }
  };

  const isBusy = status === 'bootstrapping';
  const onBack = () => {
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
      return;
    }
    navigation.navigate(AUTH_ROUTES.WELCOME);
  };

  const onLogin = async () => {
    const nextErrors = {};
    if (!`${input || ''}`.trim()) {
      nextErrors.input = 'Enter your username or email';
    }
    if (!`${password || ''}`.trim()) {
      nextErrors.password = 'Enter your password';
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    clearError();
    try {
      await login({ input: `${input}`.trim(), password });
    } catch (loginError) {
      Alert.alert('Login failed', loginError?.message || 'Unable to login');
    }
  };

  const onGoogle = async () => {
    try {
      const response = await signInWithGoogleProvider();
      await loginWithSocial({
        provider: 'google',
        token: response.token,
        email: response.email,
        providerUserId: response.providerUserId,
        fullName: response.fullName,
      });
    } catch (socialError) {
      Alert.alert('Google login', socialError?.message || 'Google sign-in failed');
    }
  };

  const onApple = async () => {
    try {
      const response = await signInWithAppleProvider();
      await loginWithSocial({
        provider: 'apple',
        token: response.token,
        email: response.email,
        providerUserId: response.providerUserId,
        fullName: response.fullName,
      });
    } catch (socialError) {
      Alert.alert('Apple login', socialError?.message || 'Apple sign-in failed');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topRow}>
            <Pressable
              style={styles.backButton}
              onPress={onBack}
              disabled={isBusy}
              hitSlop={10}
            >
              <RIcon
                name="nav-back"
                size={18}
                color={colors?.textPrimary || colors?.textHigh || '#F2F5FA'}
              />
            </Pressable>
            <Pressable
              style={styles.signUpRow}
              onPress={() => navigation.navigate(AUTH_ROUTES.REGISTER)}
              disabled={isBusy}
            >
              <Text style={styles.signUpLabel}>{"Don't have an account?"}</Text>
              <Text style={styles.signUpAction}> Sign Up</Text>
            </Pressable>
          </View>

          <AuthBrandHeader
            title="Welcome back"
            subtitle="Log in to continue discovering and sharing real voices around you."
          />

          <View style={styles.formSection}>
            <Text style={styles.label}>Email or Username</Text>
            <View style={styles.inputShell}>
              <TextInput
                style={styles.input}
                placeholder="Enter your email or username"
                placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
                value={input}
                autoCapitalize="none"
                onChangeText={(value) => {
                  setInput(value);
                  setFieldErrors((state) => ({ ...state, input: '' }));
                }}
                editable={!isBusy}
              />
            </View>
            {!!fieldErrors.input && <Text style={styles.errorText}>{fieldErrors.input}</Text>}

            <Text style={styles.label}>Password</Text>
            <View style={styles.inputShell}>
              <TextInput
                style={styles.input}
                placeholder="Enter your password"
                placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  setFieldErrors((state) => ({ ...state, password: '' }));
                }}
                editable={!isBusy}
              />
              <Pressable
                onPress={() => setShowPassword((state) => !state)}
                style={styles.eyeToggle}
                disabled={isBusy}
                hitSlop={8}
              >
                <Text style={styles.eyeToggleText}>{showPassword ? 'Hide' : 'Show'}</Text>
              </Pressable>
            </View>
            {!!fieldErrors.password && <Text style={styles.errorText}>{fieldErrors.password}</Text>}
            {!!error && <Text style={styles.errorText}>{error}</Text>}

            <Pressable
              style={styles.forgotPasswordRow}
              onPress={() => navigation.navigate(AUTH_ROUTES.FORGOT_PASSWORD)}
              disabled={isBusy}
            >
              <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
            </Pressable>

            <Pressable style={[styles.primaryButton, isBusy && styles.disabledButton]} onPress={onLogin} disabled={isBusy}>
              <Text style={styles.primaryButtonText}>{isBusy ? 'Please wait...' : 'Log In'}</Text>
            </Pressable>
          </View>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </View>

          <AuthSocialButtons
            onGoogle={onGoogle}
            onApple={onApple}
            disabled={isBusy}
          />

          <View style={styles.securityCard}>
            <View style={styles.securityCardCopy}>
              <Text style={styles.securityTitle}>Your data is safe</Text>
              <Text style={styles.securitySubtitle}>We never share your data with anyone.</Text>
            </View>
            <Text style={styles.securityArrow}>›</Text>
          </View>

          <Text style={styles.termsText}>
            By continuing, you agree to our{' '}
            <Text style={styles.termsLink} onPress={() => openExternalUrl(APP_CONFIG.urls.termsUrl)}>
              Terms of Service
            </Text>{' '}
            and{' '}
            <Text style={styles.termsLink} onPress={() => openExternalUrl(APP_CONFIG.urls.privacyUrl)}>
              Privacy Policy
            </Text>.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const createStyles = (colors = {}) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.bgMain || '#0A0E1A',
    },
    keyboardContainer: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: 18,
      paddingTop: 14,
      paddingBottom: 24,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    backButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: colors.bgElevated || 'rgba(9,14,37,0.95)',
    },
    signUpRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
      marginLeft: 12,
      justifyContent: 'flex-end',
    },
    signUpLabel: {
      fontSize: 13,
      color: colors.textLow || '#8A93A8',
      flexShrink: 1,
      textAlign: 'right',
    },
    signUpAction: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primary || '#4DA6FF',
    },
    heroSection: {
      flexDirection: 'row',
      marginBottom: 16,
      minHeight: 168,
    },
    heroTextBlock: {
      flex: 1,
      justifyContent: 'center',
    },
    heroTitleTop: {
      fontSize: 38,
      fontWeight: '700',
      lineHeight: 38,
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    heroTitleAccent: {
      fontSize: 38,
      fontWeight: '700',
      lineHeight: 40,
      color: colors.primary || '#4DA6FF',
      marginTop: 2,
    },
    heroSubtitle: {
      marginTop: 10,
      fontSize: 15,
      lineHeight: 21,
      color: colors.textSecondary || colors.textMedium || '#C6CDDD',
    },
    logoContainer: {
      width: 120,
      height: 168,
      marginLeft: 12,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.borderStrong || colors.strokeHigh || 'rgba(162,124,255,0.36)',
      overflow: 'hidden',
      backgroundColor: colors.bgElevated || 'rgba(9,14,37,0.95)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 8,
    },
    logo: {
      width: '100%',
      height: '100%',
    },
    formSection: {
      marginTop: 2,
    },
    label: {
      fontSize: 14,
      marginBottom: 8,
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      fontWeight: '500',
    },
    inputShell: {
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      borderRadius: 12,
      backgroundColor: colors.bgInput || '#0F1526',
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      marginBottom: 10,
    },
    input: {
      flex: 1,
      paddingVertical: 13,
      fontSize: 15,
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    eyeToggle: {
      marginLeft: 10,
      paddingVertical: 4,
      paddingHorizontal: 2,
    },
    eyeToggleText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textLow || '#8A93A8',
    },
    errorText: {
      marginBottom: 8,
      marginTop: -2,
      fontSize: 13,
      color: colors.error || '#FF4D5E',
    },
    forgotPasswordRow: {
      alignSelf: 'flex-end',
      marginTop: 2,
      marginBottom: 16,
    },
    forgotPasswordText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.primary || '#4DA6FF',
    },
    primaryButton: {
      backgroundColor: colors.buttonPrimaryBg || colors.primary || '#4DA6FF',
      borderRadius: 12,
      paddingVertical: 14,
      alignItems: 'center',
    },
    primaryButtonText: {
      color: colors.buttonPrimaryText || colors.textInverse || '#0A0E1A',
      fontSize: 20,
      fontWeight: '600',
    },
    disabledButton: {
      opacity: 0.72,
    },
    dividerRow: {
      marginTop: 22,
      marginBottom: 16,
      flexDirection: 'row',
      alignItems: 'center',
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.divider || 'rgba(90,48,173,0.18)',
    },
    dividerText: {
      marginHorizontal: 14,
      color: colors.textLow || '#8A93A8',
      fontSize: 14,
    },
    socialRow: {
      flexDirection: 'row',
    },
    socialButton: {
      flex: 1,
      borderRadius: 12,
      backgroundColor: colors.surfaceElevated || colors.bgElevated || 'rgba(9,14,37,0.95)',
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      paddingVertical: 13,
      alignItems: 'center',
    },
    socialButtonLeft: {
      marginRight: 5,
    },
    socialButtonRight: {
      marginLeft: 5,
    },
    socialButtonText: {
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      fontSize: 17,
      fontWeight: '600',
    },
    securityCard: {
      marginTop: 18,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: colors.surfaceElevated || colors.bgElevated || 'rgba(9,14,37,0.95)',
      paddingVertical: 14,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    securityCardCopy: {
      flex: 1,
      paddingRight: 12,
    },
    securityTitle: {
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      fontWeight: '600',
      fontSize: 15,
      marginBottom: 2,
    },
    securitySubtitle: {
      color: colors.textLow || '#8A93A8',
      fontSize: 13,
      lineHeight: 18,
    },
    securityArrow: {
      color: colors.primary || '#4DA6FF',
      fontSize: 24,
      lineHeight: 24,
      paddingLeft: 4,
    },
    termsText: {
      marginTop: 14,
      color: colors.textLow || '#8A93A8',
      fontSize: 12,
      lineHeight: 18,
      textAlign: 'center',
    },
    termsLink: {
      color: colors.primary || '#4DA6FF',
      fontWeight: '600',
    },
  });

export default LoginScreen;
