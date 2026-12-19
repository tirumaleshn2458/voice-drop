import React, { forwardRef } from "react";
import { Text } from "react-native";
import { DS } from "../designSystem";
import { resolveFontFamily } from "../designSystem/typography";
import { useTheme } from "../../customStyles/main";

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

const resolveColor = (value, colors, preset) => {
  if (value && hasOwn(colors, value)) {
    return colors[value];
  }

  if (value) {
    return value;
  }

  const presetColorToken = preset?.color;
  if (presetColorToken && hasOwn(colors, presetColorToken)) {
    return colors[presetColorToken];
  }

  return DS.COLORS_DARK[presetColorToken] || DS.COLORS_DARK.textHigh;
};

const normalizeTextTransform = (value) => {
  if (typeof value !== "string") {
    return value;
  }

  if (["none", "capitalize", "uppercase", "lowercase"].includes(value)) {
    return value;
  }

  return value;
};

export const resolveRTextStyle = ({
  type = "T3",
  weight,
  color,
  align,
  center,
  opacity,
  letterSpacing,
  lineHeight,
  transform,
  family,
}, colors) => {
  const presetAliases = {
    T1_Large: "T1_Large",
    T1_Lg: "T1_Lg",
    T3_Medium: "T3_Medium",
    T3_M: "T3_M",
  };

  const resolvedType = presetAliases[type] || type;
  const preset = DS.TEXT_PRESETS[resolvedType] || DS.TEXT_PRESETS.T3;

  const effectiveWeight = weight || preset.weight || "400";
  const effectiveFamily = family || preset.family || "body";

  const resolvedStyle = {
    fontSize: preset.size,
    // Native-linked static instances encode weight in the family itself; we set
    // fontFamily and deliberately omit fontWeight so Android never synthesizes a
    // faux-bold on top of an already-weighted face.
    fontFamily: resolveFontFamily(effectiveFamily, effectiveWeight),
    color: resolveColor(color, colors, preset),
  };

  const textAlign = center ? "center" : align;
  if (typeof textAlign !== "undefined") {
    resolvedStyle.textAlign = textAlign;
  }

  const resolvedOpacity = resolveOpacity(opacity);
  if (typeof resolvedOpacity !== "undefined") {
    resolvedStyle.opacity = resolvedOpacity;
  }

  if (typeof letterSpacing !== "undefined") {
    resolvedStyle.letterSpacing = letterSpacing;
  }

  if (typeof lineHeight !== "undefined") {
    resolvedStyle.lineHeight = lineHeight;
  }

  if (typeof transform !== "undefined") {
    resolvedStyle.textTransform = normalizeTextTransform(transform);
  }

  return resolvedStyle;
};

/**
 * @typedef {Object} RTextProps
 * @property {string} [type] - Typography preset key
 * @property {string} [weight] - Font weight override
 * @property {string} [color] - Color token or hex value
 * @property {number} [numberOfLines]
 * @property {number} [style]
 */

/**
 * Design system text component
 * @type {React.ForwardRefExoticComponent<
 *   RTextProps & React.RefAttributes<Text>
 * >}
 */
export const RText = forwardRef(
  (
    {
      type = "T3",
      weight,
      color,
      align,
      center,
      opacity,
      letterSpacing,
      lineHeight,
      transform,
      family,
      numberOfLines,
      style,
      children,
      ...rest
    },
    ref
  ) => {
    const theme = useTheme();
    const colors = theme?.themeColors || DS.COLORS_DARK;

    const resolvedStyle = resolveRTextStyle({
      type,
      weight,
      color,
      align,
      center,
      opacity,
      letterSpacing,
      lineHeight,
      transform,
      family,
    }, colors);

    return (
      <Text
        ref={ref}
        numberOfLines={numberOfLines}
        style={[resolvedStyle, style]}
        {...rest}
      >
        {children}
      </Text>
    );
  }
);

RText.displayName = "RText";
