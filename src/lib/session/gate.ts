/**
 * F21 Class Gate (docs/features/class-gate.md): anonymous questions the class
 * approves before the professor sees them. The session runs in ROUNDS that the
 * professor controls:
 *
 * - Collect: students ask. A question goes through the privacy check (rewrite,
 *   flags, insult filter) and, once approved by its author, into a pool as
 *   `{bullets}` only. Nothing is shown anywhere, and nobody (not even the
 *   professor) sees how many are waiting.
 * - Vote: the professor taps Start vote. The pool goes out as ONE batch in a
 *   secret random order (threshold pool mix, src/lib/mix/pool.ts): only if at
 *   least b = 3 are waiting, so a question never goes out alone; a random few
 *   are kept back for the next vote. The previous round's approved questions
 *   leave the screen and are deleted.
 *   Every phone sees the same list and can Agree / Disagree / Skip, one vote
 *   per device, changeable. Questions asked during a vote wait for the next round.
 * - Results: when the vote time ends (or the professor taps End vote), each
 *   question is decided ONCE. A Sparse Vector run tests
 *   q = min(agree − τ·voters, voters − k) ≥ 0 (voters = agree + disagree), so
 *   both the "enough agree" and the "at least k voted" rules are inside one
 *   noisy test and the decision is ε-DP. Only approved items reach the
 *   professor's screen, as text only (no count, no percentage: every question
 *   shown there was approved, and a number would spend more ε). At most 3
 *   approvals per session: each one spends ε, whatever is on the screen.
 * - Forget: every other question is deleted with its votes; approved ones keep
 *   only their text and time, until the next vote starts. Then the next round
 *   collects again.
 * - Stop questions: the professor can refuse new questions, so the next votes
 *   only finish the ones already waiting (still at least b per vote).
 */
import { CONFIG } from "../config";
import { randomId } from "../crypto/random";
import { selectBatch } from "../mix/pool";
import { groupQuestions } from "../rewrite/merge";
import { spend } from "../privacy/budget";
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
    approvals: 0,
    queue: [],
    run: null,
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

/** Approvals so far in the session (sessions made before the count existed: what is on the screen). */
export const approvalsUsed = (g: GateState) => g.approvals ?? g.approved.length;

let poolKeep: number = CONFIG.mix.keep;
/** Tests only: change the pool mix's keep-back probability (null restores it). */
export function setPoolKeep(p: number | null) {
  poolKeep = p ?? CONFIG.mix.keep;
}

/** Start the next Sparse Vector run. Its ε is spent NOW (a run that never says yes still used it). */
function openRun(doc: SessionDoc): void {
  const eps = CONFIG.epsilon.gateDecision;
  spend(doc.budget, eps);
  doc.gate.run = startRun(eps, 1, svtNoise);
}

async function approve(store: Store, doc: SessionDoc, item: GateItem, now: number): Promise<GateApproved> {
  const g = doc.gate;
  g.approvals = approvalsUsed(g) + 1;
  g.run = null;
  // Its votes are deleted and it leaves the vote list.
  await store.del(K.gateVotes(doc.id, item.id));
  g.open = g.open.filter((q) => q.id !== item.id);
  // Only the text and the time: no count or percentage leaves the vote.
  return { id: randomId(12), bullets: item.bullets, at: now };
}

/** The one decision for each item whose window just ended. Returns the approved ones. */
async function decide(store: Store, doc: SessionDoc, items: GateItem[], now: number): Promise<GateApproved[]> {
  const out: GateApproved[] = [];
  for (const item of secureShuffle(items)) {
    const counts = await tally(store, doc, item.id);
    if (!doc.gate.run) openRun(doc);
    // No check on the true counts here: "at least k voted" is inside the noisy query.
    if (aboveThreshold(doc.gate.run!, approvalQuery(counts.agree, counts.voters, item.tau), 1, svtNoise)) out.push(await approve(store, doc, item, now));
  }
  return out;
}

