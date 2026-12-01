/**
 * How questions leave the pool, in the terms of lecture 13 (slide 26):
 * a threshold pool mix that the professor triggers once per round.
 *
 * - Threshold: nothing goes out unless at least b questions are waiting, so a
 *   question never goes out alone (anonymity set ≥ b, P(link) ≤ 1/b).
 * - Pool: each waiting question is kept back for the next vote with
 *   probability `keep` (but at least b still go out). A question in a vote may
 *   have been written in this round or an earlier one, so seeing who typed
 *   when no longer narrows it down to this round's writers.
 * - The output order is a secret random permutation (cryptographic shuffle).
 * - If more are waiting than the vote list can take, a random `room` of them
 *   go out and the rest wait for the next round.
 * - The threshold counts askers, not cards: a card that merges similar
 *   questions from 3 students counts as 3, since any of them could have asked it.
 */
import { CONFIG } from "../config";
import { randomInt, randomUnitOpen } from "../crypto/random";
import { secureShuffle } from "../privacy/shuffle";

export type PoolRandom = { int: (n: number) => number; unit: () => number };
const SECURE: PoolRandom = { int: randomInt, unit: randomUnitOpen };

/**
 * The questions of this round's vote, in random order; [] when fewer than b
 * askers are waiting. The rest stay in the pool. `keep` = 0 sends the whole
 * pool (used once new questions are stopped, so the last ones still get a
 * vote). `askers` says how many students a card stands for (1 by default).
 */
export function selectBatch<T>(
  waiting: readonly T[],
  room: number,
  keep: number = CONFIG.mix.keep,
  rand: PoolRandom = SECURE,
  askers: (t: T) => number = () => 1,
): T[] {
  const total = waiting.reduce((s, t) => s + askers(t), 0);
  if (total < CONFIG.mix.b) return [];
  let kept = 0;
  for (let i = 0; i < waiting.length; i++) if (rand.unit() < keep) kept++;
  // A uniform shuffle, then a prefix: a uniformly random subset, in a random order.
  const order = secureShuffle(waiting, rand.int);
  let send = Math.min(waiting.length - kept, Math.max(1, room));
  let out = order.slice(0, send).reduce((s, t) => s + askers(t), 0);
  // At least b askers always go out (room is never below b, so this stays within it).
  while (out < CONFIG.mix.b && send < order.length) out += askers(order[send++]);
  return order.slice(0, send);
}
