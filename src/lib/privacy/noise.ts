import { randomUnitOpen } from "../crypto/random";

/**
 * Discrete Laplace (two-sided geometric) noise with scale `sensitivity/epsilon`.
 * For integer-valued queries with L1 sensitivity Δ this gives ε-DP, and,
 * unlike floating-point Laplace, the output is an integer, so there are no
 * low-order float bits to leak (Mironov 2012). This is the "add noise, then
 * round" step of the F8 pipeline done in one exact step.
 */
export function discreteLaplace(epsilon: number, sensitivity = 1, unit: () => number = randomUnitOpen): number {
  if (!(epsilon > 0)) throw new RangeError("epsilon must be > 0");
  const alpha = Math.exp(-epsilon / sensitivity);
  const geometric = () => Math.floor(Math.log(unit()) / Math.log(alpha));
  return geometric() - geometric();
}

/** Variance of discreteLaplace(epsilon, sensitivity): 2α/(1-α)². */
export function discreteLaplaceVariance(epsilon: number, sensitivity = 1): number {
  const a = Math.exp(-epsilon / sensitivity);
  return (2 * a) / (1 - a) ** 2;
}
