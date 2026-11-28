import type { PrivacyLevel } from "../config";
import type { Budget } from "../privacy/budget";
import type { Released } from "../privacy/release";

export interface SessionSettings {
  privacyLevel: PrivacyLevel;
  /** Minimum voters before a question can be approved. Never below CONFIG.minK. */
  k: number;
  /** For the n−1 / fake-device warning. Optional. */
  expectedClassSize: number | null;
  /** Share of voters that must agree for a question to reach the screen (one of CONFIG.gate.agreeShares). */
  agreeShare: number;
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
  budget: Budget;
  joined: JoinedState;
  /** Class Gate (F21): the question pool, the vote list and the approved questions. */
  gate: GateState;
}

/** A question the class can vote on. Only `bullets`: no token, no time of writing, no order (F4). */
export interface GateItem {
  id: string;
  bullets: string[];
  /** Share of voters that must agree. */
  tau: number;
  /** End of its voting window (ms). */
  endsAt: number | null;
}

/** What reaches the professor's screen: only approved items. */
export interface GateApproved {
  id: string;
  bullets: string[];
  /** "~60% agree" (F8 pipeline), or no number when too few voted. */
  percent: Released;
  at: number;
}

export interface GateState {
  windowStartedAt: number;
  windowIndex: number;
  /** TRUE number of questions waiting in the pool. Never in a view. */
  pooled: number;
  /** When the pool last started waiting (one time for the whole pool, never per question), for the timeout. Never in a view. */
  pooledSince: number | null;
  open: GateItem[];
  approved: GateApproved[];
  /** Current Sparse Vector run (its ε is already spent). Never in a view. */
  run: { rho: number; epsilon: number } | null;
  limitReached: boolean;
  ended: boolean;
}

/** Store keys. Everything about a session sits under `s:{id}` so Close & delete is one prefix. */
export const K = {
  session: (id: string) => `s:${id}`,
  tokens: (id: string) => `s:${id}:tok`,
  joinWindow: (id: string, w: number) => `s:${id}:jw:${w}`,
  rewrites: (id: string, tokenH: string) => `s:${id}:rw:${tokenH}`,
  aiCalls: (id: string) => `s:${id}:ai`,
  gatePool: (id: string) => `s:${id}:gate:pool`,
  gateVotes: (id: string, item: string) => `s:${id}:gate:votes:${item}`,
  gateAsks: (id: string, window: number) => `s:${id}:gate:asks:${window}`,
  joinCode: (code: string) => `jc:${code}`,
  powUsed: (h: string) => `pow:${h}`,
};
