/**
 * Sparse Vector Technique, AboveThreshold (Dwork & Roth, Alg. 1), for the
 * Class Gate approval test (F21, class-gate.md §4).
 *
 * A run draws one noisy threshold ρ = Lap(2Δ/ε). Each check answers
 * "q + Lap(4Δ/ε) ≥ ρ?". The run stops at its first "yes". However many "no"
 * answers come before, the whole run costs ε. So questions that never pass
 * cost (almost) nothing, and repeated checking can't wear the protection down.
 *
 * The answers are single bits that are never shown as numbers, so continuous
 * Laplace noise (from the crypto RNG) is used here; every NUMBER shown still
 * goes through the discrete F8 pipeline.
 */
import { randomUnitOpen } from "../crypto/random";

export function laplace(scale: number, unit: () => number = randomUnitOpen): number {
  const u = unit() - 0.5;
  return -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
}

export interface SvtRun {
  /** Noisy threshold. Server-side only; never in any view. */
  rho: number;
  epsilon: number;
}

export function startRun(epsilon: number, sensitivity = 1, noise = laplace): SvtRun {
  if (!(epsilon > 0)) throw new RangeError("epsilon must be > 0");
  return { rho: noise((2 * sensitivity) / epsilon), epsilon };
}

/** One AboveThreshold query against the threshold 0. */
export function aboveThreshold(run: SvtRun, q: number, sensitivity = 1, noise = laplace): boolean {
  return q + noise((4 * sensitivity) / run.epsilon) >= run.rho;
}
