import React, { memo, useMemo } from 'react';
import { Canvas, Group, Rect } from '@shopify/react-native-skia';

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));

const SkiaWaveformBase = ({
  peaks = [],
  progress = 0,
  width = 260,
  height = 42,
  playedColor = '#4DA6FF',
  trackColor = '#2A3142',
}) => {
  const normalizedProgress = clamp(progress, 0, 1);
  const bars = useMemo(() => {
    const safeWidth = Math.max(1, Number(width) || 1);
    const safeHeight = Math.max(1, Number(height) || 1);
    const values = Array.isArray(peaks) && peaks.length ? peaks : [20];
    const gap = 2;
    const barWidth = Math.max(1, (safeWidth - gap * (values.length - 1)) / values.length);
    return values.map((peak, index) => {
      const barHeight = Math.max(3, safeHeight * (0.15 + clamp(peak, 0, 100) / 118));
      return {
        x: index * (barWidth + gap),
        y: (safeHeight - barHeight) / 2,
        width: barWidth,
        height: barHeight,
      };
    });
  }, [height, peaks, width]);

  const playedWidth = Math.max(0, Number(width) || 0) * normalizedProgress;
  return (
    <Canvas style={{ width, height }}>
      <Group>
        {bars.map((bar, index) => (
          <Rect key={`track-${index}`} {...bar} color={trackColor} />
        ))}
      </Group>
      {playedWidth > 0 ? (
        <Group clip={{ x: 0, y: 0, width: playedWidth, height }}>
          {bars.map((bar, index) => (
            <Rect key={`played-${index}`} {...bar} color={playedColor} />
          ))}
        </Group>
      ) : null}
    </Canvas>
  );
};

export const SkiaWaveform = memo(SkiaWaveformBase);
