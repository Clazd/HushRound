/**
 * F21 Class Gate (docs/features/class-gate.md): anonymous questions the class
 * approves before the professor sees them.
 *
 * - Ask: the question goes through the privacy check (rewrite, flags, insult
 *   filter) and, once approved by its author, into a pool as `{bullets}` only.
 * - Mix: a threshold-or-timeout pool mix. Questions are released to the
 *   CLASS in batches of at least 3, at most once per window, with a random
 *   part kept back. If fewer than 3 are waiting, they still go out once the
 *   pool has waited CONFIG.gate.maxWaitSec, so a lone question in a quiet
 *   class is never stuck (its anonymity set is then everyone who could have
 *   been typing during that wait).
 * - Vote: every phone sees the same list of released questions and
 *   can Agree / Disagree / Skip, one vote per device, changeable.
 * - Approve: each question is decided ONCE, when its 3-minute voting window
 *   ends. (Preset questions like "too fast" were removed by the owner: too
 *   general to act on.) A Sparse
 *   Vector run tests "agree − τ·voters ≥ 0" (voters = agree + disagree,
 *   owner's decision 1) if at least k voted. One decision per item means a
 *   failing question can't be pushed through by checking it again and again. Only approved items reach the professor's screen, with a
 *   noisy "~N% agree". At most 5 per session (owner's decision 5); classes
 *   under 60 spend twice as much per decision (owner's decision 6).
 * - Forget: a question that isn't approved within its window is deleted with
 *   its votes; approved ones keep only text + released percent.
 */
import { CONFIG } from "../config";
import { randomId, randomInt } from "../crypto/random";
import { remaining, scaledEpsilon, trySpend } from "../privacy/budget";
import { releasePercent } from "../privacy/release";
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

export function newGateState(now: number): GateState {
  return {
    windowStartedAt: now,
    windowIndex: 1,
    pooled: 0,
    pooledSince: null,
    open: [],
    approved: [],
    run: null,
    limitReached: false,
    ended: false,
  };
}

/** Owner's decision 6: classes under 60 (noisy joined count) spend twice as much per decision. */
export function decisionEpsilon(doc: SessionDoc): number {
  const joined = Math.max(0, doc.joined.noisyIncrements.reduce((a, b) => a + b, 0));
  const base = joined < CONFIG.gate.smallClassBelow ? CONFIG.epsilon.gateDecisionSmall : CONFIG.epsilon.gateDecision;
  return scaledEpsilon(base, doc.settings.privacyLevel);
}

const percentEpsilon = (doc: SessionDoc) => scaledEpsilon(CONFIG.epsilon.gatePercent, doc.settings.privacyLevel);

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
  const eps = decisionEpsilon(doc);
  if (remaining(doc.budget) + 1e-9 < eps + percentEpsilon(doc)) return false;
  trySpend(doc.budget, eps);
  g.run = startRun(eps, 1, svtNoise);
  return true;
}

async function approve(store: Store, doc: SessionDoc, item: GateItem, counts: { agree: number; voters: number }, now: number) {
  const g = doc.gate;
  const eps = percentEpsilon(doc);
  trySpend(doc.budget, eps); // reserved by openRun
  const a: GateApproved = { id: randomId(12), bullets: item.bullets, percent: releasePercent(counts.agree, counts.voters, eps, doc.settings.k), at: now };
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
    // k-threshold on the TRUE number of voters (reveals only "at least k voted").
    if (counts.voters < doc.settings.k) continue;
    if (!g.run && !openRun(doc)) {
      g.limitReached = true;
      return;
    }
    // Sensitivity of agree − τ·voters is max(τ, 1 − τ) ≤ 1.
    if (aboveThreshold(g.run!, counts.agree - item.tau * counts.voters, 1, svtNoise)) await approve(store, doc, item, counts, now);
  }
}

/** The pool has waited long enough: release what is there even if it is fewer than 3. */
function timedOut(g: GateState, now: number): boolean {
  return g.pooled > 0 && g.pooledSince != null && now - g.pooledSince >= CONFIG.gate.maxWaitSec * 1000;
}

/**
 * Release part of the pool to the class: a threshold-or-timeout mix.
 * - 3 or more waiting: a random batch of at least 3 goes out, the rest stay.
 * - Fewer than 3, but the pool has waited maxWaitSec: all of them go out.
 */
async function releasePool(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const g = doc.gate;
  const free = g.open.length;
  if (g.pooled === 0 || free >= CONFIG.gate.maxOpen) return;
  const entries = await store.hgetall(K.gatePool(doc.id));
  const fields = Object.keys(entries);
  if (fields.length === 0) return;
  let out: string[];
  if (fields.length >= CONFIG.live.minTaps) {
    // A random part stays behind (never so much that fewer than 3 go out), so a
    // release doesn't reveal which question arrived last.
    const keep = randomInt(fields.length - CONFIG.live.minTaps + 1);
    out = secureShuffle(fields).slice(0, Math.min(fields.length - keep, CONFIG.gate.maxOpen - free + CONFIG.live.minTaps));
  } else if (timedOut(g, now)) {
    out = secureShuffle(fields);
  } else return;
  const tau = agreeShare(doc);
  for (const f of out) {
    const item = JSON.parse(entries[f]) as PoolItem;
    g.open.push({ id: randomId(12), bullets: item.bullets, tau, endsAt: now + CONFIG.gate.voteWindowSec * 1000 });
  }
  await store.hdel(K.gatePool(doc.id), ...out);
  g.pooled = fields.length - out.length;
  // Questions kept back start a new wait (bounded: they go out by the next timeout at the latest).
  g.pooledSince = g.pooled > 0 ? now : null;
}

