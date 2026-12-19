import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AUTH_ROUTES } from '../../navigation/routes';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../customStyles/main';
import { AuthBrandHeader } from './components/AuthBrandHeader';
import { RText as Text } from '../../RivalarcUI/components/RText';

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
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include a special character';
  }
  return '';
};

const SetNewPasswordScreen = ({ route, navigation }) => {
  const resetToken = `${route?.params?.resetToken || ''}`.trim();
  const completeForgotPassword = useAuthStore((state) => state.completeForgotPassword);
  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    if (!resetToken) {
      setFieldError('Your reset session expired. Please request a new code.');
      return;
    }

    const passwordError = validatePassword(newPassword);
    if (passwordError) {
      setFieldError(passwordError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setFieldError('Passwords must match exactly');
      return;
    }

    setFieldError('');
    setLoading(true);
    try {
      await completeForgotPassword({
        resetToken,
        newPassword,
      });
      Alert.alert('Password Updated', 'Your password has been updated successfully.', [
        {
          text: 'Go to Login',
          onPress: () => {
            navigation.reset({
              index: 0,
              routes: [{ name: AUTH_ROUTES.LOGIN }],
            });
          },
        },
      ]);
    } catch (error) {
      Alert.alert('Create New Password', error?.message || 'Unable to update password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <AuthBrandHeader
        compact
        title="Create New Password"
        subtitle="Enter and confirm your new password."
      />

      <View style={styles.passwordRow}>
        <TextInput
          style={styles.passwordInput}
          placeholder="New Password"
          placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
          secureTextEntry={!showNewPassword}
          value={newPassword}
          onChangeText={setNewPassword}
          editable={!loading}
        />
        <Pressable style={styles.showButton} onPress={() => setShowNewPassword((value) => !value)}>
          <Text style={styles.showButtonText}>{showNewPassword ? 'Hide' : 'Show'}</Text>
        </Pressable>
      </View>

      <View style={styles.passwordRow}>
        <TextInput
          style={styles.passwordInput}
          placeholder="Confirm Password"
          placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
          secureTextEntry={!showConfirmPassword}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          editable={!loading}
        />
        <Pressable style={styles.showButton} onPress={() => setShowConfirmPassword((value) => !value)}>
          <Text style={styles.showButtonText}>{showConfirmPassword ? 'Hide' : 'Show'}</Text>
        </Pressable>
      </View>

      <Pressable style={styles.primaryButton} onPress={onSubmit} disabled={loading}>
        <Text style={styles.primaryButtonText}>{loading ? 'Please wait...' : 'Update Password'}</Text>
      </Pressable>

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
    passwordRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.borderMedium || colors.strokeMed || 'rgba(130,93,220,0.28)',
      borderRadius: 10,
      backgroundColor: colors.bgInput || '#0F1526',
      overflow: 'hidden',
    },
    passwordInput: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 14,
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    showButton: {
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    showButtonText: {
      color: colors.textLow || '#8A93A8',
      fontWeight: '600',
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
    errorText: {
      color: colors.error || '#FF4D5E',
    },
  });

export default SetNewPasswordScreen;
