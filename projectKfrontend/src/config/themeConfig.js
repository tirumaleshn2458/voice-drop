import { getRuntimeValue } from './runtimeConfig';

const clamp = (value, min, max) => {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
};

const normalizeHex = (value, fallback) => {
  const raw = `${value || ''}`.trim();
  const base = raw.startsWith('#') ? raw.slice(1) : raw;
  if (!/^[a-fA-F0-9]{6}$/.test(base)) {
    return fallback;
  }
  return `#${base.toUpperCase()}`;
};

const hexToRgb = (hexValue) => {
  const hex = normalizeHex(hexValue, '#000000').slice(1);
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
};

const rgbToHex = ({ r, g, b }) => {
  const toChannel = (value) => {
    const channel = clamp(Math.round(value), 0, 255);
    return channel.toString(16).padStart(2, '0').toUpperCase();
  };

  return `#${toChannel(r)}${toChannel(g)}${toChannel(b)}`;
};

const mixHex = (firstHex, secondHex, weight = 0.5) => {
  const safeWeight = clamp(weight, 0, 1);
  const first = hexToRgb(firstHex);
  const second = hexToRgb(secondHex);

  return rgbToHex({
    r: first.r + (second.r - first.r) * safeWeight,
    g: first.g + (second.g - first.g) * safeWeight,
    b: first.b + (second.b - first.b) * safeWeight,
  });
};

