import type { Budget } from "../privacy/budget";

export interface SessionSettings {
  /** Share of voters that must agree for a question to reach the screen (one of CONFIG.gate.agreeShares). */
  agreeShare: number;
  /** Questions on the screen per round (one of CONFIG.gate.perRoundChoices). */
  perRound?: number;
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
  /** The QR code is on the projector and new phones can join. The professor can close it. */
  joinOpen: boolean;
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
  at: number;
}

export interface GateState {
  /** "collect": questions wait in the pool; "vote": the class votes on one batch. The professor moves between them. */
  phase: "collect" | "vote";
  /** 1, 2, 3, ... Starts again at collect after every vote. */
  round: number;
  /** When the current vote ends (ms), while phase is "vote". */
  voteEndsAt: number | null;
  /** TRUE number of questions waiting in the pool. Never in a view. */
  pooled: number;
  /** The questions of the current vote. */
  open: GateItem[];
  /** What is on the big screen now: the questions the LAST vote approved. Cleared when the next vote starts. */
  approved: GateApproved[];
  /** Approvals so far in the whole session (each one spent ε). */
  approvals?: number;
  /** Approved, but no room on the screen this round: shown first in the next round's results. Never in a view. */
  queue?: GateApproved[];
  /** Current Sparse Vector run (its ε is already spent). Never in a view. */
  run: { rho: number; epsilon: number } | null;
  /** The professor stopped new questions: only the ones already waiting are voted on. */
  askClosed: boolean;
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
  gateAsks: (id: string, round: number) => `s:${id}:gate:asks:${round}`,
  joinCode: (code: string) => `jc:${code}`,
  powUsed: (h: string) => `pow:${h}`,
};
