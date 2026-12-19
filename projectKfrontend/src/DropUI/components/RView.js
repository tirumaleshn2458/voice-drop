import React from "react";
import { ScrollView, View } from "react-native";
import { DS } from "../designSystem";
import { useTheme } from "../../customStyles/main";

let KeyboardAwareScrollView = null;
try {
  KeyboardAwareScrollView = require("react-native-keyboard-aware-scroll-view").KeyboardAwareScrollView;
} catch (_error) {
  KeyboardAwareScrollView = null;
}

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

const resolveTokenOrRaw = (value, tokenMap) => {
  if (value === null || typeof value === "undefined") {
    return undefined;
  }
  if (tokenMap && typeof value === "string" && hasOwn(tokenMap, value)) {
    return tokenMap[value];
  }
  return value;
};

const normalizeAlign = (value) => {
  if (value === "start") return "flex-start";
  if (value === "end") return "flex-end";
  if (value === "center") return "center";
  if (value === "stretch") return "stretch";
  if (value === "baseline") return "baseline";
  return value;
};

const normalizeJustify = (value) => {
  if (value === "start") return "flex-start";
  if (value === "end") return "flex-end";
  if (value === "center") return "center";
  if (value === "between") return "space-between";
  if (value === "around") return "space-around";
  if (value === "evenly") return "space-evenly";
  return value;
};

const resolveColor = (value, colors) => {
  if (typeof value === "string" && hasOwn(colors, value)) {
    return colors[value];
  }
  return value;
};

