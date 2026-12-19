import { TYPOGRAPHY } from "./typography";

export const TEXT_PRESETS = {
  T1:      { ...TYPOGRAPHY.T1,        color: "textHigh" },
  T1_Lg:   { ...TYPOGRAPHY.T1_Large,  color: "textHigh" },
  T1_Large:{ ...TYPOGRAPHY.T1_Large,  color: "textHigh" },

  T2:      { ...TYPOGRAPHY.T2,        color: "textHigh" },

  T3:      { ...TYPOGRAPHY.T3,        color: "textHigh" },
  T3_M:    { ...TYPOGRAPHY.T3_Medium, color: "textHigh" },
  T3_Medium:{ ...TYPOGRAPHY.T3_Medium, color: "textHigh" },

  T4:      { ...TYPOGRAPHY.T4,        color: "textLow" },

  T5:      { ...TYPOGRAPHY.T5,        color: "textHigh" },

  T6:      { ...TYPOGRAPHY.T6,        color: "textHigh" },

  // Display moments (Bricolage Grotesque)
  Display:   { ...TYPOGRAPHY.Display,   color: "textHigh" },
  DisplayXL: { ...TYPOGRAPHY.DisplayXL, color: "textHigh" },
  Stat:      { ...TYPOGRAPHY.Stat,      color: "textHigh" },
};
