import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../customStyles/main';
import { AuthBrandHeader } from './components/AuthBrandHeader';
import { RText as Text } from '../../RivalarcUI/components/RText';

const EMOJI_CHOICES = ['🎙️', '🎧', '🔥', '✨', '🚀', '😎', '🦊', '🐺'];

const CompleteSetupScreen = () => {
  const session = useAuthStore((state) => state.session);
  const status = useAuthStore((state) => state.status);
  const completeSetup = useAuthStore((state) => state.completeSetup);
  const error = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);

  const [step, setStep] = useState(1);
  const [emoji, setEmoji] = useState(`${session?.emoji || '🎙️'}`);
  const [fullName, setFullName] = useState(`${session?.full_name || ''}`);
  const [fieldError, setFieldError] = useState('');

  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isBusy = status === 'bootstrapping';
  const totalSteps = 2;
  const progressPercent = step / totalSteps;

  const onContinue = () => {
    setFieldError('');
    if (step === 1) {
      if (!`${emoji || ''}`.trim()) {
        setFieldError('Choose an emoji avatar to continue');
        return;
      }
      setStep(2);
      return;
    }

    clearError();
    completeSetup({
      emoji: `${emoji || ''}`.trim(),
      fullName: `${fullName || ''}`.trim(),
    }).catch((setupError) => {
      Alert.alert('Setup', setupError?.message || 'Unable to finish account setup');
    });
  };

  return (
    <View style={styles.container}>
      <AuthBrandHeader
        compact
        title="Finish Account Setup"
        subtitle={`Step ${step} of ${totalSteps}`}
      />

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.round(progressPercent * 100)}%` }]} />
      </View>

      {step === 1 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pick your emoji avatar</Text>
          <View style={styles.emojiGrid}>
            {EMOJI_CHOICES.map((choice) => {
              const active = choice === emoji;
              return (
                <Pressable
                  key={choice}
                  style={[styles.emojiButton, active ? styles.emojiButtonActive : null]}
                  onPress={() => setEmoji(choice)}
                >
                  <Text style={styles.emojiText}>{choice}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Add full name (optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Full Name"
            placeholderTextColor={colors?.textDim || colors?.textMuted || '#8A93A8'}
            value={fullName}
            onChangeText={setFullName}
            maxLength={120}
          />
          <Text style={styles.hint}>
            If left empty, your display name stays as @{session?.username || 'username'}.
          </Text>
        </View>
      )}

      {!!fieldError && <Text style={styles.errorText}>{fieldError}</Text>}
      {!!error && <Text style={styles.errorText}>{error}</Text>}

      <Pressable style={styles.primaryButton} onPress={onContinue} disabled={isBusy}>
        <Text style={styles.primaryButtonText}>
          {isBusy ? 'Saving...' : step === totalSteps ? 'Complete Setup' : 'Continue'}
        </Text>
      </Pressable>

      {step > 1 ? (
        <Pressable style={styles.linkButton} onPress={() => setStep(1)} disabled={isBusy}>
          <Text style={styles.linkButtonText}>Back</Text>
        </Pressable>
      ) : null}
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
      fontSize: 14,
      color: colors.textSecondary || colors.textMedium || '#C6CDDD',
    },
    progressTrack: {
      marginTop: 14,
      height: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceInteractive || 'rgba(255,255,255,0.1)',
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      backgroundColor: colors.buttonPrimaryBg || colors.primary || '#4DA6FF',
    },
    section: {
      marginTop: 26,
    },
    sectionTitle: {
      marginBottom: 12,
      fontSize: 16,
      fontWeight: '600',
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    emojiGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    emojiButton: {
      width: 54,
      height: 54,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.borderMedium || 'rgba(130,93,220,0.28)',
      backgroundColor: colors.bgInput || '#0F1526',
    },
    emojiButtonActive: {
      borderColor: colors.primary || '#4DA6FF',
      backgroundColor: colors.surfaceElevated || '#131A2E',
    },
    emojiText: {
      fontSize: 28,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.borderMedium || 'rgba(130,93,220,0.28)',
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
      backgroundColor: colors.bgInput || '#0F1526',
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    hint: {
      marginTop: 10,
      color: colors.textLow || '#8A93A8',
      fontSize: 13,
    },
    errorText: {
      marginTop: 12,
      color: colors.error || '#FF4D5E',
    },
    primaryButton: {
      marginTop: 22,
      backgroundColor: colors.buttonPrimaryBg || colors.primary || '#4DA6FF',
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: 'center',
    },
    primaryButtonText: {
      color: colors.buttonPrimaryText || colors.textInverse || '#0A0E1A',
      fontWeight: '600',
    },
    linkButton: {
      marginTop: 12,
      alignItems: 'center',
    },
    linkButtonText: {
      color: colors.textLow || '#8A93A8',
      fontWeight: '600',
    },
  });

export default CompleteSetupScreen;
