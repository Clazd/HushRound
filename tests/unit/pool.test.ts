import { describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import { selectBatch } from "@/lib/mix/pool";

const ids = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("threshold batch mix (one batch per round)", () => {
  it("nothing goes out below b; at b or more, the whole pool goes out", () => {
    expect(selectBatch(ids(CONFIG.mix.b - 1), 12)).toEqual([]);
    expect(selectBatch(ids(0), 12)).toEqual([]);
    expect(selectBatch(ids(CONFIG.mix.b), 12).sort()).toEqual(ids(CONFIG.mix.b));
    expect(selectBatch(ids(10), 12).sort((a, b) => a - b)).toEqual(ids(10));
  });

  it("the order is a secure random shuffle, not the order of writing (statistical)", () => {
    let firstStaysFirst = 0;
    const R = 600;
    for (let r = 0; r < R; r++) if (selectBatch(ids(5), 12)[0] === 0) firstStaysFirst++;
    // Uniform: 1/5 expected (≈120 of 600).
    expect(firstStaysFirst).toBeGreaterThan(80);
    expect(firstStaysFirst).toBeLessThan(160);
  });

  it("caps the batch at the room on the screen, but never below b", () => {
    expect(selectBatch(ids(20), 12)).toHaveLength(12);
    expect(selectBatch(ids(10), 1)).toHaveLength(CONFIG.mix.b);
  });
});
