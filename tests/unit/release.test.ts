import { describe, expect, it } from "vitest";
import { newBudget, remaining, trySpend } from "@/lib/privacy/budget";
import { discreteLaplace, discreteLaplaceVariance } from "@/lib/privacy/noise";
import { fromNoisy, isReleased, releaseCount, releaseHistogram, SUPPRESSED_LABEL } from "@/lib/privacy/release";
import { weatherFromNoisy } from "@/lib/privacy/weather";

describe("discrete Laplace noise", () => {
  it("is integer, centred on 0, with the expected variance", () => {
    const eps = 0.5;
    const n = 40000;
    let sum = 0;
    let sq = 0;
    for (let i = 0; i < n; i++) {
      const x = discreteLaplace(eps);
      expect(Number.isInteger(x)).toBe(true);
      sum += x;
      sq += x * x;
    }
    const mean = sum / n;
    const variance = sq / n - mean * mean;
    const expected = discreteLaplaceVariance(eps);
    expect(Math.abs(mean)).toBeLessThan(0.15);
    expect(variance / expected).toBeGreaterThan(0.9);
    expect(variance / expected).toBeLessThan(1.1);
  });

  it("satisfies the ε-DP likelihood ratio between neighbouring counts", () => {
    // P[M(c)=v] / P[M(c+1)=v] must be ≤ e^ε for every v.
    const eps = 1;
    const a = Math.exp(-eps);
    const p = (z: number) => ((1 - a) / (1 + a)) * a ** Math.abs(z);
    for (let v = -20; v <= 20; v++) {
      expect(p(v - 10) / p(v - 11)).toBeLessThanOrEqual(Math.exp(eps) + 1e-12);
      expect(p(v - 11) / p(v - 10)).toBeLessThanOrEqual(Math.exp(eps) + 1e-12);
    }
  });
});

describe("F8 release pipeline", () => {
  it("adds noise, rounds, and shows ~N", () => {
    const r = releaseCount(20, { epsilon: 1, k: 5, noise: () => 3 });
    expect(r.noisy).toBe(23);
    expect(r.released).toEqual({ released: true, display: "~23", value: 23 });
    expect(isReleased(r.released)).toBe(true);
  });

  it("suppresses on the NOISY value, not the true one", () => {
    // True value 6 ≥ k, but noisy 4 < k: suppressed.
    expect(releaseCount(6, { epsilon: 1, k: 5, noise: () => -2 }).released.value).toBeNull();
    // True value 3 < k, but noisy 5 ≥ k: shown (post-processing only).
    const shown = releaseCount(3, { epsilon: 1, k: 5, noise: () => 2 }).released;
    expect(shown.display).toBe("~5");
    expect(fromNoisy(2, 5).display).toBe(SUPPRESSED_LABEL);
  });

  it("never shows a negative count", () => {
    expect(releaseCount(0, { epsilon: 1, k: 0, noise: () => -7 }).noisy).toBe(0);
  });

  it("releases a histogram with independent noise per bin", () => {
    const h = releaseHistogram({ a: 10, b: 0 }, { epsilon: 0.5, k: 3 });
    expect(isReleased(h.a.released)).toBe(true);
    expect(isReleased(h.b.released)).toBe(true);
  });

  it("isReleased rejects raw numbers and look-alikes", () => {
    expect(isReleased(5)).toBe(false);
    expect(isReleased({ display: "~5", value: 5 })).toBe(false);
    expect(isReleased({ released: true, display: "~5", value: 5, raw: 4 })).toBe(false);
  });
});

describe("ε budget", () => {
  it("enforces the hard cap", () => {
    const b = newBudget("standard");
    expect(b.cap).toBe(5);
    let ok = 0;
    while (trySpend(b, 0.5)) ok++;
    expect(ok).toBe(10);
    expect(remaining(b)).toBe(0);
    expect(trySpend(b, 0.01)).toBe(false);
  });

  it("High privacy halves the budget", () => {
    expect(newBudget("high").cap).toBe(2.5);
  });
});

describe("weather (post-processing)", () => {
  it("maps noisy sentiment to clear / cloudy / stormy", () => {
    expect(weatherFromNoisy({ praise: 12, mixed: 1, concern: 1 }, 5).weather).toBe("clear");
    expect(weatherFromNoisy({ praise: 1, mixed: 2, concern: 10 }, 5).weather).toBe("stormy");
    expect(weatherFromNoisy({ praise: 5, mixed: 3, concern: 5 }, 5).weather).toBe("cloudy");
    expect(weatherFromNoisy({ praise: 1, mixed: 0, concern: 1 }, 5).weather).toBe("cloudy");
  });
});
