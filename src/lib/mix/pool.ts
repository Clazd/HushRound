/**
 * How questions leave the pool, in the terms of lecture 13 (slide 26):
 * a threshold (batch) mix that the professor triggers once per round.
 *
 * - Batch: everything waiting goes out together when the professor starts the
 *   vote, so the time a question was sent (anywhere in the round) tells
 *   nothing about it.
 * - Threshold: only if at least b questions are waiting, so a question never
 *   goes out alone (anonymity set ≥ b, P(link) ≤ 1/b).
 * - The output order is a secret random permutation (cryptographic shuffle).
 * - If more are waiting than the vote list can take, a random `room` of them
 *   go out and the rest wait for the next round.
 */
import { CONFIG } from "../config";
import { randomInt } from "../crypto/random";
import { secureShuffle } from "../privacy/shuffle";

/** The questions of this round's vote, in random order; [] when fewer than b are waiting. */
export function selectBatch<T>(waiting: readonly T[], room: number, int: (n: number) => number = randomInt): T[] {
  if (waiting.length < CONFIG.mix.b) return [];
  return secureShuffle(waiting, int).slice(0, Math.max(CONFIG.mix.b, room));
}
