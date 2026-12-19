import React, { forwardRef } from "react";
import { ICONS } from "../assets/icons";
import { LUCIDE_ICONS } from "../assets/icons/lucideMap";
import { DS } from "../designSystem";
import { useTheme } from "../../customStyles/main";

// Reference iconography is thin-outline (stroke width 1.5). Callers may override.
const DEFAULT_STROKE_WIDTH = 1.5;

const ICON_ALIASES = {
  cameraClose: "camera-close",
  profileExpandLess: "profile-expand-less",
  profileExpandMore: "profile-expand-more",
  userCircle: "user-circle",
  userOutline: "user-outline",
  shieldCheck: "shield-check",
  editPen: "edit-pen",
  infoCircle: "info-circle",
  userRemove: "user-remove",
  volumeOff: "volume-off",
  deviceMobile: "device-mobile",
  chevronRight: "chevron-right",
  chevronLeft: "chevron-left",
  lockSquare: "lock-square",
};

const normalizeIconName = (name) => {
  if (typeof name !== "string") {
    return "";
  }

  const trimmed = name.trim();
  if (!trimmed) {
    return "";
  }

  if (ICONS[trimmed]) {
    return trimmed;
  }

  if (ICON_ALIASES[trimmed]) {
    return ICON_ALIASES[trimmed];
  }

  const kebabCase = trimmed
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[_\\s]+/g, "-")
    .toLowerCase();

  if (ICONS[kebabCase]) {
    return kebabCase;
  }

  if (ICON_ALIASES[kebabCase]) {
    return ICON_ALIASES[kebabCase];
  }

  return trimmed;
};

export const RIcon = forwardRef(({ name, size, color, strokeWidth, fill }, ref) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;
  const DEFAULT_ICON_SIZE = DS.ICON_SIZES?.[size] || size || 24;
  const DEFAULT_ICON_COLOR = colors?.[color] || color || colors.iconHigh;

  const normalizedName = normalizeIconName(name);

  // Standardized icon set: Lucide first (matches the reference thin-outline style).
  const LucideIcon = LUCIDE_ICONS[normalizedName] || LUCIDE_ICONS[name];
  if (LucideIcon) {
    return (
      <LucideIcon
        ref={ref}
        size={DEFAULT_ICON_SIZE}
        color={DEFAULT_ICON_COLOR}
        strokeWidth={typeof strokeWidth === "number" ? strokeWidth : DEFAULT_STROKE_WIDTH}
        {...(fill ? { fill: fill === true ? DEFAULT_ICON_COLOR : (colors?.[fill] || fill) } : null)}
      />
    );
  }

  // Legacy custom SVG registry fallback (any name not yet mapped to Lucide).
  const Icon = ICONS[normalizedName];
  if (!Icon) {
    if (__DEV__) {
      console.warn(`[RIcon] Unknown icon name: "${String(name)}"`);
    }
    const FallbackIcon = ICONS.dot || ICONS.close || null;
    if (!FallbackIcon) {
      return null;
    }
    return <FallbackIcon ref={ref} size={DEFAULT_ICON_SIZE} color={DEFAULT_ICON_COLOR} />;
  }
  return <Icon ref={ref} size={DEFAULT_ICON_SIZE} color={DEFAULT_ICON_COLOR} />;
});