const hexToRgba = (hexValue, alpha = 1) => {
  const rgb = hexToRgb(hexValue);
  const safeAlpha = clamp(alpha, 0, 1);
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${safeAlpha})`;
};

// Calm location-first palette. Mint is the single structural accent; coral is
// reserved for semantic live/liked/destructive states.
const ROOT_PRIMARY = normalizeHex(getRuntimeValue(['VOICE_DROP_PRIMARY_COLOR'], '#FF6B5A'), '#FF6B5A');
const ROOT_LIVE = normalizeHex(getRuntimeValue(['VOICE_DROP_LIVE_COLOR', 'VOICE_DROP_ACCENT_COLOR'], '#FF6B5A'), '#FF6B5A');

const buildPrimaryScale = (primary, darkAnchor, lightAnchor) => ({
  primary,
  primarySoft: hexToRgba(primary, 0.22),
  primaryMuted: mixHex(primary, darkAnchor, 0.58),
  primaryDark: mixHex(primary, '#050912', 0.56),
  primaryLight: mixHex(primary, lightAnchor, 0.32),
});

// Blue is the single structural accent in v2 — accent === primary (the drop-sheet
// waveform, markers and controls are all blue). Coral lives in the dedicated `live`
// tokens so it can never leak into a static/decorative surface.
const darkBrand = {
  ...buildPrimaryScale(ROOT_PRIMARY, '#0A0E1A', '#F2F5FA'),
  accent: ROOT_PRIMARY,
  accentSoft: hexToRgba(ROOT_PRIMARY, 0.2),
};

const LIGHT_PRIMARY = mixHex(ROOT_PRIMARY, '#0A2A55', 0.30); // deepen blue for AA on white
const lightBrand = {
  ...buildPrimaryScale(LIGHT_PRIMARY, '#14213B', '#FFFFFF'),
  accent: LIGHT_PRIMARY,
  accentSoft: hexToRgba(LIGHT_PRIMARY, 0.16),
};

const DARK_PALETTE = Object.freeze({
  ...darkBrand,
  background: '#080D12',
  surface: '#101720',
  surfaceElevated: '#151E28',
  surfaceMuted: '#1B2531',
  overlay: 'rgba(8, 13, 18, 0.88)',
  backdrop: 'rgba(4, 10, 15, 0.55)',

  textPrimary: '#F0F3F5',
  textSecondary: '#98A3AF',
  textMuted: '#66717F',
  textDisabled: '#46515E',
  textInverse: '#080D12',

  border: '#35414E',
  borderSoft: 'rgba(148, 163, 184, 0.18)',
  borderFocus: darkBrand.primary,

  // Live/active accent (coral) — real-time + celebratory states only.
  live: ROOT_LIVE,
  liveSoft: hexToRgba(ROOT_LIVE, 0.16),
  liveBorder: hexToRgba(ROOT_LIVE, 0.40),

  // Functional status signals. Positive/success is expressed in blue per the v2
  // reference (post-drop uses a blue check) — no green third-accent is introduced.
  success: darkBrand.primary,
  successSoft: hexToRgba(darkBrand.primary, 0.16),
  warning: '#FFB020',
  warningSoft: 'rgba(255, 176, 32, 0.14)',
  error: '#FF4D5E',
  errorSoft: 'rgba(255, 77, 94, 0.14)',
  info: darkBrand.primary,
  infoSoft: hexToRgba(darkBrand.primary, 0.14),

  pressed: hexToRgba(darkBrand.primary, 0.24),
  hover: hexToRgba(darkBrand.primary, 0.14),
  selected: darkBrand.primary,
  active: darkBrand.primary,
  inactive: '#66717F',
  disabled: '#46515E',

  mapRadius: darkBrand.primary,
  mapRadiusSoft: hexToRgba(darkBrand.primary, 0.20),
  audioWave: darkBrand.primary,
  audioWaveTrack: '#35414E',
  audioPulse: darkBrand.primary,
  dropMarker: darkBrand.primary,
  dropMarkerActive: '#7FBFFF',
  dropMarkerLive: ROOT_LIVE,
  listenActive: darkBrand.primary,
  recordActive: ROOT_LIVE,
  primaryPressed: '#63BFA9',
  mapControlSurface: 'rgba(8, 13, 18, 0.78)',
  elevatedSurfaceSecondary: '#1B2531',
});

// Light theme derived from the v2 reference: same blue/coral discipline, inverted
// neutrals. The reference itself is dark-only, so this is a faithful counterpart.
const LIGHT_LIVE = mixHex(ROOT_LIVE, '#B4321F', 0.20); // deepen coral for white bg
const LIGHT_PALETTE = Object.freeze({
  ...lightBrand,
  background: '#F4F6FB',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EAEEF6',
  overlay: 'rgba(16, 21, 38, 0.45)',
  backdrop: 'rgba(16, 21, 38, 0.28)',

  textPrimary: '#0F1526',
  textSecondary: '#3A455E',
  textMuted: '#66708A',
  textDisabled: '#A6AEC0',
  textInverse: '#FFFFFF',

  border: '#DDE3EC',
  borderSoft: 'rgba(15, 21, 38, 0.10)',
  borderFocus: lightBrand.primary,

  live: LIGHT_LIVE,
  liveSoft: hexToRgba(LIGHT_LIVE, 0.14),
  liveBorder: hexToRgba(LIGHT_LIVE, 0.40),

  success: lightBrand.primary,
  successSoft: hexToRgba(lightBrand.primary, 0.14),
  warning: '#C77F00',
  warningSoft: 'rgba(199, 127, 0, 0.14)',
  error: '#E5384A',
  errorSoft: 'rgba(229, 56, 74, 0.14)',
  info: lightBrand.primary,
  infoSoft: hexToRgba(lightBrand.primary, 0.14),

  pressed: hexToRgba(lightBrand.primary, 0.20),
  hover: hexToRgba(lightBrand.primary, 0.12),
  selected: lightBrand.primary,
  active: lightBrand.primary,
  inactive: '#66708A',
  disabled: '#A6AEC0',

  mapRadius: lightBrand.primary,
  mapRadiusSoft: hexToRgba(lightBrand.primary, 0.16),
  audioWave: lightBrand.primary,
  audioWaveTrack: '#DDE3EC',
  audioPulse: lightBrand.primary,
  dropMarker: lightBrand.primary,
  dropMarkerActive: mixHex(lightBrand.primary, '#FFFFFF', 0.30),
  dropMarkerLive: LIGHT_LIVE,
  listenActive: lightBrand.primary,
  recordActive: LIGHT_LIVE,
});

const buildLegacyCompatColors = (palette, isDarkMode) => ({
  ...palette,

  bgMain: palette.background,
  bgCard: palette.surface,
  bgContainer: palette.surfaceMuted,
  bgElevated: palette.surfaceElevated,
  bgInput: isDarkMode ? palette.surface : '#EDF2FF',
  bgMuted: palette.surfaceMuted,
  bgOverlay: palette.overlay,
  bgScrim: palette.backdrop,
  bgSecondary: palette.surfaceMuted,

  textHigh: palette.textPrimary,
  textMedium: palette.textSecondary,
  textLow: palette.textMuted,

  iconHigh: palette.textPrimary,
  iconMedium: palette.textSecondary,
  iconLow: palette.textMuted,

  primary: palette.primary,
  primaryFade: palette.primarySoft,
  secondary: palette.accent,
  secondaryFade: palette.accentSoft,
  highlight: palette.warning,
  like: palette.error,

  strokeLow: palette.borderSoft,
  strokeMed: palette.border,
  strokeHigh: mixHex(palette.border, '#FFFFFF', isDarkMode ? 0.18 : 0.08),
  strokeBorderLow: palette.borderSoft,
  strokeSecondary: palette.border,

  mainFade: palette.backdrop,
  shadow: isDarkMode ? 'rgba(7, 14, 30, 0.55)' : 'rgba(36, 57, 104, 0.14)',
  transparent: 'transparent',
  white: '#FFFFFF',
  black: '#000000',

  surfaceMain: palette.background,
  surfaceCard: palette.surface,
  surfacePanel: palette.surfaceMuted,
  surfaceOverlay: palette.overlay,
  surfaceModal: palette.surface,
  surfaceBottomSheet: palette.surface,
  surfaceInput: isDarkMode ? palette.surface : '#EEF2FF',
  surfaceInteractive: isDarkMode ? palette.surfaceMuted : '#EAF1FF',
  surfaceInteractiveMuted: isDarkMode ? palette.surfaceMuted : '#E3EAFB',
  surfaceMapControl: isDarkMode ? palette.surfaceMuted : '#EAF1FF',

  textTertiary: palette.textMuted,
  textDim: palette.textMuted,
  textAccent: palette.primary,
  textDestructive: palette.error,

  borderSubtle: palette.borderSoft,
  borderMedium: palette.border,
  borderStrong: mixHex(palette.border, '#FFFFFF', isDarkMode ? 0.18 : 0.08),
  borderAccent: palette.primary,
  divider: palette.borderSoft,
  focusBorder: palette.borderFocus,

  buttonPrimaryBg: palette.primary,
  buttonPrimaryText: palette.textInverse,
  buttonSecondaryBg: 'transparent',
  buttonSecondaryText: palette.textSecondary,
  buttonSecondaryBorder: palette.primary,
  buttonGhostText: palette.textSecondary,
  buttonDangerBg: 'transparent',
  buttonDangerText: palette.error,
  buttonDangerBorder: palette.error,
  buttonDisabledBg: isDarkMode ? palette.surfaceMuted : '#D4DDF3',
  buttonDisabledText: palette.textDisabled,

  statePressed: palette.pressed,
  stateActive: palette.active,
  stateSelected: palette.selected,
  stateInactive: palette.inactive,
  stateDisabled: palette.disabled,

  mapOverlayStroke: palette.mapRadius,
  mapOverlayFill: palette.mapRadiusSoft,
  mapMarker: palette.dropMarker,
  mapMarkerBorder: isDarkMode ? 'rgba(244, 248, 255, 0.85)' : 'rgba(255, 255, 255, 0.92)',
  mapInfoBannerBg: isDarkMode ? 'rgba(10, 14, 26, 0.85)' : 'rgba(255, 255, 255, 0.92)',
  mapInfoBannerText: palette.textPrimary,

  feedCardBg: palette.surface,
  badgeBg: palette.primary,
  badgeText: palette.textInverse,
  chipText: palette.textSecondary,
  chipBg: isDarkMode ? palette.surfaceMuted : '#EAF1FF',
  chipBorder: palette.border,

  strokeMedium: palette.border,
});

export const THEME_PALETTE_DARK = DARK_PALETTE;
export const THEME_PALETTE_LIGHT = LIGHT_PALETTE;

export const THEME_COLORS_DARK = Object.freeze(buildLegacyCompatColors(DARK_PALETTE, true));
export const THEME_COLORS_LIGHT = Object.freeze(buildLegacyCompatColors(LIGHT_PALETTE, false));

export const THEME_MODE_OPTIONS = Object.freeze(['system', 'dark', 'light']);
