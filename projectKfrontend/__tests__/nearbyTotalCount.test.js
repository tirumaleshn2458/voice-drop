import { resolveAuthoritativeNearbyTotal } from '../src/screens/feed/utils/nearbyTotal';

describe('resolveAuthoritativeNearbyTotal', () => {
  test.each(['initial', 'fullRefresh', 'hardRefresh', 'radiusApply'])(
    'accepts a server total for %s',
    (mode) => {
      expect(resolveAuthoritativeNearbyTotal(mode, 151)).toBe(151);
      expect(resolveAuthoritativeNearbyTotal(mode, 0)).toBe(0);
    },
  );

  test.each(['loadMore', 'incrementalRefresh', 'boundsDelta', 'uploadIncremental'])(
    'never changes the authoritative total for %s',
    (mode) => {
      expect(resolveAuthoritativeNearbyTotal(mode, 999)).toBeNull();
      expect(resolveAuthoritativeNearbyTotal(mode, null)).toBeNull();
    },
  );

  test('does not coerce a null or missing total into zero', () => {
    expect(resolveAuthoritativeNearbyTotal('initial', null)).toBeNull();
    expect(resolveAuthoritativeNearbyTotal('initial', undefined)).toBeNull();
    expect(resolveAuthoritativeNearbyTotal('initial', '')).toBeNull();
  });
});
