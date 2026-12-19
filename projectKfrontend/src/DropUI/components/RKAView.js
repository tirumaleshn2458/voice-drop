// components/core/RKeyboardView.js
import React from "react";
import { KeyboardAvoidingView, Platform } from "react-native";

export const RKeyboardView = ({
  children,
  style,
  backgroundColor = "backgroundDark",
  iosOffset = 0,
  androidOffset = 0,
  behavior,
  ...rest
}) => {
  return (
    <KeyboardAvoidingView
      style={[
        {
          flex: 1,
          backgroundColor: 'transparent'          
        },
        style,
      ]}
      behavior={
        behavior ??
        (Platform.OS === "ios" ? "padding" : "padding")
      }
      keyboardVerticalOffset={
        Platform.OS === "ios" ? iosOffset : androidOffset
      }
      {...rest}
    >
      {children}
    </KeyboardAvoidingView>
  );
};
