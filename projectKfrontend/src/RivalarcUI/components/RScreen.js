import React from 'react';
import { Platform, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RView } from './RView';

export const RScreen = ({
  children,
  safe = true,
  scroll = false,
  keyboardAvoid = false,
  iosOffset = 80,
  androidOffset = 0,
  style,
  ...rest
}) => {
  const insets = useSafeAreaInsets();

  const content = (
    <RView
      scroll={scroll}
      mt={safe ? insets.top : undefined}
      style={style}
      {...rest}
    >
      {children}
    </RView>
  );

  if (!keyboardAvoid) {
    return content;
  }

  return (
    <KeyboardAvoidingView
      style={{
        flex: 1,
      }}
      behavior={Platform.OS === 'ios' ? undefined : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : androidOffset}
    >
      {content}
    </KeyboardAvoidingView>
  );
};
