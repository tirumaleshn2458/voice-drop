import React, { memo, useEffect, useMemo, useRef } from "react";
import { Animated } from "react-native";
import { RView } from "../components/RView";
import { useTheme } from "../features/utils/theme";

const DEFAULT_PULSE_DURATION_MS = 900;

const useSkeletonPulse = (enabled, duration) => {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!enabled) {
      opacity.setValue(1);
      return undefined;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.68,
          duration,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();

    return () => {
      animation.stop();
      opacity.setValue(1);
    };
  }, [duration, enabled, opacity]);

  return opacity;
};

const resolveSkeletonColor = (themeColors, colorOverride) => {
  if (colorOverride) {
    return colorOverride;
  }
  return themeColors?.bgContainer || "rgba(255,255,255,0.08)";
};

const SkeletonSurface = memo(
  ({
    width,
    height,
    radius = 8,
    style,
    color,
    animated = true,
    pulseDuration = DEFAULT_PULSE_DURATION_MS,
  }) => {
    const { themeColors } = useTheme();
    const skeletonColor = resolveSkeletonColor(themeColors, color);
    const opacity = useSkeletonPulse(animated, pulseDuration);

    const baseStyle = useMemo(
      () => ({
        width,
        height,
        borderRadius: radius,
        backgroundColor: skeletonColor,
      }),
      [width, height, radius, skeletonColor]
    );

    return <Animated.View style={[baseStyle, animated ? { opacity } : null, style]} />;
  }
);

export const SkeletonBlock = memo((props) => <SkeletonSurface {...props} />);

export const SkeletonCircle = memo(
  ({ size = 24, radius, ...rest }) => (
    <SkeletonSurface width={size} height={size} radius={radius ?? size / 2} {...rest} />
  )
);

export const SkeletonText = memo(
  ({ width = "100%", height = 12, radius = 6, style, ...rest }) => (
    <SkeletonSurface width={width} height={height} radius={radius} style={style} {...rest} />
  )
);

export const SkeletonRow = memo(
  ({ children, gap = "sm", style }) => (
    <RView row itemsCenter gap={gap} style={style}>
      {children}
    </RView>
  )
);
