export const buildSettingsTheme = (colors = {}) => {
  const iconColor = colors?.stateActive || colors?.primary || '#4DA6FF';

  return {
    screenBackground: colors?.bgMain || colors?.background || '#0A0E1A',
    cardBackground: colors?.surfaceCard || colors?.surface || '#0F1526',
    iconBubbleBackground: colors?.surfaceInteractiveMuted || colors?.surfaceMuted || '#1B2440',
    iconColor,
  };
};