export const resolveRViewStyle = ({
  row,
  col,
  center,
  itemsCenter,
  items,
  justifyCenter,
  justify,
  between,
  around,
  wrap,
  p,
  px,
  py,
  pt,
  pb,
  pl,
  pr,
  m,
  mt,
  mb,
  ml,
  mr,
  mx,
  my,
  bg,
  radius,
  br,
  brTop,
  brBottom,
  shadow,
  border,
  bw,
  bc,
  borderColor,
  gap,
  flex1,
  flex,
  grow,
  shrink,
  basis,
  self,
  absoluteCenter,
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
}, colors) => {
  const st = {};

  const widthValue = typeof w !== "undefined" ? w : width;
  const heightValue = typeof h !== "undefined" ? h : height;
  const minWidthValue = typeof minW !== "undefined" ? minW : minWidth;
  const maxWidthValue = typeof maxW !== "undefined" ? maxW : maxWidth;
  const minHeightValue = typeof minH !== "undefined" ? minH : minHeight;
  const maxHeightValue = typeof maxH !== "undefined" ? maxH : maxHeight;

  if (flex1) st.flex = 1;
  if (typeof flex !== "undefined") st.flex = flex;
  if (typeof grow !== "undefined") st.flexGrow = grow;
  if (typeof shrink !== "undefined") st.flexShrink = shrink;
  if (typeof basis !== "undefined") st.flexBasis = basis;
  if (typeof self !== "undefined") st.alignSelf = normalizeAlign(self);

  if (row) st.flexDirection = "row";
  if (col) st.flexDirection = "column";

  if (center) {
    st.justifyContent = "center";
    st.alignItems = "center";
  }

  if (itemsCenter) st.alignItems = "center";
  if (typeof items !== "undefined") st.alignItems = normalizeAlign(items);

  if (justifyCenter) st.justifyContent = "center";
  if (typeof justify !== "undefined") st.justifyContent = normalizeJustify(justify);
  if (between) st.justifyContent = "space-between";
  if (around) st.justifyContent = "space-around";

  if (wrap) st.flexWrap = "wrap";

  if (typeof m !== "undefined") st.margin = resolveTokenOrRaw(m, DS.SPACING);
  if (typeof mt !== "undefined") st.marginTop = resolveTokenOrRaw(mt, DS.SPACING);
  if (typeof mb !== "undefined") st.marginBottom = resolveTokenOrRaw(mb, DS.SPACING);
  if (typeof ml !== "undefined") st.marginLeft = resolveTokenOrRaw(ml, DS.SPACING);
  if (typeof mr !== "undefined") st.marginRight = resolveTokenOrRaw(mr, DS.SPACING);
  if (typeof mx !== "undefined") st.marginHorizontal = resolveTokenOrRaw(mx, DS.SPACING);
  if (typeof my !== "undefined") st.marginVertical = resolveTokenOrRaw(my, DS.SPACING);

  if (typeof p !== "undefined") st.padding = resolveTokenOrRaw(p, DS.SPACING);
  if (typeof px !== "undefined") st.paddingHorizontal = resolveTokenOrRaw(px, DS.SPACING);
  if (typeof py !== "undefined") st.paddingVertical = resolveTokenOrRaw(py, DS.SPACING);
  if (typeof pt !== "undefined") st.paddingTop = resolveTokenOrRaw(pt, DS.SPACING);
  if (typeof pb !== "undefined") st.paddingBottom = resolveTokenOrRaw(pb, DS.SPACING);
  if (typeof pl !== "undefined") st.paddingLeft = resolveTokenOrRaw(pl, DS.SPACING);
  if (typeof pr !== "undefined") st.paddingRight = resolveTokenOrRaw(pr, DS.SPACING);

  if (typeof opacity !== "undefined") st.opacity = resolveTokenOrRaw(opacity, DS.OPACITY);

  if (typeof bg !== "undefined") st.backgroundColor = resolveColor(bg, colors);

  if (typeof radius !== "undefined") st.borderRadius = resolveTokenOrRaw(radius, DS.RADIUS);
  if (typeof br !== "undefined") st.borderRadius = resolveTokenOrRaw(br, DS.RADIUS);

  const resolvedBrTop = resolveTokenOrRaw(brTop, DS.RADIUS);
  if (typeof resolvedBrTop !== "undefined") {
    st.borderTopLeftRadius = resolvedBrTop;
    st.borderTopRightRadius = resolvedBrTop;
  }

  const resolvedBrBottom = resolveTokenOrRaw(brBottom, DS.RADIUS);
  if (typeof resolvedBrBottom !== "undefined") {
    st.borderBottomLeftRadius = resolvedBrBottom;
    st.borderBottomRightRadius = resolvedBrBottom;
  }

  if (shadow) {
    st.shadowColor = colors?.shadow || "#000";
    st.shadowOpacity = 0.1;
    st.shadowRadius = 6;
    st.elevation = 6;
  }

  if (typeof border !== "undefined") st.borderWidth = resolveTokenOrRaw(border, DS.BORDERS);
  if (typeof bw !== "undefined") st.borderWidth = resolveTokenOrRaw(bw, DS.BORDERS);

  const resolvedBorderColor = typeof bc !== "undefined" ? bc : borderColor;
  if (typeof resolvedBorderColor !== "undefined") {
    st.borderColor = resolveColor(resolvedBorderColor, colors);
  }

  if (typeof gap !== "undefined") st.gap = resolveTokenOrRaw(gap, DS.SPACING);

  if (typeof widthValue !== "undefined") st.width = widthValue;
  if (typeof heightValue !== "undefined") st.height = heightValue;
  if (typeof minWidthValue !== "undefined") st.minWidth = minWidthValue;
  if (typeof maxWidthValue !== "undefined") st.maxWidth = maxWidthValue;
  if (typeof minHeightValue !== "undefined") st.minHeight = minHeightValue;
  if (typeof maxHeightValue !== "undefined") st.maxHeight = maxHeightValue;

  if (typeof position !== "undefined") st.position = position;
  if (typeof top !== "undefined") st.top = top;
  if (typeof right !== "undefined") st.right = right;
  if (typeof bottom !== "undefined") st.bottom = bottom;
  if (typeof left !== "undefined") st.left = left;
  if (typeof zIndex !== "undefined") st.zIndex = zIndex;
  if (typeof overflow !== "undefined") st.overflow = overflow;

  if (absoluteCenter) {
    st.position = "absolute";
    st.top = 0;
    st.right = 0;
    st.bottom = 0;
    st.left = 0;
    st.justifyContent = "center";
    st.alignItems = "center";
  }

  return st;
};

