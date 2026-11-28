/**
 * F8: the ONE release pipeline for every number shown (§8.4).
 *
 *   true value → DP noise (§8.5) → round → suppress if noisy value < k → "~N"
 *
 * Components that display numbers accept only `Released` values, and API
 * responses only ever carry `Released` objects, so a raw count cannot reach
 * the UI by accident (checked by tests/unit/release.test.ts).
 */
import { discreteLaplace } from "./noise";

export interface Released {
  /** Brand: only produced by this module. */
  readonly released: true;
  /** What the UI prints, e.g. "~23" or "few". */
  readonly display: string;
  /** Noisy, rounded value, or null when suppressed. Already DP-protected. */
  readonly value: number | null;
}

export const SUPPRESSED_LABEL = "few";

export interface ReleaseOptions {
  epsilon: number;
  sensitivity?: number;
  /** Suppression threshold applied to the NOISY value. */
  k: number;
  /** Injectable noise source (tests). */
  noise?: (epsilon: number, sensitivity: number) => number;
}

/** Internal result: the noisy value is kept so post-processing can use it. */
export interface NoisyCount {
  noisy: number;
  released: Released;
}

export function releaseCount(trueValue: number, opts: ReleaseOptions): NoisyCount {
  const sensitivity = opts.sensitivity ?? 1;
  const noise = opts.noise ?? discreteLaplace;
  const noisy = Math.max(0, Math.round(trueValue + noise(opts.epsilon, sensitivity)));
  return { noisy, released: fromNoisy(noisy, opts.k) };
}

/**
 * Post-processing of an already-noisy value (e.g. a sum of noisy window
 * increments). Costs no extra privacy. Suppression uses the noisy value,
 * never the true one: deciding on the true count would itself leak.
 */
export function fromNoisy(noisy: number, k: number): Released {
  const v = Math.max(0, Math.round(noisy));
  if (v < k) return Object.freeze({ released: true as const, display: SUPPRESSED_LABEL, value: null });
  return Object.freeze({ released: true as const, display: `~${v}`, value: v });
}

export function isReleased(x: unknown): x is Released {
  return (
    typeof x === "object" &&
    x !== null &&
    (x as Released).released === true &&
    typeof (x as Released).display === "string" &&
    ((x as Released).value === null || typeof (x as Released).value === "number") &&
    Object.keys(x).length === 3
  );
}

/**
 * F21: "~60% agree" for an approved Class Gate question. Agree and voter
 * counts each get half of ε (sensitivity 1 each); the ratio is
 * post-processing, rounded to 5 %. If the noisy voter count is below k, no
 * number is shown (value null, empty display): the question is still approved.
 */
export function releasePercent(agree: number, voters: number, epsilon: number, k: number, noise = discreteLaplace): Released {
  const a = Math.max(0, agree + noise(epsilon / 2, 1));
  const v = voters + noise(epsilon / 2, 1);
  if (v < k) return Object.freeze({ released: true as const, display: "", value: null });
  const p = Math.min(100, Math.max(0, Math.round((100 * a) / v / 5) * 5));
  return Object.freeze({ released: true as const, display: `~${p}%`, value: p });
}
