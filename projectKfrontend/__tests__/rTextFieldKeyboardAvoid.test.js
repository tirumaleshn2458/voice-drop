import {
  computeKeyboardAvoidShift,
  normalizeKeyboardDurationMs,
} from '../src/RivalarcUI/components/rTextFieldKeyboardAvoid';

describe('rTextFieldKeyboardAvoid', () => {
  it('returns 0 when keyboard is hidden or invalid', () => {
    expect(
      computeKeyboardAvoidShift({
        fieldTop: 300,
        fieldBottom: 360,
        keyboardTop: null,
        padding: 12,
        topBound: 40,
      })
    ).toBe(0);
  });

  it('returns overlap shift when field overlaps keyboard', () => {
    expect(
      computeKeyboardAvoidShift({
        fieldTop: 500,
        fieldBottom: 560,
        keyboardTop: 540,
        padding: 12,
        topBound: 20,
      })
    ).toBe(32);
  });

  it('clamps shift by top bound to avoid moving beyond screen top', () => {
    expect(
      computeKeyboardAvoidShift({
        fieldTop: 140,
        fieldBottom: 220,
        keyboardTop: 120,
        padding: 12,
        topBound: 80,
      })
    ).toBe(60);
  });

  it('returns 0 when there is no overlap', () => {
    expect(
      computeKeyboardAvoidShift({
        fieldTop: 300,
        fieldBottom: 360,
        keyboardTop: 450,
        padding: 12,
        topBound: 0,
      })
    ).toBe(0);
  });

  it('normalizes keyboard duration from seconds or milliseconds', () => {
    expect(normalizeKeyboardDurationMs(0.25)).toBe(250);
    expect(normalizeKeyboardDurationMs(220)).toBe(220);
    expect(normalizeKeyboardDurationMs(undefined, 150)).toBe(150);
  });
});
