/**
 * F14 safe breakdowns (§8.3). A group of the context question is shown only
 * if it passes k-anonymity (on its noisy size), distinct l-diversity and
 * t-closeness (Earth Mover's Distance on the ordered sentiment scale).
 * A failing group is merged with a neighbour, or hidden.
 */
import { CONFIG } from "../config";
import { fromNoisy, type Released } from "./release";

/** Ordered sentiment scale: concern < mixed < praise. */
export const SENTIMENTS = ["concern", "mixed", "praise"] as const;
export type Sentiment = (typeof SENTIMENTS)[number];
export type SentimentCounts = Record<Sentiment, number>;

export const emptyCounts = (): SentimentCounts => ({ concern: 0, mixed: 0, praise: 0 });
const total = (c: SentimentCounts) => c.concern + c.mixed + c.praise;
const dist = (c: SentimentCounts) => {
  const n = total(c);
  return SENTIMENTS.map((s) => (n ? c[s] / n : 0));
};

/** EMD between two distributions on an ordered scale with unit ground distance, normalised to [0, 1]. */
export function orderedEmd(p: number[], q: number[]): number {
  let carry = 0;
  let sum = 0;
  for (let i = 0; i < p.length - 1; i++) {
    carry += p[i] - q[i];
    sum += Math.abs(carry);
  }
  return sum / (p.length - 1);
}

export const distinctLevels = (c: SentimentCounts) => SENTIMENTS.filter((s) => c[s] > 0).length;

export interface GroupInput {
  labels: string[];
  counts: SentimentCounts;
}

export interface BreakdownGroup {
  label: string;
  size: Released;
  /** Share of each sentiment in percent, from noisy counts (post-processing). */
  shares: Record<Sentiment, number>;
}

export interface BreakdownView {
  question: string;
  groups: BreakdownGroup[];
  /** Number of original options that could not be shown safely. */
  hidden: boolean;
  fresh: boolean;
}

export interface BreakdownOptions {
  k?: number;
  l?: number;
  t?: number;
  /** Noise for one cell; injected so tests can make it exact. */
  noise: () => number;
}

function passes(g: GroupInput, overall: number[], noisySize: number, o: Required<Omit<BreakdownOptions, "noise">>): boolean {
  return total(g.counts) >= o.k && noisySize >= o.k && distinctLevels(g.counts) >= o.l && orderedEmd(dist(g.counts), overall) <= o.t;
}

/**
 * Decide what can be shown. k-anonymity needs a REAL anonymity set, so a
 * group must have at least k people (true count, like the k-threshold on
 * comments) and its displayed size must not be suppressed (noisy count, F8).
 * l-diversity and t-closeness are syntactic guarantees about the real group,
 * so they are checked on the true distribution too. The only thing the
 * decision reveals is "too small or too uniform".
 *
 * (Until the §13 evaluation, k was checked on the noisy size only, which let
 * about 4% of 2–3-person groups through when noise pushed them over k.)
 */
export function safeBreakdown(question: string, options: string[], perOption: SentimentCounts[], opts: BreakdownOptions): BreakdownView {
  const o = { k: opts.k ?? CONFIG.breakdown.k, l: opts.l ?? CONFIG.breakdown.l, t: opts.t ?? CONFIG.breakdown.t };
  const overallCounts = emptyCounts();
  for (const c of perOption) for (const s of SENTIMENTS) overallCounts[s] += c[s];
  const overall = dist(overallCounts);

  // Noise every original cell once; merged groups add noisy cells (post-processing).
  const noisyCells = perOption.map((c) => {
    const n = emptyCounts();
    for (const s of SENTIMENTS) n[s] = Math.max(0, c[s] + opts.noise());
    return n;
  });
  type Work = GroupInput & { noisy: SentimentCounts };
  let groups: Work[] = options.map((label, i) => ({ labels: [label], counts: { ...perOption[i] }, noisy: noisyCells[i] }));
  const ok = (g: Work) => passes(g, overall, total(g.noisy), o);

  let hidden = false;
  for (;;) {
    const bad = groups.findIndex((g) => !ok(g));
    if (bad === -1) break;
    if (groups.length <= 2) {
      // Merging would just give the whole class; hide what fails instead.
      hidden = true;
      groups = groups.filter(ok);
      // Showing all-but-one group would expose the hidden one by subtraction from the class totals.
      if (groups.length === 1) groups = [];
      break;
    }
    const left = bad > 0 ? groups[bad - 1] : null;
    const right = bad < groups.length - 1 ? groups[bad + 1] : null;
    const into = !left ? bad + 1 : !right ? bad - 1 : total(left.counts) <= total(right.counts) ? bad - 1 : bad + 1;
    const a = groups[Math.min(bad, into)];
    const b = groups[Math.max(bad, into)];
    const merged: Work = { labels: [...a.labels, ...b.labels], counts: emptyCounts(), noisy: emptyCounts() };
    for (const s of SENTIMENTS) {
      merged.counts[s] = a.counts[s] + b.counts[s];
      merged.noisy[s] = a.noisy[s] + b.noisy[s];
    }
    groups.splice(Math.min(bad, into), 2, merged);
  }

  return {
    question,
    hidden,
    fresh: true,
    groups: groups.map((g) => {
      const n = total(g.noisy) || 1;
      return {
        label: g.labels.join(" + "),
        size: fromNoisy(total(g.noisy), o.k),
        shares: Object.fromEntries(SENTIMENTS.map((s) => [s, Math.round((g.noisy[s] / n) * 100)])) as Record<Sentiment, number>,
      };
    }),
  };
}
