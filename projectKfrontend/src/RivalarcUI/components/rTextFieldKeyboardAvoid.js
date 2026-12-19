const DEFAULT_DURATION_MS = 180;

export const normalizeKeyboardDurationMs = (duration, fallback = DEFAULT_DURATION_MS) => {
  const parsed = Number(duration);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  // iOS may emit seconds while Android usually emits milliseconds.
  if (parsed > 0 && parsed < 10) {
    return Math.round(parsed * 1000);
  }

  return Math.round(parsed);
};

export const computeKeyboardAvoidShift = ({
  fieldTop,
  fieldBottom,
  keyboardTop,
  padding = 12,
  topBound = 0,
}) => {
  if (keyboardTop === null || typeof keyboardTop === "undefined") {
    return 0;
  }

  const top = Number(fieldTop);
  const bottom = Number(fieldBottom);
  const keyboard = Number(keyboardTop);
  const bottomPadding = Number.isFinite(Number(padding)) ? Math.max(0, Number(padding)) : 0;
  const safeTopBound = Number.isFinite(Number(topBound)) ? Number(topBound) : 0;

  if (!Number.isFinite(top) || !Number.isFinite(bottom) || !Number.isFinite(keyboard)) {
    return 0;
  }

  const overlap = bottom + bottomPadding - keyboard;
  if (overlap <= 0) {
    return 0;
  }

  const maxShift = Math.max(0, top - safeTopBound);
  return Math.max(0, Math.min(overlap, maxShift));
};
