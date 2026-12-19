import React from "react";
import { View } from "react-native";
import { DS } from "../designSystem";

/**
 * VStack
 * Same API as HStack, but vertical.
 */

export const VStack = ({
  gap = "sm",
  items = "start",
  justify = "start",
  p, px, py, pt, pb, pl, pr,
  style,
  children,
  ...rest
}) => {
  const st = {
    flexDirection: "column",
    
    alignItems:
      items === "start" ? "flex-start" :
      items === "end"   ? "flex-end" :
      items === "center" ? "center" :
      "flex-start",

    justifyContent:
      justify === "start"   ? "flex-start" :
      justify === "end"     ? "flex-end" :
      justify === "center"  ? "center" :
      justify === "between" ? "space-between" :
      justify === "around"  ? "space-around" :
      "flex-start",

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