export const composeRViewStyles = (resolvedStyle, style) => [resolvedStyle, style];

export const RView = ({
  row,
  col,
  center,
  itemsCenter,
  items,
  justifyCenter,
  justify,
  between,
  around,
  wrap,
  p,
  px,
  py,
  pt,
  pb,
  pl,
  pr,
  m,
  mt,
  mb,
  ml,
  mr,
  mx,
  my,
  bg,
  radius,
  br,
  brTop,
  brBottom,
  shadow,
  border,
  bw,
  bc,
  borderColor,
  style,
  gap,
  children,
  flex1,
  flex,
  grow,
  shrink,
  basis,
  self,
  absoluteCenter,
  scroll,
  scrollRef,
  scrollProps = {},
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
  ...rest
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;

  const resolvedStyle = React.useMemo(() => {
    return resolveRViewStyle({
      row,
      col,
      center,
      itemsCenter,
      items,
      justifyCenter,
      justify,
      between,
      around,
      wrap,
      p,
      px,
      py,
      pt,
      pb,
      pl,
      pr,
      m,
      mt,
      mb,
      ml,
      mr,
      mx,
      my,
      bg,
      radius,
      br,
      brTop,
      brBottom,
      shadow,
      border,
      bw,
      bc,
      borderColor,
      gap,
      flex1,
      flex,
      grow,
      shrink,
      basis,
      self,
      absoluteCenter,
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
    }, colors);
  }, [
    absoluteCenter,
    around,
    basis,
    bc,
    bg,
    between,
    border,
    borderColor,
    bottom,
    br,
    brBottom,
    brTop,
    bw,
    center,
    col,
    colors,
    flex,
    flex1,
    gap,
    grow,
    h,
    height,
    items,
    itemsCenter,
    justify,
    justifyCenter,
    left,
    m,
    maxH,
    maxHeight,
    maxW,
    maxWidth,
    mb,
    minH,
    minHeight,
    minW,
    minWidth,
    ml,
    mr,
    mt,
    mx,
    my,
    opacity,
    overflow,
    p,
    pb,
    pl,
    position,
    pr,
    pt,
    px,
    py,
    radius,
    right,
    row,
    self,
    shadow,
    shrink,
    top,
    w,
    width,
    wrap,
    zIndex,
  ]);
  const composedStyle = React.useMemo(
    () => composeRViewStyles(resolvedStyle, style),
    [resolvedStyle, style],
  );

  if (scroll) {
    const ScrollComponent = KeyboardAwareScrollView || ScrollView;
    const sharedScrollProps = {
      ref: scrollRef,
      showsVerticalScrollIndicator: false,
      showsHorizontalScrollIndicator: false,
      contentContainerStyle: { flexGrow: 1 },
      keyboardShouldPersistTaps: "handled",
      horizontal: row ? true : false,
      ...scrollProps,
    };

    const keyboardAwareProps = KeyboardAwareScrollView
      ? {
          enableOnAndroid: true,
          enableAutomaticScroll: true,
          automaticallyAdjustKeyboardInsets: true,
          nestedScrollEnabled: true,
          keyboardOpeningTime: 0,
        }
      : {};

    return (
      <ScrollComponent {...keyboardAwareProps} {...sharedScrollProps}>
        <View style={composedStyle} {...rest}>
          {children}
        </View>
      </ScrollComponent>
    );
  }

  return (
    <View style={composedStyle} {...rest}>
      {children}
    </View>
  );
};
