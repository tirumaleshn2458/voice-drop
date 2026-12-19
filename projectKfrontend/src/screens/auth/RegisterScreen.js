import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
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
import { useTheme } from '../../customStyles/main';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RText as Text } from '../../RivalarcUI/components/RText';
import { AuthBrandHeader } from './components/AuthBrandHeader';

const USERNAME_REGEX = /^[a-z0-9_]{3,40}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SPECIAL_CHAR_REGEX = /[^A-Za-z0-9]/;

const TOTAL_STEPS = 5;
const OTP_LENGTH = 6;
const USERNAME_CHECK_DEBOUNCE_MS = 350;
const DEFAULT_RESEND_SECONDS = 30;
const DEFAULT_EXPIRY_SECONDS = 600;
const DISPLAY_NAME_MAX = 30;
const BIO_MAX = 120;

const USERNAME_TIPS = [
  '3-40 characters',
  'Letters, numbers, and underscores only',
  'No spaces or special characters',
];
const EMOJI_CHOICES = ['🙂', '😎', '🤔', '🤩', '🔥', '💜', '🚀'];

const normalizeUsername = (value) => `${value || ''}`.trim().toLowerCase();
const normalizeEmail = (value) => `${value || ''}`.trim().toLowerCase();

const validatePassword = (value) => {
  const password = `${value || ''}`;
  if (password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include a lowercase letter';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include an uppercase letter';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include a number';
  }
  if (!SPECIAL_CHAR_REGEX.test(password)) {
    return 'Password must include a special character';
  }
  return '';
};

