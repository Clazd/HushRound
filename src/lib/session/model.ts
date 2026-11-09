import type { PrivacyLevel } from "../config";
import type { Budget } from "../privacy/budget";
import type { Released } from "../privacy/release";
import type { Weather } from "../privacy/weather";
import type { PoolItem, Tag } from "../rewrite/types";

export type Mode = "timed";

export interface SessionSettings {
  mode: Mode;
  prompt: string | null;
  timerSec: number;
  privacyLevel: PrivacyLevel;
  /** F6: never below CONFIG.minK. */
  k: number;
  /** For the n−1 / fake-device warning. Optional. */
  expectedClassSize: number | null;
}

/**
 * Round phases:
 * - writing: students write and check privacy; approved comments stay on the device.
 * - closing: the timer has ended; everyone taps "I'm done" (F3) and the final
 *   messages fill the pool.
 * - released: the pool was shuffled and released as one batch (F1).
 * - below_k: fewer than k comments; nothing revealed, everything deleted (F6).
 */
export type Phase = "writing" | "closing" | "released" | "below_k";

export interface RoundState {
  n: number;
  phase: Phase;
  /** Unix ms. While paused this is meaningless; see pausedRemainingMs. */
  writingEndsAt: number;
  closingEndsAt: number;
  pausedRemainingMs: number | null;
}

export interface JoinedState {
  /** Session-relative end (ms) of each closed window, and its noisy increment. */
  closed: number;
  noisyIncrements: number[];
}

/** Session document (§11 data model). No per-student data lives here. */
export interface SessionDoc {
  id: string;
  hostKeyHash: string;
  joinSeed: string;
  createdAt: number;
  expiresAt: number;
  settings: SessionSettings;
  round: RoundState;
  budget: Budget;
  joined: JoinedState;
}

export interface ReleasedAggregates {
  tags: Record<Tag, Released>;
  weather: Weather;
  headline: string;
  /** False when the ε cap was reached and numbers were frozen (§8.5). */
  fresh: boolean;
}

/** A released batch (F1): shuffled items, one release time, no per-item metadata. */
export interface Batch {
  round: number;
  items: PoolItem[];
  releasedAt: number;
  aggregates: ReleasedAggregates;
}

export interface RoundOutcome {
  round: number;
  outcome: "released" | "below_k";
}

/** Rate-limit counter (§11 RateCounter). Stored apart from content, keyed by token hash. */
export interface RateCounter {
  doneRound: number;
  rewriteRound: number;
  rewrites: number;
}

/** Store keys. Everything about a session sits under `s:{id}` so Close & delete is one prefix. */
export const K = {
  session: (id: string) => `s:${id}`,
  tokens: (id: string) => `s:${id}:tok`,
  joinWindow: (id: string, w: number) => `s:${id}:jw:${w}`,
  pool: (id: string, round: number) => `s:${id}:r:${round}:pool`,
  batch: (id: string, round: number) => `s:${id}:r:${round}:batch`,
  lastAggregates: (id: string) => `s:${id}:agg`,
  joinCode: (code: string) => `jc:${code}`,
  powUsed: (h: string) => `pow:${h}`,
};
