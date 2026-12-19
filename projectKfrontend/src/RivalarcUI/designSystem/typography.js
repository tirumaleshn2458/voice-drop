// Native-linked font instances (PostScript name == file base name == fontFamily).
// See assets/fonts + react-native.config.js. Reference these tokens only — never a
// raw font-family string outside the design system.
//
// Discipline (matches VoiceDrop v2 reference):
//   body    -> Space Grotesk        (all body/UI text)
//   display -> Bricolage Grotesque  (large display moments only: screen titles,
//                                     recording timer, stat numbers, milestone copy)
export const FONT_FAMILY = {
  body: {
    regular: "SpaceGrotesk-Regular",
    medium: "SpaceGrotesk-Medium",
    semibold: "SpaceGrotesk-SemiBold",
  },
  display: {
    regular: "BricolageGrotesque-Regular",
    medium: "BricolageGrotesque-Medium",
    semibold: "BricolageGrotesque-SemiBold",
    bold: "BricolageGrotesque-Bold",
  },
};

export const FONT_SIZES = {
  xs: 10,    // micro
  sm: 12,    // small
  md: 14,    // body
  lg: 18,    // section titles
  xl: 24,    // screen titles
  xxl: 28,   // large titles
};

export const FONT_WEIGHTS = {
  light: "300",
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
};

const normalizeWeight = (weight) => {
  if (typeof weight === "number") {
    return String(weight);
  }
  if (typeof weight !== "string") {
    return "400";
  }
  const named = {
    thin: "300",
    light: "300",
    normal: "400",
    regular: "400",
    medium: "500",
    semibold: "600",
    bold: "700",
    heavy: "700",
  };
  return named[weight.toLowerCase()] || weight;
};

// Space Grotesk ships 400/500/600 instances; Bricolage ships 400/500/600/700.
// Map any requested weight to the nearest available static instance so we never
// rely on the platform to synthesize a weight (which produces faux-bold on Android).
export const resolveFontFamily = (family = "body", weight = "400") => {
  const w = normalizeWeight(weight);
  if (family === "display") {
    if (w >= "700") return FONT_FAMILY.display.bold;
    if (w === "600") return FONT_FAMILY.display.semibold;
    if (w === "500") return FONT_FAMILY.display.medium;
    return FONT_FAMILY.display.regular;
  }
  // body (Space Grotesk) — 700 collapses to the heaviest available (600)
  if (w >= "600") return FONT_FAMILY.body.semibold;
  if (w === "500") return FONT_FAMILY.body.medium;
  return FONT_FAMILY.body.regular;
};

// family: "body" (Space Grotesk) | "display" (Bricolage Grotesque)
export const TYPOGRAPHY = {
  T1:        { size: 24, weight: "600", color: "textHigh", family: "display" }, // screen titles
  T1_Large:  { size: 28, weight: "600", color: "textHigh", family: "display" }, // large titles

  T2:        { size: 18, weight: "600", color: "textHigh", family: "body" },

  T3:        { size: 14, weight: "400", color: "textHigh", family: "body" },
  T3_Medium: { size: 14, weight: "500", color: "textHigh", family: "body" },

  T4:        { size: 12, weight: "400", color: "textLow", family: "body" },

  T5:        { size: 10, weight: "500", color: "textHigh", family: "body" },

  T6:        { size: 14, weight: "500", color: "textHigh", family: "body" },

  // Display-only moments (opt-in): recording timer, stat numbers, milestone copy.
  Display:   { size: 24, weight: "600", color: "textHigh", family: "display" },
  DisplayXL: { size: 68, weight: "600", color: "textHigh", family: "display" },
  Stat:      { size: 20, weight: "600", color: "textHigh", family: "display" },
};
