import { describe, expect, it } from "vitest";
import { secureShuffle } from "@/lib/privacy/shuffle";

/** Upper-tail critical values of χ² at p = 0.001. */
const CHI2_999: Record<number, number> = { 5: 20.52, 25: 52.62 };

describe("F1 shuffle: batch order is independent of submission order", () => {
  it("is a permutation", () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    expect(secureShuffle(items).sort((a, b) => a - b)).toEqual(items);
  });

  it("puts every submission in every position equally often (χ² test)", () => {
    const n = 6;
    const trials = 60000;
    // counts[item][position]
    const counts = Array.from({ length: n }, () => new Array(n).fill(0));
    const items = Array.from({ length: n }, (_, i) => i);
    for (let t = 0; t < trials; t++) {
      secureShuffle(items).forEach((item, pos) => counts[item][pos]++);
    }
    const expected = trials / n;
    // First submission and last submission: position must be uniform.
    for (const item of [0, n - 1]) {
      const chi2 = counts[item].reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
      expect(chi2).toBeLessThan(CHI2_999[n - 1]);
    }
    // Whole item × position table ((n-1)² degrees of freedom).
    const chi2All = counts.flat().reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
    expect(chi2All).toBeLessThan(CHI2_999[(n - 1) ** 2]);
  });

  it("does not depend on the input order (first-position frequencies match)", () => {
    const trials = 30000;
    const a = ["w", "x", "y", "z"];
    const b = ["z", "y", "x", "w"];
    const firstA: Record<string, number> = {};
    const firstB: Record<string, number> = {};
    for (let t = 0; t < trials; t++) {
      const sa = secureShuffle(a)[0];
      const sb = secureShuffle(b)[0];
      firstA[sa] = (firstA[sa] ?? 0) + 1;
      firstB[sb] = (firstB[sb] ?? 0) + 1;
    }
    for (const k of a) expect(Math.abs(firstA[k] - firstB[k]) / (trials / 4)).toBeLessThan(0.06);
  });
});
