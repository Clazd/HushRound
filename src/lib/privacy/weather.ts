import type { Tag } from "../rewrite/types";

export type Weather = "clear" | "cloudy" | "stormy";

export interface WeatherReport {
  weather: Weather;
  headline: string;
  /** False when there are too few praise/concern comments for a class mood: then no weather is shown at all. */
  mood: boolean;
}

/**
 * F9 "classroom weather". Computed only from NOISY tag counts, so it is
 * post-processing of a DP release and costs no extra ε. Only Praise, Concern
 * and Mixed feed it; Questions and Confusion carry no satisfaction colour.
 */
export function weatherFromNoisy(noisy: Pick<Record<Tag, number>, "praise" | "mixed" | "concern">, k: number): WeatherReport {
  const p = Math.max(0, noisy.praise);
  const m = Math.max(0, noisy.mixed);
  const c = Math.max(0, noisy.concern);
  const total = p + m + c;
  if (total < k) return { weather: "cloudy", headline: "Too few comments for a class mood", mood: false };
  const positive = (p + 0.5 * m) / total;
  const negative = (c + 0.5 * m) / total;
  if (positive >= 0.65 && c / total <= 0.25) {
    return { weather: "clear", headline: c / total > 0.1 ? "Mostly clear, with a few clouds" : "Clear skies", mood: true };
  }
  if (negative >= 0.6) return { weather: "stormy", headline: "Stormy: the class has real concerns", mood: true };
  return { weather: "cloudy", headline: "Partly cloudy: a mix of praise and concern", mood: true };
}
