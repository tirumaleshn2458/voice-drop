// RivalarcUI/components/RBottomSheet/snapPoints.js
/**
 * snapPoints input:
 * - number: absolute px height
 * - "50%": percent of maxSheetHeight
 */
export const toPxSnapPoints = (snapPoints, maxSheetHeight) => {
  const pts = Array.isArray(snapPoints) ? snapPoints : [];
  const px = pts
    .map((p) => {
      if (typeof p === "number" && isFinite(p)) return p;
      if (typeof p === "string") {
        const s = p.trim();
        if (s.endsWith("%")) {
          const n = parseFloat(s.slice(0, -1));
          if (!isFinite(n)) return null;
          return (n / 100) * maxSheetHeight;
        }
        const n = parseFloat(s);
        return isFinite(n) ? n : null;
      }
      return null;
    })
    .filter((v) => typeof v === "number" && isFinite(v));

  // Clamp to [0, maxSheetHeight]
  const clamped = px
    .map((h) => Math.max(0, Math.min(h, maxSheetHeight)))
    .filter((h) => h > 0);

  // Deduplicate + sort ascending (small -> large)
  const uniqueSorted = Array.from(new Set(clamped)).sort((a, b) => a - b);

  // If nothing valid, fallback to 60% of max height
  if (uniqueSorted.length === 0) return [maxSheetHeight * 0.6];

  return uniqueSorted;
};

/**
 * translateY positions for a sheet with fixed height = maxSheetHeight:
 * - translateY= maxSheetHeight => fully hidden (offscreen bottom)
 * - translateY= maxSheetHeight - snapHeight => shown at that snap
 */
export const toTranslateYSnaps = (pxSnapHeights, maxSheetHeight) => {
  const snaps = pxSnapHeights.map((h) => maxSheetHeight - h);
  // Ensure within [0, maxSheetHeight]
  return snaps.map((y) => Math.max(0, Math.min(y, maxSheetHeight)));
};
