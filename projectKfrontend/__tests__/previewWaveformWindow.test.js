import { buildPreviewWaveWindow } from '../src/screens/create/previewWaveformWindow';

describe('buildPreviewWaveWindow', () => {
  it('anchors the first sample at center at progress 0 with no scroll', () => {
    const result = buildPreviewWaveWindow({
      peaks: [10, 20, 30, 40, 50],
      progress: 0,
      visibleCount: 5,
    });

    expect(result.centerIndex).toBe(2);
    expect(result.scrollOffset).toBe(0);
    expect(result.playedSampleFloat).toBe(-1);
    expect(result.bars.map((bar) => bar.hasData)).toEqual([false, false, true, true, true]);
    expect(result.bars.map((bar) => bar.samplePosition)).toEqual([-2, -1, 0, 1, 2]);
    expect(result.bars.map((bar) => bar.activeLevel)).toEqual([0, 0, 0, 0, 0]);
  });

  it('fills center to right before auto-scroll begins', () => {
    const result = buildPreviewWaveWindow({
      peaks: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
      progress: 2 / 9,
      visibleCount: 5,
    });

    expect(result.scrollOffset).toBe(0);
    expect(result.playedSampleFloat).toBe(2);
    expect(result.bars.map((bar) => Math.round(bar.activeLevel * 100) / 100)).toEqual([0, 0, 1, 1, 1]);
  });

  it('auto-scrolls left once played cursor crosses right edge', () => {
    const result = buildPreviewWaveWindow({
      peaks: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
      progress: 4 / 9,
      visibleCount: 5,
    });

    expect(result.scrollOffset).toBe(2);
    expect(result.bars.map((bar) => bar.samplePosition)).toEqual([0, 1, 2, 3, 4]);
    expect(result.bars.every((bar) => bar.hasData)).toBe(true);
  });

  it('repositions window exactly on seek jumps', () => {
    const early = buildPreviewWaveWindow({
      peaks: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
      progress: 1 / 9,
      visibleCount: 5,
    });
    const jump = buildPreviewWaveWindow({
      peaks: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
      progress: 8 / 9,
      visibleCount: 5,
    });

    expect(early.scrollOffset).toBe(0);
    expect(jump.scrollOffset).toBeGreaterThan(early.scrollOffset);
    expect(jump.playedSampleFloat).toBe(8);
    expect(jump.bars.map((bar) => bar.samplePosition)).toEqual([4, 5, 6, 7, 8]);
  });

  it('clamps at track end without over-scrolling', () => {
    const peaks = Array.from({ length: 64 }, (_, index) => index + 1);
    const result = buildPreviewWaveWindow({
      peaks,
      progress: 1,
      visibleCount: 17,
    });

    expect(result.scrollOffset).toBe(55);
    expect(result.bars).toHaveLength(17);
    expect(result.bars[16].samplePosition).toBe(63);
    expect(result.bars[16].activeLevel).toBe(1);
    expect(result.bars.some((bar) => bar.samplePosition > 63)).toBe(false);
  });

  it('interpolates bars smoothly for fractional progress', () => {
    const result = buildPreviewWaveWindow({
      peaks: [10, 20, 30, 40, 50, 60],
      progress: 0.66,
      visibleCount: 5,
    });

    expect(result.scrollOffset).toBeCloseTo(1.3, 5);
    expect(result.bars[2].samplePosition).toBeCloseTo(1.3, 5);
    expect(result.bars[2].peak).toBeCloseTo(23, 5);
    expect(result.bars[2].activeLevel).toBeGreaterThan(0);
  });
});
