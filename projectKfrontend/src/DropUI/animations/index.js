import React from "react";
import { StyleSheet } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

// Reusable animation primitives — 1:1 ports of the VoiceDrop v2 reference CSS
// keyframes (vd-ripple / vd-rec / vd-pulse / vd-settle / vd-pop). All run on the
// Reanimated UI (native) thread and animate transform/opacity/color only — never
// layout. Every looping animation is cancelled on unmount. Use these anywhere the
// app needs a live/active or celebratory moment so timing stays consistent.

const EASE_OUT = Easing.out(Easing.ease);
const EASE_IN_OUT = Easing.inOut(Easing.ease);

/**
 * vd-ripple: 0%{scale .4; opacity .8} -> 100%{scale 1.12; opacity 0}, ease-out, loop.
 */
export const useRipple = ({
  duration = 2600,
  delay = 0,
  minScale = 0.4,
  maxScale = 1.12,
  fromOpacity = 0.8,
} = {}) => {
  const p = useSharedValue(0);
  React.useEffect(() => {
    p.value = 0;
    p.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration, easing: EASE_OUT }), -1, false)
    );
    return () => cancelAnimation(p);
  }, [duration, delay, p]);

  return useAnimatedStyle(() => ({
    transform: [{ scale: minScale + (maxScale - minScale) * p.value }],
    opacity: fromOpacity * (1 - p.value),
  }));
};

/**
 * vd-rec: 0%{scaleY .2} -> 100%{scaleY 1}, ease-in-out, infinite alternate.
 */
export const useRecBar = ({ duration = 700, delay = 0, minScaleY = 0.2 } = {}) => {
  const p = useSharedValue(0);
  React.useEffect(() => {
    p.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration, easing: EASE_IN_OUT }), -1, true)
    );
    return () => cancelAnimation(p);
  }, [duration, delay, p]);

  return useAnimatedStyle(() => ({
    transform: [{ scaleY: minScaleY + (1 - minScaleY) * p.value }],
  }));
};

/**
 * vd-pulse: opacity 1 -> .3 -> 1, ~1.1s loop (recording dot, LIVE dot).
 */
export const usePulse = ({ duration = 1100, minOpacity = 0.3 } = {}) => {
  const p = useSharedValue(0);
  React.useEffect(() => {
    p.value = withRepeat(
      withTiming(1, { duration: duration / 2, easing: EASE_IN_OUT }),
      -1,
      true
    );
    return () => cancelAnimation(p);
  }, [duration, p]);

  return useAnimatedStyle(() => ({
    opacity: 1 - (1 - minOpacity) * p.value,
  }));
};

/**
 * vd-settle: hold coral for 55% of the duration, then transition border+fill to the
 * structural blue. Runs once (forwards). Pass resolved theme colors.
 */
export const useSettle = ({
  duration = 3000,
  holdRatio = 0.55,
  fromBorder,
  fromFill,
  toBorder,
  toFill,
} = {}) => {
  const p = useSharedValue(0);
  React.useEffect(() => {
    p.value = 0;
    p.value = withDelay(
      duration * holdRatio,
      withTiming(1, { duration: duration * (1 - holdRatio), easing: EASE_OUT })
    );
    return () => cancelAnimation(p);
  }, [duration, holdRatio, p]);

  return useAnimatedStyle(() => ({
    borderColor: interpolateColor(p.value, [0, 1], [fromBorder, toBorder]),
    backgroundColor: interpolateColor(p.value, [0, 1], [fromFill, toFill]),
  }));
};

/**
 * vd-pop: 0%{scale .3; opacity 0} -> 70%{scale 1.06; opacity 1} -> 100%{scale 1}.
 * Runs once on mount (entrance for sheets / check / avatar).
 */
export const usePop = ({ duration = 380, delay = 0 } = {}) => {
  const scale = useSharedValue(0.3);
  const opacity = useSharedValue(0);
  React.useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: duration * 0.7, easing: EASE_OUT }));
    scale.value = withDelay(
      delay,
      withSequence(
        withTiming(1.06, { duration: duration * 0.7, easing: EASE_OUT }),
        withTiming(1, { duration: duration * 0.3, easing: EASE_OUT })
      )
    );
    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
    };
  }, [duration, delay, scale, opacity]);

  return useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));
};

/**
 * Concentric expanding ring (density circles, mic FAB, live drop, post-drop).
 * Absolutely fills its parent; give the parent a size + position.
 */
export const Ring = ({
  color,
  borderWidth = 1,
  duration: _duration = 2600,
  delay: _delay = 0,
  minScale: _minScale = 0.4,
  maxScale: _maxScale = 1.12,
  fromOpacity: _fromOpacity = 0.8,
  inset = 0,
  style,
}) => {
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          top: inset,
          left: inset,
          right: inset,
          bottom: inset,
          borderWidth,
          borderColor: color,
        },
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  ring: {
    position: "absolute",
    borderRadius: 9999,
  },
});

// Deterministic static bar heights — generated ONCE and memoized by callers so only
// transform/opacity animates per frame (never the height array itself).
export const makeBars = (count, { min = 8, max = 30, seed = 1 } = {}) => {
  const bars = [];
  let s = seed * 9301 + 49297;
  for (let i = 0; i < count; i += 1) {
    s = (s * 9301 + 49297) % 233280;
    const r = s / 233280;
    bars.push(Math.round(min + r * (max - min)));
  }
  return bars;
};

export { Animated };