/** Share of voters that must agree: the host's choice, half by default. */
export function agreeShare(doc: SessionDoc): number {
  return doc.settings.agreeShare ?? CONFIG.gate.questionTau;
}

export function gateDue(doc: SessionDoc, now: number): boolean {
  const g = doc.gate;
  if (g.ended) return false;
  return (
    now - g.windowStartedAt >= CONFIG.live.minIntervalSec * 1000 ||
    (!g.limitReached && timedOut(g, now)) ||
    g.open.some((q) => q.endsAt !== null && now >= q.endsAt)
  );
}

/** Lazy transitions (run under the session lock). Returns true if the document changed. */
export async function advanceGate(store: Store, doc: SessionDoc, now: number): Promise<boolean> {
  const g = doc.gate;
  if (g.ended || !gateDue(doc, now)) return false;
  const ending = g.open.filter((q) => q.endsAt !== null && now >= q.endsAt);
  // One decision per question, at the end of its window.
  if (!g.limitReached) await decide(store, doc, ending, now);
  // Windows that ended: the question and every vote on it are deleted, unseen by the professor.
  for (const q of ending) await store.del(K.gateVotes(doc.id, q.id));
  g.open = g.open.filter((q) => q.endsAt === null || now < q.endsAt);
  // Release window (or a lone question has waited long enough): show the next
  // questions to the class. Once the screen is full, nothing new goes out:
  // votes could no longer change anything.
  const windowOver = now - g.windowStartedAt >= CONFIG.live.minIntervalSec * 1000;
  if (!g.limitReached && (windowOver || timedOut(g, now))) await releasePool(store, doc, now);
  if (windowOver) {
    g.windowStartedAt = now;
    g.windowIndex++;
  }
  // The screen is full: questions still being voted on can't be approved any more.
  if (g.limitReached) {
    for (const q of g.open) await store.del(K.gateVotes(doc.id, q.id));
    g.open = [];
    await store.del(K.gatePool(doc.id));
    g.pooled = 0;
    g.pooledSince = null;
  }
  return true;
}

/** Host ends the session: everything not approved is deleted. */
export async function endGate(store: Store, doc: SessionDoc): Promise<void> {
  const g = doc.gate;
  for (const q of g.open) await store.del(K.gateVotes(doc.id, q.id));
  await store.del(K.gatePool(doc.id));
  g.open = [];
  g.pooled = 0;
  g.pooledSince = null;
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
export async function ask(store: Store, doc: SessionDoc, tokenH: string, item: PoolItem, now = Date.now()): Promise<void> {
  await mutate(store, doc, async (fresh) => {
    const g = fresh.gate;
    if (g.limitReached) throw new GateError("The screen is full for this session. New questions need a new session.", 409);
    const n = await store.incr(`${K.gateAsks(fresh.id, g.windowIndex)}:${tokenH}`, exp(fresh));
    if (n > CONFIG.gate.asksPerWindow) throw new GateError("You can ask again in a minute.", 429);
    if (g.pooled >= CONFIG.gate.maxPooled) throw new GateError("Too many questions are waiting. Try again in a minute.", 429);
    await store.hset(K.gatePool(fresh.id), randomId(16), JSON.stringify({ bullets: item.bullets, tag: item.tag }), exp(fresh));
    // Only WHEN THE POOL STARTED WAITING is kept (for the timeout), never a time per question.
    if (g.pooled === 0 || g.pooledSince == null) g.pooledSince = now;
    g.pooled++;
  });
}

export type VoteCode = "a" | "d" | "s";

/** One vote per device per item, changeable while the item is open. Stored apart from the question text. */
export async function vote(store: Store, doc: SessionDoc, tokenH: string, itemId: unknown, v: unknown): Promise<void> {
  if (typeof itemId !== "string" || itemId.length !== 16 || (v !== "a" && v !== "d" && v !== "s")) throw new GateError("Malformed vote", 400);
  const fresh = doc;
  const item = fresh.gate.open.find((q) => q.id === itemId);
  if (fresh.gate.ended || !item) throw new GateError("Voting on this question has closed", 409);
  await store.hset(K.gateVotes(fresh.id, itemId), tokenH, v, exp(fresh));
}

// ---------------------------------------------------------------- views

export interface StudentGateView {
  /** The same list for every phone: the released questions. */
  open: { id: string; bullets: string[]; endsAt: number | null }[];
  myVotes: Record<string, VoteCode>;
  /** What is on the big screen (the same for everyone). */
  approved: GateApproved[];
  /** Share of voters that must agree, for the explanation on the phone. */
  agreeShare: number;
  limitReached: boolean;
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
    open: g.open.map((q) => ({ id: q.id, bullets: q.bullets, endsAt: q.endsAt })),
    myVotes,
    approved: g.approved,
    agreeShare: agreeShare(doc),
    limitReached: g.limitReached,
    ended: g.ended,
  };
}

/** The professor's screen: approved items ONLY. Never open questions, never counts. */
export interface HostGateView {
  approved: GateApproved[];
  /** True while the class is voting on something. Every phone already shows that list, so this reveals nothing new. */
  voting: boolean;
  agreeShare: number;
  maxApprovals: number;
  limitReached: boolean;
  ended: boolean;
  smallClass: boolean;
}

export function hostGateView(doc: SessionDoc): HostGateView {
  const g = doc.gate;
  return {
    approved: g.approved,
    voting: g.open.length > 0,
    agreeShare: agreeShare(doc),
    maxApprovals: CONFIG.gate.maxApprovals,
    limitReached: g.limitReached,
    ended: g.ended,
    smallClass: decisionEpsilon(doc) > scaledEpsilon(CONFIG.epsilon.gateDecision, doc.settings.privacyLevel),
  };
}
