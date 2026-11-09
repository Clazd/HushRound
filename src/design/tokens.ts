/**
 * Quiet Sky design tokens (§10.3). This file is the source of truth for the
 * colour values: `src/app/globals.css` must match it (checked by
 * tests/unit/contrast.test.ts), and every text pair listed in `CONTRAST_PAIRS`
 * is verified against WCAG 2.2 AA in the same test.
 */

export const NIGHT = {
  bg: "#0B1430",
  surface: "#16213F",
  "surface-raised": "#1F2C52",
  "border-subtle": "#2C3A63",
  "border-strong": "#6E7FB3",
  text: "#EEF1FA",
  "text-muted": "#A7B0CC",
  star: "#C9D3F2",
  accent: "#F5B544",
  "accent-pressed": "#E09E2C",
  "accent-text": "#F5B544",
  "on-accent": "#0B1430",
  "tag-praise": "#34C38F",
  "tag-concern": "#F06A6A",
  "tag-mixed": "#F5B544",
  "tag-confusion": "#7C8CFF",
  "tag-question": "#4FC3F7",
  "tag-suggestion": "#B892FF",
} as const;

export const DAY = {
  bg: "#F7F8FC",
  surface: "#FFFFFF",
  "surface-raised": "#EEF1FA",
  "border-subtle": "#D5DBEA",
  "border-strong": "#4A5578",
  text: "#0B1430",
  "text-muted": "#4A5578",
  star: "#8A97B8",
  accent: "#F5B544",
  "accent-pressed": "#E09E2C",
  "accent-text": "#9A5B00",
  "on-accent": "#0B1430",
  "tag-praise": "#17784F",
  "tag-concern": "#C23B3B",
  // Darkened from the plan's #9A6A00 / #0A7BB0: those reach 4.7:1 on white
  // but only ~4.4:1 on the Day page background (#F7F8FC), below AA.
  "tag-mixed": "#8A5F00",
  "tag-confusion": "#4A56D6",
  "tag-question": "#086E9C",
  "tag-suggestion": "#7A4DD8",
} as const;

export const SKY = {
  clear: { from: "#6EC6FF", to: "#FFE29A", text: "#0B1430" },
  cloudy: { from: "#8A97B8", to: "#D5DBEA", text: "#0B1430" },
  stormy: { from: "#2B3350", to: "#5A4E7C", text: "#EEF1FA" },
} as const;

export type ThemeName = "night" | "day";
export type TokenName = keyof typeof NIGHT;

type Pair = { theme: ThemeName | "sky"; fg: string; bg: string; min: number; label: string };

const TAGS = ["tag-praise", "tag-concern", "tag-mixed", "tag-confusion", "tag-question", "tag-suggestion"] as const;

function themePairs(theme: ThemeName): Pair[] {
  const t = theme === "night" ? NIGHT : DAY;
  const pairs: Pair[] = [];
  // Body text and muted text on every background they can sit on.
  for (const bg of ["bg", "surface", "surface-raised"] as const) {
    pairs.push({ theme, fg: t.text, bg: t[bg], min: 4.5, label: `text on ${bg}` });
    pairs.push({ theme, fg: t["text-muted"], bg: t[bg], min: 4.5, label: `text-muted on ${bg}` });
    pairs.push({ theme, fg: t["accent-text"], bg: t[bg], min: 4.5, label: `accent-text on ${bg}` });
    for (const tag of TAGS) {
      // Tag labels appear on page background and on cards.
      if (bg === "surface-raised" && theme === "night") continue; // tags never sit on inputs
      pairs.push({ theme, fg: t[tag], bg: t[bg], min: 4.5, label: `${tag} on ${bg}` });
    }
  }
  // Text on amber fills (buttons).
  pairs.push({ theme, fg: t["on-accent"], bg: t.accent, min: 4.5, label: "on-accent on accent" });
  pairs.push({ theme, fg: t["on-accent"], bg: t["accent-pressed"], min: 4.5, label: "on-accent on accent-pressed" });
  // Non-text UI: input outlines and focus rings need 3:1 (WCAG 1.4.11).
  pairs.push({ theme, fg: t["border-strong"], bg: t["surface-raised"], min: 3, label: "border-strong on surface-raised" });
  pairs.push({ theme, fg: t["border-strong"], bg: t.surface, min: 3, label: "border-strong on surface" });
  if (theme === "night") {
    pairs.push({ theme, fg: t.accent, bg: t.bg, min: 3, label: "focus ring (amber) on bg" });
    pairs.push({ theme, fg: t.accent, bg: t.surface, min: 3, label: "focus ring (amber) on surface" });
  }
  return pairs;
}

export const CONTRAST_PAIRS: Pair[] = [
  ...themePairs("night"),
  ...themePairs("day"),
  ...Object.entries(SKY).flatMap(([name, s]) => [
    { theme: "sky" as const, fg: s.text, bg: s.from, min: 4.5, label: `sky-${name} text on top` },
    { theme: "sky" as const, fg: s.text, bg: s.to, min: 4.5, label: `sky-${name} text on bottom` },
  ]),
];

/** WCAG 2.x relative luminance of a #RRGGBB colour. */
export function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = ch.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
