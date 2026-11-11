import type { PrivacyLevel } from "../config";
import type { Budget } from "../privacy/budget";
import type { Released } from "../privacy/release";
import type { BreakdownView } from "../privacy/breakdown";
import type { Weather } from "../privacy/weather";
import type { PoolItem, Tag } from "../rewrite/types";

export type Mode = "timed" | "live" | "presentations" | "sealed";

/** How live taps are counted: one server with a pool mix (F15), two servers with additive shares (F18), or a yes/no alert only (F19). */
export type LiveTally = "single" | "two-server" | "alert";

export interface SessionSettings {
  mode: Mode;
  prompt: string | null;
  timerSec: number;
  privacyLevel: PrivacyLevel;
  /** F6: never below CONFIG.minK. */
  k: number;
  /** For the n−1 / fake-device warning. Optional. */
  expectedClassSize: number | null;
  /** F7: minimum Class Voice cluster size. */
  kc: number;
  /** F7: "auto" shows only the summary in classes under 15. */
  individualComments: "auto" | "always";
  /** F14: at most ONE opt-in context question per session, answered by tapping. */
  context: { question: string; options: string[] } | null;
  /** Live mode only (Phase 3 demos need Server B). */
  liveTally: LiveTally;
  /** F19: alert when at least this percent of reporting devices are lost. */
  alertPercent: number;
  /** F21: live mode with Class Gate (ask + vote) instead of the two tap buttons. */
  gate: boolean;
}

/**
 * Round phases:
 * - writing: students write and check privacy; approved comments stay on the device.
 * - closing: the timer has ended; everyone taps "I'm done" (F3) and the final
 *   messages fill the pool.
 * - released: the pool was shuffled and released as one batch (F1).
 * - below_k: fewer than k comments; nothing revealed, everything deleted (F6).
 * - sealed: (Sealed mode) collection has stopped; the results wait for two key shares (F16).
 */
export type Phase = "writing" | "closing" | "released" | "below_k" | "live" | "ended" | "sealed";

export interface RoundState {
  n: number;
  phase: Phase;
  /** Unix ms. While paused this is meaningless; see pausedRemainingMs. */
  writingEndsAt: number;
  closingEndsAt: number;
  pausedRemainingMs: number | null;
  /** Presentation rounds: who this round is for. */
  label: string | null;
  /** F13: co-sign window end (ms), and whether its counts were released. */
  cosignEndsAt: number | null;
  cosignReleased: boolean;
}

export interface LiveRelease {
  lost: Released;
  fast: Released;
  /** True when this window used local DP (F11). */
  ldp: boolean;
}

/** Live signals state (F10, F11, F15). `pool` and `reports` are true values and never leave the server. */
export interface LiveState {
  windowId: number;
  windowStartedAt: number;
  ldp: boolean;
  pool: { lost: number; fast: number };
  reports: { n: number; lost: number; fast: number };
  releases: LiveRelease[];
  /** No more updates: ended by the host, release cap reached, or ε used up. */
  ended: boolean;
  exhausted: boolean;
  /** F18/F19: Server B's public key, pinned at creation; null in pool mode. */
  serverBKey: string | null;
  /** F19: one yes/no answer per window ("Re-explain needed?"). */
  alerts: LiveAlert[];
  /** F18/F19: the window could not be counted (Server B unreachable). */
  failedWindows: number;
}

export interface LiveAlert {
  /** True when the noisy "I'm lost" count reached the threshold. Nothing else is revealed. */
  alert: boolean;
  percent: number;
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
  live: LiveState | null;
  /** F16/F17: Sealed mode only. */
  sealed: SealedState | null;
  /** F21: Class Gate only (absent on older documents). */
  gate?: GateState | null;
}

/** A question (or preset) the class can vote on. Only `bullets`: no token, no time of writing, no order (F4). */
export interface GateItem {
  id: string;
  bullets: string[];
  preset: boolean;
  /** Share of voters that must agree. */
  tau: number;
  /** End of its voting window (ms); null for presets (always open). */
  endsAt: number | null;
}

/** What reaches the professor's screen: only approved items. */
export interface GateApproved {
  id: string;
  bullets: string[];
  preset: boolean;
  /** "~60% agree" (F8 pipeline), or no number when too few voted. */
  percent: Released;
  at: number;
}

