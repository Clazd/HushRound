/**
 * F21 Class Gate (docs/features/class-gate.md): anonymous questions the class
 * approves before the professor sees them. The session runs in ROUNDS that the
 * professor controls:
 *
 * - Collect: students ask. A question goes through the privacy check (rewrite,
 *   flags, insult filter) and, once approved by its author, into a pool as
 *   `{bullets}` only. Nothing is shown anywhere, and nobody (not even the
 *   professor) sees how many are waiting.
 * - Vote: the professor taps Start vote. Everything in the pool goes out as
 *   ONE batch in a secret random order (threshold mix, src/lib/mix/pool.ts):
 *   only if at least b = 3 are waiting, so a question never goes out alone.
 *   Every phone sees the same list and can Agree / Disagree / Skip, one vote
 *   per device, changeable. Questions asked during a vote wait for the next round.
 * - Results: when the vote time ends (or the professor taps End vote), each
 *   question is decided ONCE. A Sparse Vector run tests
 *   q = min(agree − τ·voters, voters − k) ≥ 0 (voters = agree + disagree), so
 *   both the "enough agree" and the "at least k voted" rules are inside one
 *   noisy test and the decision is ε-DP. Only approved items reach the
 *   professor's screen, as text only (no count, no percentage: every question
 *   shown there was approved, and a number would spend more ε). At most 3 per
 *   session.
 * - Forget: every other question is deleted with its votes; approved ones keep
 *   only text + released percent. Then the next round collects again.
 * - Stop questions: the professor can refuse new questions, so the next votes
 *   only finish the ones already waiting (still at least b per vote).
 */
import { CONFIG } from "../config";
import { randomId } from "../crypto/random";
import { selectBatch } from "../mix/pool";
import { remaining, trySpend } from "../privacy/budget";
import { secureShuffle } from "../privacy/shuffle";
import { aboveThreshold, startRun } from "../privacy/svt";
import type { PoolItem } from "../rewrite/types";
import { LockBusy, type Store, withLock } from "../store";
import { type GateApproved, type GateItem, type GateState, K, type SessionDoc } from "./model";

export class GateError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const exp = (doc: SessionDoc) => Math.floor(doc.expiresAt / 1000);

export function newGateState(): GateState {
  return {
    phase: "collect",
    round: 1,
    voteEndsAt: null,
    pooled: 0,
    open: [],
    approved: [],
    run: null,
    limitReached: false,
    askClosed: false,
    ended: false,
  };
}

/**
 * The approval query for one question. Sensitivity ≤ 1 under add/remove of one
 * device: agree − τ·voters changes by at most max(τ, 1 − τ) ≤ 1, voters − k by
 * at most 1, and the minimum of two such functions by at most 1.
 */
export function approvalQuery(agree: number, voters: number, tau: number, k: number = CONFIG.k): number {
  return Math.min(agree - tau * voters, voters - k);
}

export async function tally(store: Store, doc: SessionDoc, itemId: string): Promise<{ agree: number; voters: number }> {
  let agree = 0;
  let voters = 0;
  for (const v of await store.hvals(K.gateVotes(doc.id, itemId))) {
    if (v === "a") agree++;
    if (v === "a" || v === "d") voters++;
  }
  return { agree, voters };
}

let svtNoise: Parameters<typeof aboveThreshold>[3] | undefined;
/** Tests only: replace the SVT noise. */
export function setGateNoise(fn: ((scale: number) => number) | null) {
  svtNoise = fn ?? undefined;
}

/**
 * Reserve the next Sparse Vector run. Its ε is spent NOW (a run that never
 * says yes still used it). Refused when the next approval and its percent
 * would not fit, or the 5-approval limit is reached.
 */
function openRun(doc: SessionDoc): boolean {
  const g = doc.gate;
  if (g.approved.length >= CONFIG.gate.maxApprovals) return false;
  const eps = CONFIG.epsilon.gateDecision;
  if (remaining(doc.budget) + 1e-9 < eps) return false;
  trySpend(doc.budget, eps);
  g.run = startRun(eps, 1, svtNoise);
  return true;
}

async function approve(store: Store, doc: SessionDoc, item: GateItem, now: number) {
  const g = doc.gate;
  // Only the text and the time: no count or percentage leaves the vote.
  const a: GateApproved = { id: randomId(12), bullets: item.bullets, at: now };
  g.approved.push(a);
  g.run = null;
  // Its votes are deleted and it leaves the vote list.
  await store.del(K.gateVotes(doc.id, item.id));
  g.open = g.open.filter((q) => q.id !== item.id);
  if (g.approved.length >= CONFIG.gate.maxApprovals) g.limitReached = true;
}

