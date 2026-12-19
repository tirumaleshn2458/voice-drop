const clampPeak = (value) => {
  const parsed = Number(value || 0);
  if (!Number.isFinite(parsed)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(parsed)));
};

const clamp01 = (value) => {
  const parsed = Number(value || 0);
  if (!Number.isFinite(parsed)) {
    return 0;
  }

  return Math.max(0, Math.min(1, parsed));
};

const interpolatePeakAt = (source, position) => {
  const maxIndex = source.length - 1;
  if (maxIndex < 0) {
    return 0;
  }

  const clampedPosition = Math.max(0, Math.min(maxIndex, position));
  const lowerIndex = Math.floor(clampedPosition);
  const upperIndex = Math.min(maxIndex, lowerIndex + 1);
  const ratio = clampedPosition - lowerIndex;

  const lowerValue = source[lowerIndex];
  const upperValue = source[upperIndex];
  return lowerValue + (upperValue - lowerValue) * ratio;
};

export const buildPreviewWaveWindow = ({
  peaks = [],
  progress = 0,
  visibleCount = 17,
}) => {
  const normalizedSource = Array.isArray(peaks)
    ? peaks.map((peak) => clampPeak(peak))
    : [];

  if (normalizedSource.length === 0 || visibleCount <= 0) {
    return {
      centerIndex: 0,
      playedSampleFloat: -1,
      scrollOffset: 0,
      bars: [],
    };
  }

  const safeProgress = clamp01(progress);
  const centerIndex = Math.floor(visibleCount / 2);
  const rightEdgeIndex = visibleCount - 1;

  const maxSampleIndex = normalizedSource.length - 1;
  const playedSampleFloat = safeProgress * maxSampleIndex;
  const playedVirtualIndex = centerIndex + playedSampleFloat;

  const unclampedScrollOffset = Math.max(0, playedVirtualIndex - rightEdgeIndex);
  const maxScrollOffset = Math.max(0, maxSampleIndex - centerIndex);
  const scrollOffset = Math.min(unclampedScrollOffset, maxScrollOffset);

  const bars = [];
  for (let slotIndex = 0; slotIndex < visibleCount; slotIndex += 1) {
    const virtualPosition = scrollOffset + slotIndex;
    const samplePosition = virtualPosition - centerIndex;
    const hasData = samplePosition >= 0 && samplePosition <= maxSampleIndex;
    const activeLevel = safeProgress <= 0 || !hasData
      ? 0
      : clamp01(playedSampleFloat - samplePosition + 1);

    bars.push({
      slotIndex,
      samplePosition,
      hasData,
      peak: hasData ? interpolatePeakAt(normalizedSource, samplePosition) : 0,
      activeLevel,
    });
  }

  return {
    centerIndex,
    playedSampleFloat: safeProgress <= 0 ? -1 : playedSampleFloat,
    scrollOffset,
    bars,
  };
};