const formatSeconds = (seconds) => {
  const safeSeconds = Math.max(0, Number(seconds || 0));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const RegisterScreen = ({ navigation }) => {
  const [step, setStep] = useState(1);

  const [username, setUsername] = useState('');
  const [usernameAvailability, setUsernameAvailability] = useState({
    state: 'idle',
    normalized: '',
    message: '',
  });

  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [emailVerificationToken, setEmailVerificationToken] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [codeExpiresSeconds, setCodeExpiresSeconds] = useState(0);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState('🙂');

  const [fieldError, setFieldError] = useState('');
  const [loadingAction, setLoadingAction] = useState(false);

  const usernameCheckRequestRef = useRef(0);
  const usernameDebounceRef = useRef(null);
  const otpInputRef = useRef(null);

  const register = useAuthStore((state) => state.register);
  const checkUsernameAvailability = useAuthStore((state) => state.checkUsernameAvailability);
  const requestRegisterEmailCode = useAuthStore((state) => state.requestRegisterEmailCode);
  const verifyRegisterEmailCode = useAuthStore((state) => state.verifyRegisterEmailCode);
  const status = useAuthStore((state) => state.status);
  const clearError = useAuthStore((state) => state.clearError);
  const error = useAuthStore((state) => state.error);

  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isRegisterBusy = status === 'bootstrapping';

  useEffect(() => {
    return () => {
      if (usernameDebounceRef.current) {
        clearTimeout(usernameDebounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (resendSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setResendSeconds((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  useEffect(() => {
    if (codeExpiresSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCodeExpiresSeconds((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [codeExpiresSeconds]);

  const runUsernameAvailabilityCheck = async (normalizedUsername) => {
    const requestId = usernameCheckRequestRef.current + 1;
    usernameCheckRequestRef.current = requestId;
    setUsernameAvailability({
      state: 'checking',
      normalized: normalizedUsername,
      message: 'Checking availability...',
    });

    try {
      const response = await checkUsernameAvailability({ username: normalizedUsername });
      if (requestId !== usernameCheckRequestRef.current) {
        return { stale: true };
      }

      const normalizedFromApi = normalizeUsername(response?.username || normalizedUsername);
      const available = Boolean(response?.available);
      setUsernameAvailability({
        state: available ? 'available' : 'unavailable',
        normalized: normalizedFromApi,
        message: available ? 'Great! This username is available.' : 'This username is already taken.',
      });
      return { available, normalized: normalizedFromApi };
    } catch (checkError) {
      if (requestId !== usernameCheckRequestRef.current) {
        return { stale: true };
      }

      const isValidationError = checkError?.reason === 'validation-error';
      setUsernameAvailability({
        state: isValidationError ? 'invalid' : 'unavailable',
        normalized: normalizedUsername,
        message: isValidationError
          ? 'Username must be 3-40 chars using lowercase letters, numbers, or underscores'
          : 'Unable to check availability right now.',
      });
      return { available: false, normalized: normalizedUsername };
    }
  };

  const onUsernameChange = (value) => {
    setUsername(value);
    setFieldError('');

    if (usernameDebounceRef.current) {
      clearTimeout(usernameDebounceRef.current);
      usernameDebounceRef.current = null;
    }

    const normalized = normalizeUsername(value);
    if (!normalized) {
      usernameCheckRequestRef.current += 1;
      setUsernameAvailability({ state: 'idle', normalized: '', message: '' });
      return;
    }

    if (!USERNAME_REGEX.test(normalized)) {
      usernameCheckRequestRef.current += 1;
      setUsernameAvailability({
        state: 'invalid',
        normalized,
        message: 'Username must be 3-40 chars using lowercase letters, numbers, or underscores',
      });
      return;
    }

    setUsernameAvailability({ state: 'checking', normalized, message: 'Checking availability...' });
    usernameDebounceRef.current = setTimeout(() => {
      runUsernameAvailabilityCheck(normalized);
    }, USERNAME_CHECK_DEBOUNCE_MS);
  };

  const ensureUsernameAvailable = async () => {
    const normalized = normalizeUsername(username);
    if (!USERNAME_REGEX.test(normalized)) {
      setUsernameAvailability({
        state: 'invalid',
        normalized,
        message: 'Username must be 3-40 chars using lowercase letters, numbers, or underscores',
      });
      return { available: false, normalized };
    }

    if (usernameAvailability.state === 'available' && usernameAvailability.normalized === normalized) {
      return { available: true, normalized };
    }

    return runUsernameAvailabilityCheck(normalized);
  };

  const requestEmailCode = async () => {
    const normalizedEmail = normalizeEmail(email);
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setFieldError('Enter a valid email address');
      return false;
    }

    setLoadingAction(true);
    setFieldError('');
    clearError();
    try {
      const response = await requestRegisterEmailCode({ email: normalizedEmail });
      setEmail(normalizedEmail);
      setOtpCode('');
      setEmailVerificationToken('');

      const resend = Number(response?.resend_after_seconds || DEFAULT_RESEND_SECONDS);
      const expires = Number(response?.expires_in_seconds || DEFAULT_EXPIRY_SECONDS);
      setResendSeconds(Number.isFinite(resend) ? Math.max(0, Math.round(resend)) : DEFAULT_RESEND_SECONDS);
      setCodeExpiresSeconds(Number.isFinite(expires) ? Math.max(0, Math.round(expires)) : DEFAULT_EXPIRY_SECONDS);

      if (__DEV__ && response?.dev_otp) {
        Alert.alert('Dev OTP', `Use code: ${response.dev_otp}`);
      }

      setStep(3);
      return true;
    } catch (requestError) {
      setFieldError(requestError?.message || 'Unable to send verification code');
      return false;
    } finally {
      setLoadingAction(false);
    }
  };

  const onVerifyEmailCode = async () => {
    const normalizedOtp = `${otpCode || ''}`.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH);
    if (normalizedOtp.length !== OTP_LENGTH) {
      setFieldError('Enter the 6-digit code');
      return;
    }

    setLoadingAction(true);
    setFieldError('');
    clearError();
    try {
      const response = await verifyRegisterEmailCode({ email: normalizeEmail(email), otp: normalizedOtp });
      const token = `${response?.email_verification_token || ''}`.trim();
      if (!token) {
        throw new Error('Email verification failed. Please try again.');
      }
      setEmailVerificationToken(token);
      setStep(4);
    } catch (verifyError) {
      setFieldError(verifyError?.message || 'Invalid or expired code');
    } finally {
      setLoadingAction(false);
    }
  };

  const submitRegistration = async ({ skipProfile = false }) => {
    if (!emailVerificationToken) {
      setFieldError('Please verify your email before continuing');
      setStep(3);
      return;
    }

    setFieldError('');
    clearError();

    try {
      await register({
        username: normalizeUsername(username),
        email: normalizeEmail(email),
        password,
        emailVerificationToken,
        fullName: skipProfile ? '' : `${displayName || ''}`.trim(),
        emoji: skipProfile ? '' : `${selectedEmoji || ''}`.trim(),
        bio: skipProfile ? '' : `${bio || ''}`.trim(),
      });
    } catch (registerError) {
      Alert.alert('Registration failed', registerError?.message || 'Unable to register account');
    }
  };

  const onContinue = async () => {
    if (loadingAction || isRegisterBusy) {
      return;
    }

    setFieldError('');
    clearError();

    if (step === 1) {
      const availabilityResult = await ensureUsernameAvailable();
      if (!availabilityResult?.available) {
        setFieldError('Choose an available username to continue');
        return;
      }
      setUsername(availabilityResult.normalized);
      setStep(2);
      return;
    }

    if (step === 2) {
      await requestEmailCode();
      return;
    }

    if (step === 3) {
      await onVerifyEmailCode();
      return;
    }

    if (step === 4) {
      const passwordError = validatePassword(password);
      if (passwordError) {
        setFieldError(passwordError);
        return;
      }
      if (password !== confirmPassword) {
        setFieldError('Passwords must match exactly');
        return;
      }
      setStep(5);
      return;
    }

    await submitRegistration({ skipProfile: false });
  };

  const onBack = () => {
    if (loadingAction || isRegisterBusy) {
      return;
    }

    if (step === 1) {
      navigation.navigate(AUTH_ROUTES.LOGIN);
      return;
    }

    setFieldError('');
    setStep((current) => Math.max(1, current - 1));
  };

  const passwordChecks = {
    length: password.length >= 8,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    special: SPECIAL_CHAR_REGEX.test(password),
  };
  const passwordStrength = Object.values(passwordChecks).filter(Boolean).length;

  const passwordStrengthLabel =
    passwordStrength >= 5
      ? 'Strong'
      : passwordStrength >= 4
      ? 'Good'
      : passwordStrength >= 3
      ? 'Fair'
      : 'Weak';

  const stepOneButtonDisabled =
    loadingAction || isRegisterBusy || usernameAvailability.state !== 'available' || usernameAvailability.state === 'checking';

  const otpBoxes = Array.from({ length: OTP_LENGTH }, (_, index) => otpCode[index] || '');

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.keyboardContainer} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable style={styles.backButton} onPress={onBack} disabled={loadingAction || isRegisterBusy} hitSlop={10}>
            <RIcon
              name="nav-back"
              size={18}
              color={colors?.textPrimary || colors?.textHigh || '#F2F5FA'}
            />
          </Pressable>

          <View style={styles.stepTrackRow}>
            {Array.from({ length: TOTAL_STEPS }, (_, index) => {
              const node = index + 1;
              const completed = step > node;
              const active = step === node;
              return (
                <View key={`register-step-${node}`} style={styles.stepNodeWrap}>
                  <View style={[styles.stepNode, completed && styles.stepNodeCompleted, active && styles.stepNodeActive]}>
                    <Text style={[styles.stepNodeText, (completed || active) && styles.stepNodeTextActive]}>{completed ? '✓' : node}</Text>
                  </View>
                  {node < TOTAL_STEPS ? <View style={styles.stepConnector} /> : null}
                </View>
              );
            })}
          </View>

          <AuthBrandHeader compact />

          {step === 1 ? (
            <>
              <Text style={styles.title}>Choose a username</Text>
              <Text style={styles.subtitle}>This will be your unique identity on VoiceDrop.</Text>

              <Text style={styles.fieldLabel}>Username</Text>
              <View style={styles.inputShell}>
                <Text style={styles.inputPrefix}>@</Text>
                <TextInput
                  style={styles.input}
                  placeholder="alexvoice"
                  placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={username}
                  onChangeText={onUsernameChange}
                  editable={!loadingAction && !isRegisterBusy}
                />
                <View style={styles.inputStatusWrap}>
                  {usernameAvailability.state === 'available' ? <Text style={styles.statusSuccess}>✓</Text> : null}
                  {usernameAvailability.state === 'unavailable' || usernameAvailability.state === 'invalid' ? (
                    <Text style={styles.statusError}>✕</Text>
                  ) : null}
                  {usernameAvailability.state === 'checking' ? <Text style={styles.statusNeutral}>…</Text> : null}
                </View>
              </View>

              {!!usernameAvailability.message && !fieldError ? (
                <Text style={[styles.inlineStatus, usernameAvailability.state === 'available' ? styles.inlineSuccess : styles.inlineNeutral]}>
                  {usernameAvailability.message}
                </Text>
              ) : null}

              <View style={styles.tipCard}>
                <Text style={styles.tipCardTitle}>Username tips</Text>
                {USERNAME_TIPS.map((tip) => (
                  <Text key={tip} style={styles.tipCardLine}>- {tip}</Text>
                ))}
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text style={styles.title}>What&apos;s your email?</Text>
              <Text style={styles.subtitle}>We&apos;ll use this to secure your account and keep you updated.</Text>

              <Text style={styles.fieldLabel}>Email address</Text>
              <View style={styles.inputShell}>
                <TextInput
                  style={styles.input}
                  placeholder="you@example.com"
                  placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    setFieldError('');
                  }}
                  editable={!loadingAction && !isRegisterBusy}
                />
              </View>

              <View style={styles.tipCard}>
                <Text style={styles.tipCardTitle}>Your email is safe with us</Text>
                <Text style={styles.tipCardLine}>We&apos;ll never share your email with anyone.</Text>
                <Text style={styles.tipCardLine}>You can change this later in settings.</Text>
              </View>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Text style={styles.title}>Verify your email</Text>
              <Text style={styles.subtitle}>
                We sent a 6-digit code to {email}. Enter it below to continue.
              </Text>

              <Text style={styles.fieldLabel}>Enter 6-digit code</Text>
              <Pressable style={styles.otpPressWrap} onPress={() => otpInputRef.current?.focus()}>
                <View style={styles.otpRow}>
                  {otpBoxes.map((value, index) => {
                    const activeBox = index === otpCode.length && otpCode.length < OTP_LENGTH;
                    return (
                      <View key={`otp-box-${index}`} style={[styles.otpCell, activeBox && styles.otpCellActive]}>
                        <Text style={styles.otpCellText}>{value || '-'}</Text>
                      </View>
                    );
                  })}
                </View>
              </Pressable>
              <TextInput
                ref={otpInputRef}
                style={styles.hiddenOtpInput}
                value={otpCode}
                onChangeText={(value) => {
                  const normalized = `${value || ''}`.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH);
                  setOtpCode(normalized);
                  setFieldError('');
                }}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="sms-otp"
                maxLength={OTP_LENGTH}
              />

              <Text style={styles.timerText}>Code expires in {formatSeconds(codeExpiresSeconds)}</Text>

              <View style={styles.tipCard}>
                <Text style={styles.tipCardTitle}>Didn&apos;t receive the code?</Text>
                <Text style={styles.tipCardLine}>Check your spam folder or resend the code.</Text>
                <Pressable onPress={requestEmailCode} disabled={loadingAction || resendSeconds > 0}>
                  <Text style={styles.resendText}>
                    {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : 'Resend code'}
                  </Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {step === 4 ? (
            <>
              <Text style={styles.title}>Create a password</Text>
              <Text style={styles.subtitle}>Make sure your password is strong to keep your account safe.</Text>

              <Text style={styles.fieldLabel}>Password</Text>
              <View style={styles.inputShell}>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your password"
                  placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    setFieldError('');
                  }}
                />
                <Pressable onPress={() => setShowPassword((state) => !state)} style={styles.toggleButton}>
                  <Text style={styles.toggleText}>{showPassword ? 'Hide' : 'Show'}</Text>
                </Pressable>
              </View>

              <Text style={styles.passwordStrengthText}>Password strength: {password ? passwordStrengthLabel : 'Not set'}</Text>
              <View style={styles.strengthRow}>
                {Array.from({ length: 5 }, (_, index) => {
                  const active = passwordStrength > index;
                  return <View key={`strength-${index}`} style={[styles.strengthBar, active && styles.strengthBarActive]} />;
                })}
              </View>

              <Text style={[styles.fieldLabel, styles.confirmLabel]}>Confirm password</Text>
              <View style={styles.inputShell}>
                <TextInput
                  style={styles.input}
                  placeholder="Confirm your password"
                  placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
                  secureTextEntry={!showConfirmPassword}
                  value={confirmPassword}
                  onChangeText={(value) => {
                    setConfirmPassword(value);
                    setFieldError('');
                  }}
                />
                <Pressable onPress={() => setShowConfirmPassword((state) => !state)} style={styles.toggleButton}>
                  <Text style={styles.toggleText}>{showConfirmPassword ? 'Hide' : 'Show'}</Text>
                </Pressable>
              </View>

              <View style={styles.tipCard}>
                <Text style={styles.tipCardTitle}>Password must contain:</Text>
                <Text style={styles.tipCardLine}>- At least 8 characters</Text>
                <Text style={styles.tipCardLine}>- One uppercase letter</Text>
                <Text style={styles.tipCardLine}>- One number</Text>
                <Text style={styles.tipCardLine}>- One special character</Text>
              </View>
            </>
          ) : null}

          {step === 5 ? (
            <>
              <Text style={styles.title}>Complete your profile</Text>
              <Text style={styles.subtitle}>Add a few details to personalize your experience on VoiceDrop.</Text>
              <Text style={styles.optionalText}>All fields are optional</Text>

              <Text style={styles.fieldLabel}>Display name (optional)</Text>
              <View style={styles.inputShell}>
                <TextInput
                  style={styles.input}
                  placeholder="How should we call you?"
                  placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
                  value={displayName}
                  onChangeText={(value) => setDisplayName(value)}
                  maxLength={DISPLAY_NAME_MAX}
                />
                <Text style={styles.counterText}>{displayName.length}/{DISPLAY_NAME_MAX}</Text>
              </View>

              <Text style={[styles.fieldLabel, styles.emojiLabel]}>Choose an emoji (optional)</Text>
              <View style={styles.emojiRow}>
                {EMOJI_CHOICES.map((emoji) => (
                  <Pressable
                    key={emoji}
                    style={[styles.emojiButton, selectedEmoji === emoji && styles.emojiButtonActive]}
                    onPress={() => setSelectedEmoji(emoji)}
                  >
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.fieldLabel, styles.bioLabel]}>Bio (optional)</Text>
              <View style={styles.bioShell}>
                <TextInput
                  style={styles.bioInput}
                  placeholder="Tell others about yourself..."
                  placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
                  multiline
                  maxLength={BIO_MAX}
                  value={bio}
                  onChangeText={setBio}
                  textAlignVertical="top"
                />
                <Text style={styles.bioCounterText}>{bio.length}/{BIO_MAX}</Text>
              </View>
            </>
          ) : null}

          {fieldError ? <Text style={styles.errorText}>{fieldError}</Text> : null}
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.bottomSpacer} />

          <Pressable
            style={[
              styles.primaryButton,
              (step === 1 && stepOneButtonDisabled) || loadingAction || isRegisterBusy ? styles.disabledButton : null,
            ]}
            onPress={onContinue}
            disabled={(step === 1 && stepOneButtonDisabled) || loadingAction || isRegisterBusy}
          >
            <Text style={styles.primaryButtonText}>
              {loadingAction || isRegisterBusy
                ? 'Please wait...'
                : step === 3
                ? 'Verify & Continue'
                : step === 5
                ? 'Finish'
                : 'Continue'}
            </Text>
          </Pressable>

          {step === 5 ? (
            <Pressable style={styles.secondaryLinkButton} onPress={() => submitRegistration({ skipProfile: true })} disabled={loadingAction || isRegisterBusy}>
              <Text style={styles.secondaryLinkText}>Skip for now</Text>
            </Pressable>
          ) : null}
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
      flexGrow: 1,
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 24,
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
      marginBottom: 18,
    },
    stepTrackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 24,
      paddingRight: 8,
    },
    stepNodeWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    stepNode: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: colors.bgInput || '#0F1526',
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepNodeCompleted: {
      borderColor: colors.primary || '#4DA6FF',
      backgroundColor: colors.primary || '#4DA6FF',
    },
    stepNodeActive: {
      borderColor: colors.primary || '#4DA6FF',
      backgroundColor: colors.primaryFade || 'rgba(122,74,242,0.26)',
    },
    stepNodeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textLow || '#8A93A8',
    },
    stepNodeTextActive: {
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    stepConnector: {
      flex: 1,
      height: 1,
      marginHorizontal: 6,
      backgroundColor: colors.divider || 'rgba(90,48,173,0.18)',
    },
    heroImageShell: {
      alignSelf: 'center',
      width: 176,
      height: 176,
      borderRadius: 88,
      borderWidth: 1,
      borderColor: colors.borderStrong || colors.strokeHigh || 'rgba(162,124,255,0.36)',
      overflow: 'hidden',
      backgroundColor: colors.bgElevated || 'rgba(9,14,37,0.95)',
      marginBottom: 20,
    },
    heroImage: {
      width: '100%',
      height: '100%',
    },
    title: {
      fontSize: 42,
      lineHeight: 44,
      fontWeight: '700',
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      marginBottom: 8,
    },
    subtitle: {
      fontSize: 18,
      lineHeight: 24,
      color: colors.textSecondary || colors.textMedium || '#C6CDDD',
      marginBottom: 16,
    },
    optionalText: {
      fontSize: 14,
      color: colors.primary || '#4DA6FF',
      marginBottom: 12,
      fontStyle: 'italic',
    },
    fieldLabel: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      marginBottom: 8,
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
    inputPrefix: {
      color: colors.primary || '#4DA6FF',
      fontSize: 20,
      fontWeight: '700',
      marginRight: 8,
    },
    input: {
      flex: 1,
      paddingVertical: 14,
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      fontSize: 17,
    },
    inputStatusWrap: {
      width: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statusSuccess: {
      color: colors.success || '#4DA6FF',
      fontSize: 16,
      fontWeight: '700',
    },
    statusError: {
      color: colors.error || '#FF4D5E',
      fontSize: 16,
      fontWeight: '700',
    },
    statusNeutral: {
      color: colors.textLow || '#8A93A8',
      fontSize: 16,
      fontWeight: '700',
    },
    inlineStatus: {
      marginTop: -2,
      marginBottom: 10,
      fontSize: 14,
    },
    inlineSuccess: {
      color: colors.success || '#4DA6FF',
    },
    inlineNeutral: {
      color: colors.textLow || '#8A93A8',
    },
    tipCard: {
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      borderRadius: 12,
      backgroundColor: colors.bgElevated || 'rgba(9,14,37,0.95)',
      paddingVertical: 12,
      paddingHorizontal: 14,
      marginTop: 6,
    },
    tipCardTitle: {
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      fontSize: 15,
      fontWeight: '600',
      marginBottom: 4,
    },
    tipCardLine: {
      color: colors.textLow || '#8A93A8',
      fontSize: 13,
      lineHeight: 20,
    },
    otpPressWrap: {
      marginBottom: 8,
    },
    otpRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    otpCell: {
      width: 48,
      height: 58,
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.bgInput || '#0F1526',
    },
    otpCellActive: {
      borderColor: colors.primary || '#4DA6FF',
    },
    otpCellText: {
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      fontSize: 22,
      fontWeight: '600',
    },
    hiddenOtpInput: {
      position: 'absolute',
      width: 1,
      height: 1,
      opacity: 0,
    },
    timerText: {
      color: colors.textLow || '#8A93A8',
      fontSize: 14,
      marginBottom: 12,
      textAlign: 'center',
    },
    resendText: {
      color: colors.primary || '#4DA6FF',
      fontSize: 14,
      fontWeight: '600',
      marginTop: 8,
    },
    toggleButton: {
      paddingVertical: 8,
      paddingHorizontal: 2,
    },
    toggleText: {
      color: colors.textLow || '#8A93A8',
      fontSize: 13,
      fontWeight: '600',
    },
    passwordStrengthText: {
      color: colors.textSecondary || colors.textMedium || '#C6CDDD',
      fontSize: 13,
      marginBottom: 8,
    },
    strengthRow: {
      flexDirection: 'row',
      marginBottom: 14,
    },
    strengthBar: {
      flex: 1,
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      marginRight: 4,
    },
    strengthBarActive: {
      backgroundColor: colors.primary || '#4DA6FF',
    },
    confirmLabel: {
      marginTop: 2,
    },
    counterText: {
      color: colors.textLow || '#8A93A8',
      fontSize: 12,
      marginLeft: 8,
    },
    emojiLabel: {
      marginTop: 6,
    },
    emojiRow: {
      flexDirection: 'row',
      marginBottom: 12,
    },
    emojiButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      marginRight: 10,
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      backgroundColor: colors.bgElevated || 'rgba(9,14,37,0.95)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    emojiButtonActive: {
      borderColor: colors.primary || '#4DA6FF',
      backgroundColor: colors.primaryFade || 'rgba(122,74,242,0.26)',
    },
    emojiText: {
      fontSize: 22,
    },
    bioLabel: {
      marginTop: 2,
    },
    bioShell: {
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      borderRadius: 12,
      backgroundColor: colors.bgInput || '#0F1526',
      paddingHorizontal: 12,
      paddingTop: 10,
      paddingBottom: 8,
    },
    bioInput: {
      minHeight: 92,
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
      fontSize: 16,
    },
    bioCounterText: {
      alignSelf: 'flex-end',
      color: colors.textLow || '#8A93A8',
      fontSize: 12,
      marginTop: 2,
    },
    errorText: {
      marginTop: 12,
      marginBottom: 4,
      color: colors.error || '#FF4D5E',
      fontSize: 14,
    },
    bottomSpacer: {
      flex: 1,
      minHeight: 16,
    },
    primaryButton: {
      backgroundColor: colors.buttonPrimaryBg || colors.primary || '#4DA6FF',
      borderRadius: 12,
      paddingVertical: 15,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
    },
    disabledButton: {
      opacity: 0.72,
    },
    primaryButtonText: {
      color: colors.buttonPrimaryText || colors.textInverse || '#0A0E1A',
      fontSize: 20,
      fontWeight: '600',
    },
    secondaryLinkButton: {
      alignItems: 'center',
      marginTop: 14,
    },
    secondaryLinkText: {
      color: colors.primary || '#4DA6FF',
      fontSize: 16,
      fontWeight: '600',
    },
  });

export default RegisterScreen;
