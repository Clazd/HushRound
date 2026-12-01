/**
 * Per-session ε tracker (§8.5). Releases compose sequentially, so the
 * session's total privacy loss is the sum of what each release spent. There is
 * no cap: see CONFIG.epsilon for why. The total is shown to the host.
 */
export interface Budget {
  spent: number;
}

export function newBudget(): Budget {
  return { spent: 0 };
}

const round9 = (x: number) => Math.round(x * 1e9) / 1e9;

/** Record a release that cost `eps`. Mutates `budget`. */
export function spend(budget: Budget, eps: number): void {
  if (!(eps > 0)) throw new RangeError("epsilon must be > 0");
  budget.spent = round9(budget.spent + eps);
}
