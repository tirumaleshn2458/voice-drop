import React from "react";
import { View } from "react-native";
import { DS } from "../designSystem";

/**
 * HStack
 * Props:
 *  - gap: DS spacing key ("xs", "sm", "md", "lg", "xl")
 *  - items: alignment ("start" | "center" | "end")
 *  - justify: ("start" | "center" | "end" | "between" | "around")
 *  - wrap: boolean
 *  - p, px, py, pt, pb, pl, pr (DS spacing tokens)
 *  - style
 */

export const HStack = ({
  gap = "sm",
  items = "center",
  justify = "start",
  wrap = false,
  p, px, py, pt, pb, pl, pr,
  style,
  children,
  ...rest
}) => {
  const st = {
    flexDirection: "row",
    alignItems:
      items === "start" ? "flex-start" :
      items === "end"   ? "flex-end" :
      "center",

    justifyContent:
      justify === "start"   ? "flex-start" :
      justify === "end"     ? "flex-end" :
      justify === "center"  ? "center" :
      justify === "between" ? "space-between" :
      justify === "around"  ? "space-around" :
      "flex-start",

    flexWrap: wrap ? "wrap" : "nowrap",

    gap: DS.SPACING[gap],
  };

  // Spacing (padding)
  if (p) st.padding = DS.SPACING[p];
  if (px) st.paddingHorizontal = DS.SPACING[px];
  if (py) st.paddingVertical = DS.SPACING[py];
  if (pt) st.paddingTop = DS.SPACING[pt];
  if (pb) st.paddingBottom = DS.SPACING[pb];
  if (pl) st.paddingLeft = DS.SPACING[pl];
  if (pr) st.paddingRight = DS.SPACING[pr];

  return (
    <View style={[st, style]} {...rest}>
      {children}
    </View>
  );
};
