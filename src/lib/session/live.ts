/**
 * Live signals (S7): "I'm lost" / "Too fast" taps.
 *
 * - F15 threshold pool mix: taps are held until at least `minTaps` have
 *   arrived AND `minIntervalSec` has passed. At each release a random part
 *   stays in the pool, so the release does not reveal who tapped last. A
 *   single tap is never released alone; leftovers merge into the final batch.
 * - F10: every release publishes one noisy count per signal; releases are
 *   capped, so the total ε is bounded (sequential composition).
 * - F11 local DP: with 100+ joined devices, every phone sends one randomized
 *   report per window instead, and the server never sees a true answer.
 */
import { CONFIG } from "../config";
import { randomInt } from "../crypto/random";
import { scaledEpsilon, trySpend } from "../privacy/budget";
import { fromNoisy, type Released, releaseCount } from "../privacy/release";
import { rrEstimate } from "../privacy/rr";
import { secureShuffle } from "../privacy/shuffle";
import { LockBusy, type Store, withLock } from "../store";
import { K, type LiveRelease, type LiveState, type SessionDoc } from "./model";

export type Signal = "lost" | "fast";

export function newLiveState(now: number, serverBKey: string | null = null): LiveState {
  return {
    windowId: 1,
    windowStartedAt: now,
    ldp: false,
    pool: { lost: 0, fast: 0 },
    reports: { n: 0, lost: 0, fast: 0 },
    releases: [],
    ended: false,
    exhausted: false,
    serverBKey,
    alerts: [],
    failedWindows: 0,
  };
}

const exp = (doc: SessionDoc) => Math.floor(doc.expiresAt / 1000);
const centralEps = (doc: SessionDoc) => scaledEpsilon(CONFIG.epsilon.liveRelease, doc.settings.privacyLevel);
/** Local DP is a guarantee per report, enforced on the phone; High privacy halves it too. */
export const ldpBitEps = (doc: SessionDoc) => scaledEpsilon(CONFIG.epsilon.ldpBit, doc.settings.privacyLevel);

function joinedEstimate(doc: SessionDoc): number {
  return Math.max(0, doc.joined.noisyIncrements.reduce((a, b) => a + b, 0));
}

/** Start the next window; local DP is chosen from the NOISY joined count. */
async function nextWindow(store: Store, doc: SessionDoc, now: number) {
  const live = doc.live!;
  await store.del(K.liveTapped(doc.id, live.windowId)); // cooldown resets with the window
  live.windowId++;
  live.windowStartedAt = now;
  live.reports = { n: 0, lost: 0, fast: 0 };
  if (live.releases.length >= CONFIG.live.maxReleases) live.exhausted = true;
  const wantLdp = joinedEstimate(doc) >= CONFIG.live.ldpThreshold;
  if (wantLdp !== live.ldp && live.pool.lost + live.pool.fast === 0) live.ldp = wantLdp;
}

/** Split the pooled taps into released and retained, uniformly at random. */
export function splitPool(
  pool: { lost: number; fast: number },
  release: number,
  shuffle: <T>(a: readonly T[]) => T[] = secureShuffle,
): { released: { lost: number; fast: number }; retained: { lost: number; fast: number } } {
  const labels: Signal[] = [...Array<Signal>(pool.lost).fill("lost"), ...Array<Signal>(pool.fast).fill("fast")];
  const out = shuffle(labels).slice(0, release);
  const lost = out.filter((s) => s === "lost").length;
  const fast = out.length - lost;
  return { released: { lost, fast }, retained: { lost: pool.lost - lost, fast: pool.fast - fast } };
}

function publish(doc: SessionDoc, counts: { lost: number; fast: number }, eps: number): LiveRelease {
  const opts = { epsilon: eps, k: CONFIG.live.minTaps };
  return { lost: releaseCount(counts.lost, opts).released, fast: releaseCount(counts.fast, opts).released, ldp: false };
}

/** Release whatever is due. Returns true if the document changed. */
export async function advanceLive(store: Store, doc: SessionDoc, now: number, final = false): Promise<boolean> {
  const live = doc.live;
  if (!live || live.ended) return false;
  const timeUp = now - live.windowStartedAt >= CONFIG.live.minIntervalSec * 1000;
  if (!timeUp && !final) return false;
  if (live.exhausted) return false;

  if (live.ldp) {
    // F11: only randomized reports exist. Estimate, then post-process.
    if (live.reports.n < CONFIG.live.minTaps) return false;
    const bit = ldpBitEps(doc);
    if (!trySpend(doc.budget, 2 * bit)) {
      live.exhausted = true;
      return true;
    }
    const n = live.reports.n;
    const est = (yes: number): Released => fromNoisy(Math.max(0, rrEstimate(yes, n, bit) * n), CONFIG.live.minTaps);
    live.releases.push({ lost: est(live.reports.lost), fast: est(live.reports.fast), ldp: true });
    await nextWindow(store, doc, now);
    return true;
  }

  const pooled = live.pool.lost + live.pool.fast;
  // The final batch takes all leftovers, but a single tap is never released alone.
  if (pooled < (final ? 2 : CONFIG.live.minTaps)) return false;
  if (!trySpend(doc.budget, centralEps(doc))) {
    live.exhausted = true;
    return true;
  }
  // A random part stays in the pool (never so much that fewer than minTaps go out).
  const keep = final ? 0 : randomInt(pooled - CONFIG.live.minTaps + 1);
  const { released, retained } = splitPool(live.pool, pooled - keep);
  live.pool = retained;
  live.releases.push(publish(doc, released, centralEps(doc)));
  await nextWindow(store, doc, now);
  return true;
}