export interface GateState {
  windowStartedAt: number;
  windowIndex: number;
  /** TRUE number of questions waiting in the pool. Never in a view. */
  pooled: number;
  open: GateItem[];
  approved: GateApproved[];
  /** Current Sparse Vector run (its ε is already spent). Never in a view. */
  run: { rho: number; epsilon: number } | null;
  presetResetAt: number;
  limitReached: boolean;
  ended: boolean;
}

/**
 * Sealed session (F16 + F17). The server holds only public keys, ciphertexts
 * and its own key share. Its share sits under a separate store key and is
 * never part of any view until the unseal date.
 */
export interface SealedState {
  /** "Grades published" date (ms): the server share is released from then on. */
  unsealAfter: number;
  /** X25519 public key derived from K; students encrypt comments to it. */
  commentPub: string;
  /** Ed25519 key the server signs approved comments with (verified by the opener). */
  signPub: string;
  /** F17 Paillier public key (hex). The private key is inside `keyBox`, sealed under K. */
  paillier: { n: string; g: string };
  /** AES-GCM box under K: proves the shares rebuild K, and holds the Paillier private key. */
  keyBox: string;
  collecting: boolean;
  closedAt: number | null;
  openedAt: number | null;
  /** F17 running homomorphic sum: [count, criterion 1..4]. Individual ratings are never stored. */
  tally: string[];
  /** Noisy encrypted totals, fixed at close (encrypted DP noise added). Null if the budget was used up. */
  totals: string[] | null;
}

export interface ReleasedAggregates {
  tags: Record<Tag, Released>;
  weather: Weather;
  headline: string;
  /** Show the weather only when there were enough comments for a real class mood. */
  mood: boolean;
  /** False when the ε cap was reached and numbers were frozen (§8.5). */
  fresh: boolean;
}

/** A released batch (F1): shuffled items, one release time, no per-item metadata. */
export interface VoiceStatement {
  statement: string;
  tag: Tag;
  count: Released;
}

export interface Batch {
  round: number;
  /** F7 Class Voice: one statement per cluster of at least k_c comments. */
  voice: VoiceStatement[];
  /** "Other comments": not in any cluster. Empty in summary-only mode. */
  items: PoolItem[];
  summaryOnly: boolean;
  /** F13 co-sign counts, one per voice statement; null until the co-sign window has closed. */
  cosign: Released[] | null;
  /** F14 safe breakdown, when a context question is on. */
  breakdown: BreakdownView | null;
  releasedAt: number;
  aggregates: ReleasedAggregates;
}

/** F12: what one presenter gets, through a one-time link. */
export interface PresenterReport {
  round: number;
  label: string | null;
  averages: Record<string, Released> | null;
  /** True when the session's privacy budget had run out, so no averages were released. */
  averagesFrozen: boolean;
  comments: PoolItem[] | null;
  k: number;
  /** Averages need at least this many raters. */
  minRaters: number;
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
  ratings: (id: string, round: number) => `s:${id}:r:${round}:ratings`,
  cosign: (id: string, round: number) => `s:${id}:r:${round}:cosign`,
  report: (id: string, round: number) => `s:${id}:r:${round}:report`,
  done: (id: string, round: number) => `s:${id}:r:${round}:done`,
  liveTapped: (id: string, window: number) => `s:${id}:live:${window}`,
  aiCalls: (id: string) => `s:${id}:ai`,
  lastAggregates: (id: string) => `s:${id}:agg`,
  sealedBlobs: (id: string) => `s:${id}:sealed:blobs`,
  sealedShare: (id: string) => `s:${id}:sealed:share`,
  liveShares: (id: string, window: number) => `s:${id}:live:${window}:shares`,
  gatePool: (id: string) => `s:${id}:gate:pool`,
  gateVotes: (id: string, item: string) => `s:${id}:gate:votes:${item}`,
  gateAsks: (id: string, window: number) => `s:${id}:gate:asks:${window}`,
  joinCode: (code: string) => `jc:${code}`,
  powUsed: (h: string) => `pow:${h}`,
};
