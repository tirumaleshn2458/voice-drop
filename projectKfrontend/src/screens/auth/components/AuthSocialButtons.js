import React, { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { SocialProviderIcon } from '../../../RivalarcUI/components/SocialProviderIcon';
import { RView } from '../../../RivalarcUI/components/RView';
import { RText as Text } from '../../../RivalarcUI/components/RText';

const ProviderButton = ({ provider, label, onPress, disabled }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={`Continue with ${label}`}
    accessibilityState={{ disabled: Boolean(disabled) }}
    style={({ pressed }) => [
      styles.button,
      pressed && !disabled ? styles.buttonPressed : null,
      disabled ? styles.buttonDisabled : null,
    ]}
  >
    <RView style={styles.icon}>
      <SocialProviderIcon provider={provider} size={22} />
    </RView>
    <Text style={styles.label}>{label}</Text>
  </Pressable>
);

const AuthSocialButtonsBase = ({ onGoogle, onApple, disabled = false }) => (
  <RView row gap="md">
    <RView flex1>
      <ProviderButton
        provider="google"
        label="Google"
        onPress={onGoogle}
        disabled={disabled}
      />
    </RView>
    <RView flex1>
      <ProviderButton
        provider="apple"
        label="Apple"
        onPress={onApple}
        disabled={disabled}
      />
    </RView>
  </RView>
);

export const AuthSocialButtons = memo(AuthSocialButtonsBase);
AuthSocialButtons.displayName = 'AuthSocialButtons';

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 0,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  icon: {
    marginRight: 9,
  },
  label: {
    color: '#0B0B0A',
    fontSize: 15,
    fontWeight: '600',
  },
});
