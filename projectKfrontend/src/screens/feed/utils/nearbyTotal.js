export const resolveAuthoritativeNearbyTotal = (mode, rawTotal) => {
  const acceptsAuthoritativeTotal = (
    mode === 'initial' ||
    mode === 'fullRefresh' ||
    mode === 'hardRefresh' ||
    mode === 'radiusApply'
  );
  if (
    !acceptsAuthoritativeTotal ||
    rawTotal === null ||
    rawTotal === undefined ||
    rawTotal === ''
  ) {
    return null;
  }

  const parsed = Number(rawTotal);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return Math.round(parsed);
};