/** Questions on the screen per round: the host's choice. */
export function perRound(doc: SessionDoc): number {
  return doc.settings.perRound ?? CONFIG.gate.perRound;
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
 * Professor: Start vote. The waiting questions go out as one batch in a secret
 * random order, if at least b are waiting; each is kept back for the next vote
 * with probability CONFIG.mix.keep (pool mix), except once new questions are
 * stopped. Refused below b, without saying how many are waiting.
 */
export async function startVote(store: Store, doc: SessionDoc, now: number, merge: MergePlan = NO_MERGE): Promise<void> {
  const g = doc.gate;
  if (g.ended) throw new GateError("This session has ended", 409);
  if (g.phase === "vote") throw new GateError("The class is already voting", 409);
  const entries = await store.hgetall(K.gatePool(doc.id));
  await applyMerge(store, doc, entries, merge);
  const fields = Object.keys(entries);
  // Once new questions are stopped, nothing is kept back: the last ones still get their vote.
  const out = selectBatch(fields, CONFIG.gate.maxOpen, g.askClosed ? 0 : poolKeep, undefined, (f) => askersOf(entries[f]));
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
  // A new round: the last round's questions leave the screen and are deleted.
  g.approved = [];
  g.pooled = fields.length - out.length;
  g.phase = "vote";
  g.voteEndsAt = endsAt;
}

/** Which pool entries (by key) to combine, the first of each group kept as the card, and which to drop. */
export interface MergePlan {
  groups: string[][];
  drop: string[];
}
const NO_MERGE: MergePlan = { groups: [], drop: [] };

const askersOf = (raw: string) => (JSON.parse(raw) as PoolItem).askers ?? 1;

/**
 * Start vote, step 1, outside the session lock (an AI call can take seconds):
 * find similar questions in the pool, and ones that repeat a question already
 * on the screen or waiting for it. Only the reworded text is used.
 */
export async function planMerge(store: Store, doc: SessionDoc, aiAllowed: () => Promise<boolean>): Promise<MergePlan> {
  const g = doc.gate;
  if (g.ended || g.phase === "vote") return NO_MERGE;
  const entries = await store.hgetall(K.gatePool(doc.id));
  const fields = Object.keys(entries);
  const texts = fields.map((f) => (JSON.parse(entries[f]) as PoolItem).bullets.join(" "));
  const onScreen = [...g.approved, ...(g.queue ?? [])].map((a) => a.bullets.join(" "));
  const { groups, covered } = await groupQuestions(texts, onScreen, aiAllowed);
  return { groups: groups.map((ids) => ids.map((i) => fields[i])), drop: covered.map((i) => fields[i]) };
}

/**
 * Step 2, inside the lock: apply the plan to the entries still in the pool (a
 * question may have arrived meanwhile). A merged card keeps the clearest
 * wording and counts every asker; the others are deleted.
 */
async function applyMerge(store: Store, doc: SessionDoc, entries: Record<string, string>, plan: MergePlan): Promise<void> {
  const gone: string[] = [];
  for (const f of plan.drop) {
    if (!(f in entries)) continue;
    delete entries[f];
    gone.push(f);
  }
  for (const group of plan.groups) {
    const present = group.filter((f) => f in entries);
    if (present.length < 2) continue;
    const [card, ...rest] = present;
    const item = JSON.parse(entries[card]) as PoolItem;
    item.askers = present.reduce((s, f) => s + askersOf(entries[f]), 0);
    entries[card] = JSON.stringify(item);
    await store.hset(K.gatePool(doc.id), card, entries[card], exp(doc));
    for (const f of rest) delete entries[f];
    gone.push(...rest);
  }
  if (gone.length) await store.hdel(K.gatePool(doc.id), ...gone);
}

/** Professor: End vote now, instead of waiting for the time to run out. */
export async function endVote(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const g = doc.gate;
  if (g.ended || g.phase !== "vote") throw new GateError("There is no vote to end", 409);
  await finishVote(store, doc, now);
}

/**
 * One decision per question; everything not approved is deleted, and the next
 * round starts. Then the screen: approved questions that waited from earlier
 * rounds come first, then this vote's in a random order, up to the host's
 * number per round; the rest wait for the next round. The order is random, not
 * by agreement, so choosing what to show uses no vote counts (post-processing).
 */
async function finishVote(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const g = doc.gate;
  const fresh = await decide(store, doc, g.open, now);
  // Not approved: the question and every vote on it are deleted, unseen by the professor.
  for (const q of g.open) await store.del(K.gateVotes(doc.id, q.id));
  g.open = [];
  g.phase = "collect";
  g.voteEndsAt = null;
  g.round++;
  const line = [...(g.queue ?? []), ...secureShuffle(fresh)];
  g.approved = line.slice(0, perRound(doc));
  g.queue = line.slice(perRound(doc));
}

/** Host ends the session: everything not approved is deleted. */
export async function endGate(store: Store, doc: SessionDoc): Promise<void> {
  const g = doc.gate;
  for (const q of g.open) await store.del(K.gateVotes(doc.id, q.id));
  await store.del(K.gatePool(doc.id));
  g.open = [];
  g.pooled = 0;
  // Approved but never shown: deleted too.
  g.queue = [];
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
    askClosed: g.askClosed === true,
    ended: g.ended,
  };
}

/** The professor's screen: approved items ONLY. Never open questions, never counts. */
export interface HostGateView {
  /** On the screen now: the last vote's approved questions. */
  approved: GateApproved[];
  /** Approved so far this session (each one is or will be shown on the screen, so nothing new). */
  approvals: number;
  /** More approved questions wait for the next round (no room on the screen). Only whether, not how many. */
  more: boolean;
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
  askClosed: boolean;
  ended: boolean;
}

export function hostGateView(doc: SessionDoc): HostGateView {
  const g = doc.gate;
  return {
    approved: g.approved,
    approvals: approvalsUsed(g),
    more: (g.queue ?? []).length > 0,
    phase: g.phase,
    round: g.round,
    voteEndsAt: g.voteEndsAt,
    voteSec: CONFIG.gate.voteWindowSec,
    agreeShare: agreeShare(doc),
    askClosed: g.askClosed === true,
    ended: g.ended,
  };
}
