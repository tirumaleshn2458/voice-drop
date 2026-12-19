import { DS } from "../designSystem";

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

const resolveOpacity = (value) => {
  if (typeof value === "undefined" || value === null) {
    return undefined;
  }
  if (typeof value === "string" && hasOwn(DS.OPACITY, value)) {
    return DS.OPACITY[value];
  }
  return value;
};

export const resolveRTouchStyle = ({
  flex1,
  flex,
  fullWidth,
  opacity,
  w,
  width,
  h,
  height,
  minW,
  minWidth,
  maxW,
  maxWidth,
  minH,
  minHeight,
  maxH,
  maxHeight,
  position,
  top,
  right,
  bottom,
  left,
  zIndex,
  overflow,
}) => {
  const st = {};

  const widthValue = typeof w !== "undefined" ? w : width;
  const heightValue = typeof h !== "undefined" ? h : height;
  const minWidthValue = typeof minW !== "undefined" ? minW : minWidth;
  const maxWidthValue = typeof maxW !== "undefined" ? maxW : maxWidth;
  const minHeightValue = typeof minH !== "undefined" ? minH : minHeight;
  const maxHeightValue = typeof maxH !== "undefined" ? maxH : maxHeight;

  if (flex1) st.flex = 1;
  if (typeof flex !== "undefined") st.flex = flex;

  if (fullWidth) st.width = "100%";
  if (typeof widthValue !== "undefined") st.width = widthValue;
  if (typeof heightValue !== "undefined") st.height = heightValue;
  if (typeof minWidthValue !== "undefined") st.minWidth = minWidthValue;
  if (typeof maxWidthValue !== "undefined") st.maxWidth = maxWidthValue;
  if (typeof minHeightValue !== "undefined") st.minHeight = minHeightValue;
  if (typeof maxHeightValue !== "undefined") st.maxHeight = maxHeightValue;

  const resolvedOpacity = resolveOpacity(opacity);
  if (typeof resolvedOpacity !== "undefined") st.opacity = resolvedOpacity;

  if (typeof position !== "undefined") st.position = position;
  if (typeof top !== "undefined") st.top = top;
  if (typeof right !== "undefined") st.right = right;
  if (typeof bottom !== "undefined") st.bottom = bottom;
  if (typeof left !== "undefined") st.left = left;
  if (typeof zIndex !== "undefined") st.zIndex = zIndex;
  if (typeof overflow !== "undefined") st.overflow = overflow;

  return st;
};
