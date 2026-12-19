import React, { createContext, useContext, useMemo } from "react";
import { DS } from "../RivalarcUI/designSystem";

const DEFAULT_THEME = {
  mode: "dark",
  themeColors: DS.COLORS_DARK,
  themeGradients: DS.GRADIENTS_DARK,
};

const ThemeContext = createContext(DEFAULT_THEME);

const normalizeAlpha = (alpha) => {
  if (!Number.isFinite(alpha)) {
    return 1;
  }

  if (alpha > 1) {
    return Math.max(0, Math.min(alpha / 255, 1));
  }

  return Math.max(0, Math.min(alpha, 1));
};

const hexToRgba = (hexColor, alpha) => {
  if (typeof hexColor !== "string") {
    return `rgba(255, 0, 84, ${normalizeAlpha(alpha)})`;
  }

  const hex = hexColor.replace("#", "");
  const isShort = hex.length === 3;
  const valid = isShort || hex.length === 6;

  if (!valid) {
    return `rgba(255, 0, 84, ${normalizeAlpha(alpha)})`;
  }

  const normalized = isShort
    ? hex
        .split("")
        .map((part) => `${part}${part}`)
        .join("")
    : hex;

  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);

  return `rgba(${r}, ${g}, ${b}, ${normalizeAlpha(alpha)})`;
};

const buildThemeState = (rawTheme) => {
  const themeColors = rawTheme?.themeColors || DS.COLORS_DARK;
  const themeGradients = rawTheme?.themeGradients || DS.GRADIENTS_DARK;
  const isDark = rawTheme?.mode !== "light";
  const mainColor = themeColors.primary || DS.COLORS_DARK.primary;
  const mainBgColor = themeColors.bgMain || DS.COLORS_DARK.bgMain;
  const mainIconColor = themeColors.iconHigh || themeColors.textHigh || "#FFFFFF";

  const mainRgbaColor = (alpha = 1, color = mainColor) => {
    return hexToRgba(color, alpha);
  };

  const mainIconAdjColor = (alpha = 255, color = mainIconColor) => {
    return hexToRgba(color, alpha);
  };

  const mainIconColorAdjVal = (alpha = 255) => {
    return normalizeAlpha(alpha);
  };

  return {
    isDark,
    mode: isDark ? "dark" : "light",
    themeColors,
    themeGradients,
    mainColor,
    mainBgColor,
    mainColors: themeColors,
    mainRgbaColor,
    mainIconAdjColor,
    mainIconColorAdjVal,
  };
};

export const ThemeProvider = ({ value, children }) => {
  const themeValue = useMemo(() => {
    return {
      ...DEFAULT_THEME,
      ...(value || {}),
    };
  }, [value]);

  return <ThemeContext.Provider value={themeValue}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const contextTheme = useContext(ThemeContext) || DEFAULT_THEME;
  return buildThemeState(contextTheme);
};

export const mainColors = DS.COLORS_DARK;

export const mainRgbaColor = (alpha = 1, color = DS.COLORS_DARK.primary) => {
  return hexToRgba(color, alpha);
};

export const mainIconAdjColor = (alpha = 255, color = DS.COLORS_DARK.iconHigh) => {
  return hexToRgba(color, alpha);
};

export const mainIconColorAdjVal = (alpha = 255) => {
  return normalizeAlpha(alpha);
};
