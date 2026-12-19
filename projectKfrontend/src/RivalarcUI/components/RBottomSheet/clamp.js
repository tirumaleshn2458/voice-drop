// RivalarcUI/components/RBottomSheet/clamp.js
export const clamp = (v, min, max) => {
  "worklet";
  return Math.min(Math.max(v, min), max);
};