/** Host ends the live session: leftovers merge into one final batch, then nothing more is released. */
export async function endLive(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const live = doc.live!;
  await advanceLive(store, doc, now, true);
  live.ended = true;
  live.pool = { lost: 0, fast: 0 };
  live.reports = { n: 0, lost: 0, fast: 0 };
  doc.round.phase = "ended";
}

class LiveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export { LiveError };

async function mutate(store: Store, doc: SessionDoc, fn: (fresh: SessionDoc) => Promise<void>): Promise<void> {
  try {
    await withLock(store, K.session(doc.id), async () => {
      const raw = await store.get(K.session(doc.id));
      if (!raw) throw new LiveError("Session ended", 404);
      const fresh = JSON.parse(raw) as SessionDoc;
      if (!fresh.live || fresh.live.ended || fresh.live.exhausted) throw new LiveError("Updates have finished for this session", 409);
      await fn(fresh);
      await store.set(K.session(doc.id), JSON.stringify(fresh), exp(fresh));
    });
  } catch (err) {
    if (err instanceof LockBusy) throw new LiveError("Busy, try again", 503);
    throw err;
  }
}

/** Central mode: one tap per device per release window (cooldown). The pool only holds counts. */
export async function tap(store: Store, doc: SessionDoc, tokenH: string, signal: unknown): Promise<void> {
  if (signal !== "lost" && signal !== "fast") throw new LiveError("Unknown signal", 400);
  await mutate(store, doc, async (fresh) => {
    const live = fresh.live!;
    if (live.ldp) throw new LiveError("This window uses private reports", 409);
    if (!(await store.hsetnx(K.liveTapped(fresh.id, live.windowId), tokenH, "1", exp(fresh)))) return; // cooldown
    live.pool[signal]++;
  });
}

/** Local-DP mode: one randomized report (two bits) per device per window. */
export async function ldpReport(store: Store, doc: SessionDoc, tokenH: string, windowId: unknown, bits: unknown): Promise<void> {
  if (!Array.isArray(bits) || bits.length !== 2 || !bits.every((b) => b === 0 || b === 1)) throw new LiveError("Malformed report", 400);
  await mutate(store, doc, async (fresh) => {
    const live = fresh.live!;
    if (!live.ldp || windowId !== live.windowId) throw new LiveError("Window closed", 409);
    if (!(await store.hsetnx(K.liveTapped(fresh.id, live.windowId), tokenH, "1", exp(fresh)))) return;
    live.reports.n++;
    live.reports.lost += bits[0];
    live.reports.fast += bits[1];
  });
}

// ---------------------------------------------------------------- views

export interface StudentLiveView {
  windowId: number;
  windowStartedAt: number;
  intervalSec: number;
  /** Already tapped / reported in this window. */
  tapped: boolean;
  /** Local DP: the ε each reported bit must use; null in central mode. */
  ldpEpsilon: number | null;
  finished: boolean;
}

export async function studentLiveView(store: Store, doc: SessionDoc, tokenH: string): Promise<StudentLiveView> {
  const live = doc.live!;
  return {
    windowId: live.windowId,
    windowStartedAt: live.windowStartedAt,
    intervalSec: CONFIG.live.minIntervalSec,
    tapped: (await store.hget(K.liveTapped(doc.id, live.windowId), tokenH)) !== null,
    ldpEpsilon: live.ldp ? ldpBitEps(doc) : null,
    finished: live.ended || live.exhausted,
  };
}

export interface HostLiveView {
  releases: LiveRelease[];
  releasesLeft: number;
  nextReleaseAt: number;
  ldp: boolean;
  ended: boolean;
  exhausted: boolean;
}

export function hostLiveView(doc: SessionDoc): HostLiveView {
  const live = doc.live!;
  return {
    releases: live.releases,
    releasesLeft: live.ended || live.exhausted ? 0 : CONFIG.live.maxReleases - live.releases.length,
    nextReleaseAt: live.windowStartedAt + CONFIG.live.minIntervalSec * 1000,
    ldp: live.ldp,
    ended: live.ended,
    exhausted: live.exhausted,
  };
}
