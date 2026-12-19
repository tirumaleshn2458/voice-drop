import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { RadialGradient } from "react-native-gradients";
import { DS } from "../designSystem";
import { useTheme } from "../../customStyles/main";

const DEFAULT_IDLE_COLOR_LIST = [
  { offset: "0%", color: "#E8C6FF", opacity: "1" },
  { offset: "58%", color: "#8D56E7", opacity: "0.95" },
  { offset: "100%", color: "#4B2A88", opacity: "0.98" },
];

const DEFAULT_ACTIVE_COLOR_LIST = [
  { offset: "0%", color: "#9FE4FF", opacity: "1" },
  { offset: "58%", color: "#3E99F2", opacity: "0.95" },
  { offset: "100%", color: "#1E4FA8", opacity: "0.98" },
];

export const RRadialGradient = ({
  preset = "zoneIdle",
  colorList,
  x = "50%",
  y = "50%",
  rx = "50%",
  ry = "50%",
  style,
  children,
}) => {
  const theme = useTheme();
  const themeColors = theme?.themeColors || DS.COLORS_DARK;

  const resolveTokenColor = useMemo(
    () => tokenOrColor => themeColors?.[tokenOrColor] || tokenOrColor,
    [themeColors],
  );

  const presetColorLists = {
    zoneIdle: DEFAULT_IDLE_COLOR_LIST,
    zoneActive: DEFAULT_ACTIVE_COLOR_LIST,
    custom: colorList,
  };

  const resolvedRawList =
    colorList || presetColorLists[preset] || DEFAULT_IDLE_COLOR_LIST;

  const resolvedColorList = (Array.isArray(resolvedRawList)
    ? resolvedRawList
    : DEFAULT_IDLE_COLOR_LIST
  ).map(entry => ({
    ...entry,
    color: resolveTokenColor(entry?.color),
  }));

  return (
    <View style={[styles.gradientWrap, style]}>
      <RadialGradient
        x={x}
        y={y}
        rx={rx}
        ry={ry}
        colorList={resolvedColorList}
      />
      {children ? <View style={styles.childrenWrap}>{children}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  gradientWrap: {
    ...StyleSheet.absoluteFillObject,
  },
  childrenWrap: {
    ...StyleSheet.absoluteFillObject,
  },
});
