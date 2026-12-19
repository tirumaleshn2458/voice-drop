export const resolveHomeMapHeroHeight = ({
  windowHeight,
  topInset = 0,
  minHeight = 300,
  maxHeight = 340,
  heightRatio = 0.3,
}) => {
  const safeWindowHeight = Math.max(0, Number(windowHeight) || 0);
  const safeTopInset = Math.max(0, Number(topInset) || 0);
  const safeMinHeight = Math.max(1, Number(minHeight) || 300);
  const safeMaxHeight = Math.max(safeMinHeight, Number(maxHeight) || 340);
  const safeHeightRatio = Math.max(0.1, Math.min(1, Number(heightRatio) || 0.3));
  return Math.min(
    safeMaxHeight,
    Math.max(
      safeMinHeight,
      Math.round(safeWindowHeight * safeHeightRatio + safeTopInset),
    ),
  );
};
