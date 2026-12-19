import { THEME_COLORS_DARK, THEME_COLORS_LIGHT } from '../../config';

const normalizeHex = (value, fallback) => {
  const raw = `${value || ''}`.trim();
  const normalized = raw.startsWith('#') ? raw.slice(1) : raw;
  if (!/^[A-Fa-f0-9]{6}$/.test(normalized)) {
    return fallback;
  }
  return `#${normalized.toUpperCase()}`;
};

const hexToRgb = (value) => {
  const normalized = normalizeHex(value, '#000000').slice(1);
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
};

const toRgba = (value, alpha = 1) => {
  const rgb = hexToRgb(value);
  const safeAlpha = Math.max(0, Math.min(1, Number(alpha) || 0));
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${safeAlpha})`;
};

const mixHex = (base, target, weight = 0.5) => {
  const safeWeight = Math.max(0, Math.min(1, Number(weight) || 0));
  const first = hexToRgb(base);
  const second = hexToRgb(target);
  const toHex = (channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(first.r + (second.r - first.r) * safeWeight)}${toHex(first.g + (second.g - first.g) * safeWeight)}${toHex(first.b + (second.b - first.b) * safeWeight)}`;
};

const buildGradients = (colors, isDark = true) => {
  const primary = normalizeHex(colors?.primary, isDark ? '#78D6BE' : '#328F79');
  const accent = normalizeHex(colors?.accent, isDark ? '#78D6BE' : '#328F79');
  const background = normalizeHex(colors?.bgMain || colors?.background, isDark ? '#080D12' : '#F3F7F5');
  const surface = normalizeHex(colors?.bgCard || colors?.surface, isDark ? '#101720' : '#FFFFFF');
  const surfaceElevated = normalizeHex(colors?.surfaceElevated, isDark ? '#151E28' : '#FFFFFF');
  const brandStrong = mixHex(primary, accent, 0.36);
  const brandDeep = mixHex(primary, isDark ? '#0B201B' : '#174C3F', isDark ? 0.56 : 0.44);

  return {
    app: {
      screenBackground: [background, mixHex(background, isDark ? '#151E28' : '#E8F2EF', 0.22), background],
    },
    hero: {
      feed: [toRgba(primary, isDark ? 0.14 : 0.12), background, background, background],
      faceoff: [surface, surfaceElevated, surface],
      announcement: [brandStrong, accent, 'transparent'],
    },
    overlay: {
      mediaTop: [toRgba(background, isDark ? 0.78 : 0.58), toRgba(background, isDark ? 0.34 : 0.22), toRgba(background, 0)],
      mediaBottom: [toRgba(background, 0), toRgba(background, isDark ? 0.36 : 0.42), toRgba(background, isDark ? 0.84 : 0.74)],
      mediaVertical: [
        toRgba(background, isDark ? 0.82 : 0.76),
        toRgba(background, isDark ? 0.34 : 0.42),
        toRgba(background, isDark ? 0.0 : 0.1),
        toRgba(background, isDark ? 0.3 : 0.36),
        toRgba(background, isDark ? 0.84 : 0.74),
      ],
      mapEdgeHorizontal: [
        toRgba(background, isDark ? 0.72 : 0.66),
        toRgba(background, isDark ? 0.18 : 0.26),
        toRgba(background, 0.0),
        toRgba(background, isDark ? 0.18 : 0.26),
        toRgba(background, isDark ? 0.72 : 0.66),
      ],
      feedBottom: [toRgba(background, isDark ? 0.96 : 0.88), toRgba(background, isDark ? 0.68 : 0.58), toRgba(background, 0)],
      mapControl: [toRgba(primary, isDark ? 0.34 : 0.26), toRgba(surface, 0.95)],
      caption: [toRgba(background, isDark ? 0.8 : 0.92), toRgba(background, isDark ? 0.55 : 0.76), toRgba(background, isDark ? 0.28 : 0.42), toRgba(background, 0)],
    },
    cta: {
      primary: [primary, primary],
      mic: [mixHex(primary, '#FFFFFF', isDark ? 0.26 : 0.18), brandStrong, brandDeep],
      play: [primary, brandStrong],
      accent: [accent, brandStrong],
    },
    card: {
      score: [surface, surfaceElevated, surface],
    },
    semantic: {
      brandPrimary: [brandStrong, primary],
      brandAccent: [accent, brandStrong],
      faceoffHero: [surface, surfaceElevated, surface],
      mediaCaption: [toRgba(background, isDark ? 0.8 : 0.92), toRgba(background, isDark ? 0.55 : 0.76), toRgba(background, isDark ? 0.28 : 0.42), toRgba(background, 0)],
    },
  };
};

export const GRADIENTS_DARK = buildGradients(THEME_COLORS_DARK, true);
export const GRADIENTS_LIGHT = buildGradients(THEME_COLORS_LIGHT, false);
