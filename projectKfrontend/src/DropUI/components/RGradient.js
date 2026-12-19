import React, { useMemo } from "react";
import LinearGradient from "react-native-linear-gradient";
import { DS } from "../designSystem";
import { useTheme } from "../../customStyles/main";

export const RGradient = ({
  preset = "overlayVertical",
  colors,
  start,
  end,
  direction = "vertical", // "vertical" | "horizontal"
  style,
  children,
  reverse = false,
}) => {
  const theme = useTheme();
  const themeColors = theme?.themeColors || DS.COLORS_DARK;
  const themeGradients = theme?.themeGradients || DS.GRADIENTS_DARK;

  const resolveTokenColor = useMemo(
    () => (tokenOrColor) => themeColors?.[tokenOrColor] || tokenOrColor,
    [themeColors]
  );

  const getGradientByPath = (path) => {
    const [group, key] = String(path || "").split(".");
    return (themeGradients?.[group] && themeGradients[group][key]) || null;
  };

  /* ======================
     PRESET COLORS
  ====================== */
  const PRESET_COLORS = {
    appScreen: themeGradients?.app?.screenBackground,
    overlayTop: themeGradients?.overlay?.mediaTop,
    overlayBottom: themeGradients?.overlay?.mediaBottom,
    overlayVertical: themeGradients?.overlay?.mediaVertical,
    overlayMapHorizontal: themeGradients?.overlay?.mapEdgeHorizontal,
    overlayFeedBottom: themeGradients?.overlay?.feedBottom,
    overlayMapControl: themeGradients?.overlay?.mapControl,
    primaryFade: [themeColors.primary, "transparent"],
    ctaPrimary: themeGradients?.cta?.primary,
    ctaMic: themeGradients?.cta?.mic,
    ctaPlay: themeGradients?.cta?.play,
    heroFeed: themeGradients?.hero?.feed,
    heroFaceoff: themeGradients?.hero?.faceoff,
    heroAnnouncement: themeGradients?.hero?.announcement,
    custom: colors,
  };

  /* ======================
     PRESET STYLES
  ====================== */
  const PRESET_STYLES = {
    appScreen: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    },

    overlayTop: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: "35%",
    },

    overlayBottom: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      height: "40%",
    },

    overlayVertical: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    },

    overlayMapHorizontal: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    },

    overlayFeedBottom: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
    },

    overlayMapControl: {},

    primaryFade: {
      width: "100%",
      height: "100%",
      borderRadius: DS.RADIUS.md,
    },

    ctaPrimary: {},
    ctaMic: {},
    ctaPlay: {},

    custom: {},
  };

  /* ======================
     DIRECTION POINTS
  ====================== */
  const directionPoints =
    start && end
      ? { start, end }
      : direction === "horizontal"
      ? { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } }
      : { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } };

  /* ======================
     REVERSE TRANSFORM
     (direction-aware)
  ====================== */
  const reverseTransform = reverse
    ? direction === "horizontal"
      ? { transform: [{ scaleX: -1 }] }
      : { transform: [{ scaleY: -1 }] }
    : null;

  const presetPathColors = getGradientByPath(preset);
  const rawGradientColors = colors || PRESET_COLORS[preset] || presetPathColors || PRESET_COLORS.overlayVertical;
  const gradientColors = (Array.isArray(rawGradientColors) ? rawGradientColors : PRESET_COLORS.overlayVertical).map(resolveTokenColor);
  const presetStyle = PRESET_STYLES[preset] || {};

  return (
    <LinearGradient
      colors={gradientColors}
      start={directionPoints.start}
      end={directionPoints.end}
      style={[presetStyle, style, reverseTransform]}
    >
      {children}
    </LinearGradient>
  );
};