/** The one decision for each item whose window just ended. */
async function decide(store: Store, doc: SessionDoc, items: GateItem[], now: number): Promise<void> {
  const g = doc.gate;
  for (const item of secureShuffle(items)) {
    if (g.limitReached) return;
    const counts = await tally(store, doc, item.id);
    if (!g.run && !openRun(doc)) {
      g.limitReached = true;
      return;
    }
    // No check on the true counts here: "at least k voted" is inside the noisy query.
    if (aboveThreshold(g.run!, approvalQuery(counts.agree, counts.voters, item.tau), 1, svtNoise)) await approve(store, doc, item, now);
  }
}

/** Share of voters that must agree: the host's choice, half by default. */
export function agreeShare(doc: SessionDoc): number {
  return doc.settings.agreeShare ?? CONFIG.gate.questionTau;
}

/** Is the current vote over (its time ran out)? */
export function gateDue(doc: SessionDoc, now: number): boolean {
  const g = doc.gate;
  return !g.ended && g.phase === "vote" && g.voteEndsAt !== null && now >= g.voteEndsAt;
}

/** Lazy transition (run under the session lock): a vote whose time ran out is decided. */
export async function advanceGate(store: Store, doc: SessionDoc, now: number): Promise<boolean> {
  if (!gateDue(doc, now)) return false;
  await finishVote(store, doc, now);
  return true;
}

/**
 * Professor: Start vote. The whole pool goes out as one batch in a secret
 * random order, if at least b questions are waiting. Refused otherwise, without
 * saying how many are waiting.
 */
export async function startVote(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const g = doc.gate;
  if (g.ended) throw new GateError("This session has ended", 409);
  if (g.limitReached) throw new GateError("The screen is full for this session. Start a new session for more.", 409);
  if (g.phase === "vote") throw new GateError("The class is already voting", 409);
  const entries = await store.hgetall(K.gatePool(doc.id));
  const fields = Object.keys(entries);
  const out = selectBatch(fields, CONFIG.gate.maxOpen);
  if (out.length === 0) {
    // Same information either way: fewer than b are waiting. Never how many.
    throw new GateError(
      g.askClosed
        ? `No vote: fewer than ${CONFIG.mix.b} questions are waiting, and they can't go out alone without pointing to who asked.`
        : `Not enough questions yet. A vote needs at least ${CONFIG.mix.b}, so nobody's question goes out alone.`,
      409,
    );
  }
  const tau = agreeShare(doc);
  const endsAt = now + CONFIG.gate.voteWindowSec * 1000;
  for (const f of out) {
    const item = JSON.parse(entries[f]) as PoolItem;
    g.open.push({ id: randomId(12), bullets: item.bullets, tau, endsAt });
  }
  await store.hdel(K.gatePool(doc.id), ...out);
  g.pooled = fields.length - out.length;
  g.phase = "vote";
  g.voteEndsAt = endsAt;
}

/** Professor: End vote now, instead of waiting for the time to run out. */
export async function endVote(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const g = doc.gate;
  if (g.ended || g.phase !== "vote") throw new GateError("There is no vote to end", 409);
  await finishVote(store, doc, now);
}

/** One decision per question; everything not approved is deleted, and the next round starts. */
async function finishVote(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const g = doc.gate;
  if (!g.limitReached) await decide(store, doc, g.open, now);
  // Not approved: the question and every vote on it are deleted, unseen by the professor.
  for (const q of g.open) await store.del(K.gateVotes(doc.id, q.id));
  g.open = [];
  g.phase = "collect";
  g.voteEndsAt = null;
  g.round++;
  // The screen is full: nothing new can be approved, so what is waiting is deleted too.
  if (g.limitReached) {
    await store.del(K.gatePool(doc.id));
    g.pooled = 0;
  }
}

/** Host ends the session: everything not approved is deleted. */
export async function endGate(store: Store, doc: SessionDoc): Promise<void> {
  const g = doc.gate;
  for (const q of g.open) await store.del(K.gateVotes(doc.id, q.id));
  await store.del(K.gatePool(doc.id));
  g.open = [];
  g.pooled = 0;
  g.phase = "collect";
  g.voteEndsAt = null;
  g.run = null;
  g.ended = true;
}

async function mutate<T>(store: Store, doc: SessionDoc, fn: (fresh: SessionDoc) => Promise<T>): Promise<T> {
  try {
    return await withLock(store, K.session(doc.id), async () => {
      const raw = await store.get(K.session(doc.id));
      if (!raw) throw new GateError("Session ended", 404);
      const fresh = JSON.parse(raw) as SessionDoc;
      if (fresh.gate.ended) throw new GateError("This session has ended", 409);
      const out = await fn(fresh);
      await store.set(K.session(doc.id), JSON.stringify(fresh), exp(fresh));
      return out;
    });
  } catch (err) {
    if (err instanceof LockBusy) throw new GateError("Busy, try again", 503);
    throw err;
  }
}

