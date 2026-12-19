// RivalarcUI/components/RBottomSheet/springPresets.js
export const SPRING_PRESETS = {
  smooth: {
    damping: 26,
    stiffness: 280,
    mass: 0.95,
    overshootClamping: false,
    restDisplacementThreshold: 0.5,
    restSpeedThreshold: 0.5,
  },
  snappy: {
    damping: 24,
    stiffness: 380,
    mass: 0.9,
    overshootClamping: false,
    restDisplacementThreshold: 0.5,
    restSpeedThreshold: 0.5,
  },
  soft: {
    damping: 30,
    stiffness: 220,
    mass: 1.05,
    overshootClamping: false,
    restDisplacementThreshold: 0.5,
    restSpeedThreshold: 0.5,
  },
};

export const getSpringConfig = (preset) =>
  SPRING_PRESETS[preset] || SPRING_PRESETS.smooth;
