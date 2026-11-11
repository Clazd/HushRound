/**
 * F21 Class Gate (docs/features/class-gate.md): anonymous questions the class
 * approves before the professor sees them.
 *
 * - Ask: the question goes through the privacy check (rewrite, flags, insult
 *   filter) and, once approved by its author, into a pool as `{bullets}` only.
 * - Mix: like F15, questions are released to the CLASS in batches of at
 *   least 3, at most once per window, with a random part kept back.
 * - Vote: every phone sees the same list (presets + released questions) and
 *   can Agree / Disagree / Skip, one vote per device, changeable.
 * - Approve: each item is decided ONCE, when its voting window ends (a
 *   question's 3 minutes; a preset's rolling 3-minute period). A Sparse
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

/** Fixed-length ids (16 chars) so every vote request has the same size. */
export const PRESETS: GateItem[] = [
  { id: "presetpacefast00", bullets: ["The pace is too fast."], preset: true, tau: CONFIG.gate.presetTau, endsAt: null },
  { id: "presetlostnow000", bullets: ["I'm lost on the current part."], preset: true, tau: CONFIG.gate.presetTau, endsAt: null },
];

export function newGateState(now: number): GateState {
  return {
    windowStartedAt: now,
    windowIndex: 1,
    pooled: 0,
    open: PRESETS.map((p) => ({ ...p, bullets: [...p.bullets] })),
    approved: [],
    run: null,
    presetResetAt: now + CONFIG.gate.presetResetSec * 1000,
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
  const g = doc.gate!;
  if (g.approved.length >= CONFIG.gate.maxApprovals) return false;
  const eps = decisionEpsilon(doc);
  if (remaining(doc.budget) + 1e-9 < eps + percentEpsilon(doc)) return false;
  trySpend(doc.budget, eps);
  g.run = startRun(eps, 1, svtNoise);
  return true;
}

async function approve(store: Store, doc: SessionDoc, item: GateItem, counts: { agree: number; voters: number }, now: number) {
  const g = doc.gate!;
  const eps = percentEpsilon(doc);
  trySpend(doc.budget, eps); // reserved by openRun
  const a: GateApproved = { id: randomId(12), bullets: item.bullets, preset: item.preset, percent: releasePercent(counts.agree, counts.voters, eps, doc.settings.k), at: now };
  g.approved.push(a);
  g.run = null;
  // Votes on it are deleted; a free question leaves the vote list, a preset starts over.
  await store.del(K.gateVotes(doc.id, item.id));
  if (!item.preset) g.open = g.open.filter((q) => q.id !== item.id);
  if (g.approved.length >= CONFIG.gate.maxApprovals) g.limitReached = true;
}

/** The one decision for each item whose window just ended. */
async function decide(store: Store, doc: SessionDoc, items: GateItem[], now: number): Promise<void> {
  const g = doc.gate!;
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

/** Release part of the pool to the class (F15-style threshold mix). */
async function releasePool(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const g = doc.gate!;
  const free = g.open.filter((q) => !q.preset).length;
  if (g.pooled < CONFIG.live.minTaps || free >= CONFIG.gate.maxOpen) return;
  const entries = await store.hgetall(K.gatePool(doc.id));
  const fields = Object.keys(entries);
  if (fields.length < CONFIG.live.minTaps) return;
  // A random part stays behind (never so much that fewer than 3 go out), so a
  // release doesn't reveal which question arrived last.
  const keep = randomInt(fields.length - CONFIG.live.minTaps + 1);
  const out = secureShuffle(fields).slice(0, Math.min(fields.length - keep, CONFIG.gate.maxOpen - free + CONFIG.live.minTaps));
  for (const f of out) {
    const item = JSON.parse(entries[f]) as PoolItem;
    g.open.push({ id: randomId(12), bullets: item.bullets, preset: false, tau: CONFIG.gate.questionTau, endsAt: now + CONFIG.gate.voteWindowSec * 1000 });
  }
  await store.hdel(K.gatePool(doc.id), ...out);
  g.pooled = fields.length - out.length;
}

export function gateDue(doc: SessionDoc, now: number): boolean {
  const g = doc.gate;
  if (!g || g.ended) return false;
  return (
    now - g.windowStartedAt >= CONFIG.live.minIntervalSec * 1000 ||
    now >= g.presetResetAt ||
    g.open.some((q) => q.endsAt !== null && now >= q.endsAt)
  );
}

/** Lazy transitions (run under the session lock). Returns true if the document changed. */
export async function advanceGate(store: Store, doc: SessionDoc, now: number): Promise<boolean> {
  const g = doc.gate;
  if (!g || g.ended || !gateDue(doc, now)) return false;
  const ending = g.open.filter((q) => q.endsAt !== null && now >= q.endsAt);
  const presetsDue = now >= g.presetResetAt;
  // One decision per item, at the end of its window.
  if (!g.limitReached) await decide(store, doc, [...ending, ...(presetsDue ? g.open.filter((q) => q.preset) : [])], now);
  // Windows that ended: the question and every vote on it are deleted, unseen by the professor.
  for (const q of ending) await store.del(K.gateVotes(doc.id, q.id));
  g.open = g.open.filter((q) => q.endsAt === null || now < q.endsAt);
  if (presetsDue) {
    for (const p of PRESETS) await store.del(K.gateVotes(doc.id, p.id));
    g.presetResetAt = now + CONFIG.gate.presetResetSec * 1000;
  }
  // Release window: show the next batch of questions to the class.
  if (now - g.windowStartedAt >= CONFIG.live.minIntervalSec * 1000) {
    await releasePool(store, doc, now);
    g.windowStartedAt = now;
    g.windowIndex++;
  }
  return true;
}

/** Host ends the session: everything not approved is deleted. */
export async function endGate(store: Store, doc: SessionDoc): Promise<void> {
  const g = doc.gate!;
  for (const q of g.open) await store.del(K.gateVotes(doc.id, q.id));
  await store.del(K.gatePool(doc.id));
  g.open = [];
  g.pooled = 0;
  g.run = null;
  g.ended = true;
  doc.round.phase = "ended";
}

async function mutate<T>(store: Store, doc: SessionDoc, fn: (fresh: SessionDoc) => Promise<T>): Promise<T> {
  try {
    return await withLock(store, K.session(doc.id), async () => {
      const raw = await store.get(K.session(doc.id));
      if (!raw) throw new GateError("Session ended", 404);
      const fresh = JSON.parse(raw) as SessionDoc;
      if (!fresh.gate || fresh.gate.ended) throw new GateError("This session has ended", 409);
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
    const g = fresh.gate!;
    const n = await store.incr(`${K.gateAsks(fresh.id, g.windowIndex)}:${tokenH}`, exp(fresh));
    if (n > CONFIG.gate.asksPerWindow) throw new GateError("You can ask again in a minute.", 429);
    if (g.pooled >= CONFIG.gate.maxPooled) throw new GateError("Too many questions are waiting. Try again in a minute.", 429);
    await store.hset(K.gatePool(fresh.id), randomId(16), JSON.stringify({ bullets: item.bullets, tag: item.tag }), exp(fresh));
    g.pooled++;
  });
}

export type VoteCode = "a" | "d" | "s";

/** One vote per device per item, changeable while the item is open. Stored apart from the question text. */
export async function vote(store: Store, doc: SessionDoc, tokenH: string, itemId: unknown, v: unknown): Promise<void> {
  if (typeof itemId !== "string" || itemId.length !== 16 || (v !== "a" && v !== "d" && v !== "s")) throw new GateError("Malformed vote", 400);
  const fresh = doc;
  const item = fresh.gate?.open.find((q) => q.id === itemId);
  if (!fresh.gate || fresh.gate.ended || !item) throw new GateError("Voting on this question has closed", 409);
  await store.hset(K.gateVotes(fresh.id, itemId), tokenH, v, exp(fresh));
}

// ---------------------------------------------------------------- views

export interface StudentGateView {
  /** The same list for every phone: presets + released questions. */
  open: { id: string; bullets: string[]; preset: boolean; endsAt: number | null }[];
  myVotes: Record<string, VoteCode>;
  approved: GateApproved[];
  limitReached: boolean;
  presetResetAt: number;
  ended: boolean;
}

export async function studentGateView(store: Store, doc: SessionDoc, tokenH: string): Promise<StudentGateView> {
  const g = doc.gate!;
  const myVotes: Record<string, VoteCode> = {};
  for (const q of g.open) {
    const v = await store.hget(K.gateVotes(doc.id, q.id), tokenH);
    if (v === "a" || v === "d" || v === "s") myVotes[q.id] = v;
  }
  return {
    open: g.open.map((q) => ({ id: q.id, bullets: q.bullets, preset: q.preset, endsAt: q.endsAt })),
    myVotes,
    approved: g.approved,
    limitReached: g.limitReached,
    presetResetAt: g.presetResetAt,
    ended: g.ended,
  };
}

/** The professor's screen: approved items ONLY. Never open questions, never counts. */
export interface HostGateView {
  approved: GateApproved[];
  maxApprovals: number;
  limitReached: boolean;
  ended: boolean;
  smallClass: boolean;
}

export function hostGateView(doc: SessionDoc): HostGateView {
  const g = doc.gate!;
  return {
    approved: g.approved,
    maxApprovals: CONFIG.gate.maxApprovals,
    limitReached: g.limitReached,
    ended: g.ended,
    smallClass: decisionEpsilon(doc) > scaledEpsilon(CONFIG.epsilon.gateDecision, doc.settings.privacyLevel),
  };
}