/** Put an approved, server-signed question into the pool: `{bullets}` only, under a random key. */
export async function ask(store: Store, doc: SessionDoc, tokenH: string, item: PoolItem): Promise<void> {
  await mutate(store, doc, async (fresh) => {
    const g = fresh.gate;
    if (g.limitReached) throw new GateError("The screen is full for this session. New questions need a new session.", 409);
    if (g.askClosed) throw new GateError(ASK_CLOSED, 409);
    const n = await store.incr(`${K.gateAsks(fresh.id, g.round)}:${tokenH}`, exp(fresh));
    if (n > CONFIG.gate.asksPerRound) throw new GateError("You can ask again in the next round.", 429);
    if (g.pooled >= CONFIG.gate.maxPooled) throw new GateError("Too many questions are waiting. Try again in the next round.", 429);
    // No time is stored with a question: only its text, under a random key.
    await store.hset(K.gatePool(fresh.id), randomId(16), JSON.stringify({ bullets: item.bullets, tag: item.tag }), exp(fresh));
    g.pooled++;
  });
}

export const ASK_CLOSED = "The professor has stopped new questions. You can still vote on the ones already asked.";

export type VoteCode = "a" | "d" | "s";

/** One vote per device per item, changeable while the item is open. Stored apart from the question text. */
export async function vote(store: Store, doc: SessionDoc, tokenH: string, itemId: unknown, v: unknown, now = Date.now()): Promise<void> {
  if (typeof itemId !== "string" || itemId.length !== 16 || (v !== "a" && v !== "d" && v !== "s")) throw new GateError("Malformed vote", 400);
  const fresh = doc;
  const item = fresh.gate.open.find((q) => q.id === itemId);
  const over = fresh.gate.voteEndsAt !== null && now >= fresh.gate.voteEndsAt;
  if (fresh.gate.ended || !item || over) throw new GateError("Voting on this question has closed", 409);
  await store.hset(K.gateVotes(fresh.id, itemId), tokenH, v, exp(fresh));
}

// ---------------------------------------------------------------- views

export interface StudentGateView {
  /** "collect": asking only; "vote": the class is voting on the list below. */
  phase: GateState["phase"];
  round: number;
  voteEndsAt: number | null;
  /** The same list for every phone: the questions of the current vote. */
  open: { id: string; bullets: string[]; endsAt: number | null }[];
  myVotes: Record<string, VoteCode>;
  /** What is on the big screen (the same for everyone). */
  approved: GateApproved[];
  /** Share of voters that must agree, for the explanation on the phone. */
  agreeShare: number;
  limitReached: boolean;
  /** No new questions: the ask box is replaced by a note. */
  askClosed: boolean;
  ended: boolean;
}

export async function studentGateView(store: Store, doc: SessionDoc, tokenH: string): Promise<StudentGateView> {
  const g = doc.gate;
  const myVotes: Record<string, VoteCode> = {};
  for (const q of g.open) {
    const v = await store.hget(K.gateVotes(doc.id, q.id), tokenH);
    if (v === "a" || v === "d" || v === "s") myVotes[q.id] = v;
  }
  return {
    phase: g.phase,
    round: g.round,
    voteEndsAt: g.voteEndsAt,
    open: g.open.map((q) => ({ id: q.id, bullets: q.bullets, endsAt: q.endsAt })),
    myVotes,
    approved: g.approved,
    agreeShare: agreeShare(doc),
    limitReached: g.limitReached,
    askClosed: g.askClosed === true,
    ended: g.ended,
  };
}

/** The professor's screen: approved items ONLY. Never open questions, never counts. */
export interface HostGateView {
  approved: GateApproved[];
  /**
   * The round, its phase and when the vote ends. Every phone already shows
   * these, so they reveal nothing new. Never how many questions are waiting.
   */
  phase: GateState["phase"];
  round: number;
  voteEndsAt: number | null;
  /** How long a vote lasts (seconds), for the countdown ring. */
  voteSec: number;
  agreeShare: number;
  maxApprovals: number;
  limitReached: boolean;
  askClosed: boolean;
  ended: boolean;
}

export function hostGateView(doc: SessionDoc): HostGateView {
  const g = doc.gate;
  return {
    approved: g.approved,
    phase: g.phase,
    round: g.round,
    voteEndsAt: g.voteEndsAt,
    voteSec: CONFIG.gate.voteWindowSec,
    agreeShare: agreeShare(doc),
    maxApprovals: CONFIG.gate.maxApprovals,
    limitReached: g.limitReached,
    askClosed: g.askClosed === true,
    ended: g.ended,
  };
}
