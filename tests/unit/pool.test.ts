import { describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import { selectBatch } from "@/lib/mix/pool";
import { randomInt } from "@/lib/crypto/random";

const ids = (n: number) => Array.from({ length: n }, (_, i) => i);
const sorted = (a: number[]) => a.slice().sort((x, y) => x - y);
/** Keep-back draws that always (1 → never below p) or never (0) keep a question. */
const never = { int: randomInt, unit: () => 0.999 };
const always = { int: randomInt, unit: () => 0.001 };

describe("threshold pool mix (one batch per round)", () => {
  it("nothing goes out below b", () => {
    expect(selectBatch(ids(CONFIG.mix.b - 1), 12)).toEqual([]);
    expect(selectBatch(ids(0), 12)).toEqual([]);
  });

  it("with no keep-back, the whole pool goes out", () => {
    expect(sorted(selectBatch(ids(CONFIG.mix.b), 12, 0))).toEqual(ids(CONFIG.mix.b));
    expect(sorted(selectBatch(ids(10), 12, 0))).toEqual(ids(10));
    expect(sorted(selectBatch(ids(10), 12, 0.3, never))).toEqual(ids(10));
  });

  it("keeps questions back for the next vote, but never sends fewer than b", () => {
    expect(selectBatch(ids(10), 12, 0.3, always)).toHaveLength(CONFIG.mix.b);
    expect(selectBatch(ids(CONFIG.mix.b), 12, 0.3, always)).toHaveLength(CONFIG.mix.b);
  });

  it("which questions are kept is random, and about a share `keep` of them (statistical)", () => {
    const R = 2000;
    const n = 20;
    let sent = 0;
    let firstSent = 0;
    for (let r = 0; r < R; r++) {
      const out = selectBatch(ids(n), 100, CONFIG.mix.keep);
      sent += out.length;
      if (out.includes(0)) firstSent++;
    }
    expect(sent / (R * n)).toBeCloseTo(1 - CONFIG.mix.keep, 1);
    // The first question asked has no better or worse chance than any other.
    expect(firstSent / R).toBeCloseTo(1 - CONFIG.mix.keep, 1);
  });

  it("the order is a secure random shuffle, not the order of writing (statistical)", () => {
    let firstStaysFirst = 0;
    const R = 600;
    for (let r = 0; r < R; r++) if (selectBatch(ids(5), 12, 0)[0] === 0) firstStaysFirst++;
    // Uniform: 1/5 expected (≈120 of 600).
    expect(firstStaysFirst).toBeGreaterThan(80);
    expect(firstStaysFirst).toBeLessThan(160);
  });

  it("caps the batch at the room on the screen, but never below b", () => {
    expect(selectBatch(ids(20), 12, 0)).toHaveLength(12);
    expect(selectBatch(ids(10), 1, 0)).toHaveLength(CONFIG.mix.b);
  });
});
