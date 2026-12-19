import React from "react";
import { ActivityIndicator } from "react-native";
import { RTouch } from "./RTouch";
import { RView } from "./RView";
import { RText } from "./RText";
import { DS } from "../designSystem";
import { useTheme } from "../../customStyles/main";

export const RButton = ({
  title = "",
  type = "primary", // primary | secondary | ghost | danger
  size = "md", // sm | md | lg
  radius = "md", // xs | sm | md | lg | full
  leftIcon: LeftIcon = null,
  rightIcon: RightIcon = null,
  iconColor = "iconHigh",
  loading = false,
  disabled = false,
  fullWidth = false,
  onPress = () => {},
  enableSpring = false,
  style,
  textType = "T3_M",
  flex1,
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;

  const SIZE_MAP = {
    sm: { py: DS.SPACING.xs, px: DS.SPACING.md, icon: DS.ICON_SIZES.sm },
    md: { py: DS.SPACING.sm, px: DS.SPACING.lg, icon: DS.ICON_SIZES.md },
    lg: { py: DS.SPACING.lg, px: DS.SPACING.xl, icon: DS.ICON_SIZES.lg },
  };

  const S = SIZE_MAP[size] || SIZE_MAP.md;

  const VARIANTS = {
    primary: {
      bg: colors.buttonPrimaryBg || colors.primary,
      text: colors.buttonPrimaryText || colors.textHigh,
      border: "transparent",
    },
    secondary: {
      bg: colors.buttonSecondaryBg || "transparent",
      text: colors.buttonSecondaryText || colors.textMedium || colors.textHigh,
      border: colors.buttonSecondaryBorder || colors.strokeMed,
    },
    ghost: {
      bg: "transparent",
      text: colors.buttonGhostText || colors.textMedium || colors.textHigh,
      border: "transparent",
    },
    danger: {
      bg: colors.buttonDangerBg || "transparent",
      text: colors.buttonDangerText || colors.error,
      border: colors.buttonDangerBorder || colors.error,
    },
  };

  const variant = VARIANTS[type] || VARIANTS.primary;
  const isDisabled = disabled || loading;
  const resolvedVariant = isDisabled
    ? {
        ...variant,
        bg: colors.buttonDisabledBg || variant.bg,
        text: colors.buttonDisabledText || variant.text,
        border:
          variant.border === "transparent"
            ? "transparent"
            : colors.buttonDisabledText || variant.border,
      }
    : variant;

  return (
    <RTouch
      disabled={isDisabled}
      onPress={onPress}
      enableSpring={enableSpring}
      flex1={flex1}
      w={fullWidth ? "100%" : undefined}
      opacity={isDisabled ? 0.85 : 1}
    >
      <RView
        row
        itemsCenter
        justifyCenter
        gap="sm"
        radius={radius}
        style={style}
        py={S.py}
        px={S.px}
        bw={resolvedVariant.border === "transparent" ? 0 : DS.BORDERS.thin}
        bc={resolvedVariant.border}
        bg={resolvedVariant.bg}
      >
        {LeftIcon && !loading ? (
          <LeftIcon
            color={iconColor === "inherit" ? resolvedVariant.text : colors[iconColor] || iconColor}
            size={S.icon}
          />
        ) : null}

        {loading ? (
          <ActivityIndicator color={resolvedVariant.text} size="small" />
        ) : title !== "" ? (
          <RText type={textType} color={resolvedVariant.text}>
            {title}
          </RText>
        ) : null}

        {RightIcon && !loading ? (
          <RightIcon
            color={iconColor === "inherit" ? resolvedVariant.text : colors[iconColor] || iconColor}
            size={S.icon}
          />
        ) : null}
      </RView>
    </RTouch>
  );
};
