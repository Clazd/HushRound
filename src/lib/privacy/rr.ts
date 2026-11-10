/**
 * F11 local DP: randomized response. Runs ON THE PHONE before anything is
 * sent, so the server never learns a true answer.
 */
import { randomUnitOpen } from "../crypto/random";

/** Probability of reporting the truth: p = e^ε / (1 + e^ε). */
export const rrTruthProbability = (epsilon: number) => Math.exp(epsilon) / (1 + Math.exp(epsilon));

export function randomizedResponse(truth: boolean, epsilon: number, unit: () => number = randomUnitOpen): boolean {
  return unit() < rrTruthProbability(epsilon) ? truth : !truth;
}

/** Unbiased estimate of the true proportion: π̂ = (λ̂ − (1 − p)) / (2p − 1). */
export function rrEstimate(reportedYes: number, n: number, epsilon: number): number {
  if (n <= 0) return 0;
  const p = rrTruthProbability(epsilon);
  return (reportedYes / n - (1 - p)) / (2 * p - 1);
}

/** Standard error of π̂ at its worst case (λ = 0.5). */
export function rrStandardError(n: number, epsilon: number): number {
  return 0.5 / Math.sqrt(n) / (2 * rrTruthProbability(epsilon) - 1);
}
