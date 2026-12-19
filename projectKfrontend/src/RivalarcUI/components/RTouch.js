import React from "react";
import { TouchableOpacity } from "react-native";
import { resolveRTouchStyle } from "./rTouchStyle";

export { resolveRTouchStyle } from "./rTouchStyle";

export const RTouch = ({
  children,
  onPress,
  onLongPress,
  onPressIn,
  onPressOut,
  style,
  flex1,
  flex,
  fullWidth,
  opacity,
  w,
  width,
  h,
  height,
  minW,
  minWidth,
  maxW,
  maxWidth,
  minH,
  minHeight,
  maxH,
  maxHeight,
  position,
  top,
  right,
  bottom,
  left,
  zIndex,
  overflow,
  active = true,
  disabled = false,
  hitSlop,
  enableSpring: _enableSpring = false,
  springScale: _springScale = 0.75,
  springConfig: _springConfig,
  ...rest
}) => {
  const handlePressIn = (event) => {
    onPressIn?.(event);
  };

  const handlePressOut = (event) => {
    onPressOut?.(event);
  };

  const touchableStyle = resolveRTouchStyle({
    flex1,
    flex,
    fullWidth,
    opacity,
    w,
    width,
    h,
    height,
    minW,
    minWidth,
    maxW,
    maxWidth,
    minH,
    minHeight,
    maxH,
    maxHeight,
    position,
    top,
    right,
    bottom,
    left,
    zIndex,
    overflow,
  });

  const touchContent = (
    <TouchableOpacity
      activeOpacity={1}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[touchableStyle, style]}
      disabled={disabled}
      hitSlop={hitSlop}
      {...rest}
    >
      {children}
    </TouchableOpacity>
  );

  return touchContent;
};
