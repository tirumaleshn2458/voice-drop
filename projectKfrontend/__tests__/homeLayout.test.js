import { resolveHomeMapHeroHeight } from '../src/screens/feed/utils/homeLayout';

describe('resolveHomeMapHeroHeight', () => {
  test('uses the compact minimum on small phones', () => {
    expect(resolveHomeMapHeroHeight({
      windowHeight: 568,
      topInset: 20,
    })).toBe(300);
  });

  test('scales between the supported hero bounds', () => {
    expect(resolveHomeMapHeroHeight({
      windowHeight: 780,
      topInset: 24,
      heightRatio: 0.4,
    })).toBe(336);
  });

  test('caps the hero on tall and dynamic-island devices', () => {
    expect(resolveHomeMapHeroHeight({
      windowHeight: 932,
      topInset: 59,
      heightRatio: 0.4,
    })).toBe(340);
  });

  test('supports product-configured height bounds', () => {
    expect(resolveHomeMapHeroHeight({
      windowHeight: 800,
      topInset: 24,
      minHeight: 240,
      maxHeight: 280,
      heightRatio: 0.3,
    })).toBe(264);
  });
});
