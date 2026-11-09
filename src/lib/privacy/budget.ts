import { CONFIG, epsilonScale, type PrivacyLevel } from "../config";

/**
 * Per-session ε tracker (§8.5 budget). Releases compose sequentially, so the
 * session total is the sum of what each release spent. Once the cap would be
 * exceeded, nothing new is released: numbers stay frozen at their last value.
 */
export interface Budget {
  spent: number;
  cap: number;
}

export function newBudget(level: PrivacyLevel): Budget {
  return { spent: 0, cap: CONFIG.epsilon.cap * epsilonScale(level) };
}

export function scaledEpsilon(base: number, level: PrivacyLevel): number {
  return base * epsilonScale(level);
}

const round9 = (x: number) => Math.round(x * 1e9) / 1e9;

/** Spend `eps` if it fits under the cap. Mutates `budget`. */
export function trySpend(budget: Budget, eps: number): boolean {
  if (!(eps > 0)) throw new RangeError("epsilon must be > 0");
  const next = round9(budget.spent + eps);
  if (next > budget.cap + 1e-9) return false;
  budget.spent = next;
  return true;
}

export function remaining(budget: Budget): number {
  return Math.max(0, round9(budget.cap - budget.spent));
}
