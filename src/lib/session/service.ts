/**
 * Session lifecycle: create, join, rounds, the timed mix (F1), "I'm done"
 * (F3), the k-threshold (F6) and the release step (F8/F9).
 *
 * State only advances when someone asks for it (lazy transitions under a
 * lock), so no background worker is needed and every instance agrees.
 */
import { CONFIG, type PrivacyLevel } from "../config";
import { hmacBytes, sha256Hex } from "../crypto/hash";
import { randomId } from "../crypto/random";
import { decodeFinalPayload } from "../mix/final-message";
import { verifyItem } from "../mix/sign";
import { newBudget, remaining, scaledEpsilon, trySpend } from "../privacy/budget";
import { discreteLaplace } from "../privacy/noise";
import { fromNoisy, frozenReleased, type Released, releaseHistogram } from "../privacy/release";
import { secureShuffle } from "../privacy/shuffle";
import { weatherFromNoisy } from "../privacy/weather";
import { type PoolItem, type Tag, TAGS } from "../rewrite/types";
import { getStore, type Store, withLock } from "../store";
import {
  type Batch,
  K,
  type Phase,
  type ReleasedAggregates,
  type SessionDoc,
  type SessionSettings,
} from "./model";

export class SessionError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// Floor: data never outlives the 24 h promise, not even by a second.
const expSec = (doc: SessionDoc) => Math.floor(doc.expiresAt / 1000);

// ---------------------------------------------------------------- settings

export interface SettingsInput {
  prompt?: unknown;
  timerSec?: unknown;
  privacyLevel?: unknown;
  k?: unknown;
  expectedClassSize?: unknown;
}

export function normaliseSettings(input: SettingsInput): SessionSettings {
  const prompt = typeof input.prompt === "string" ? input.prompt.trim().slice(0, 200) : "";
  const timer = Number(input.timerSec);
  const timerSec = Number.isFinite(timer) ? Math.min(3600, Math.max(30, Math.round(timer))) : CONFIG.timerPresetsSec[1];
  const privacyLevel: PrivacyLevel = input.privacyLevel === "high" ? "high" : "standard";
  const kRaw = Number(input.k);
  const k = Number.isFinite(kRaw) ? Math.min(CONFIG.maxK, Math.max(CONFIG.minK, Math.round(kRaw))) : CONFIG.defaultK;
  const sizeRaw = Number(input.expectedClassSize);
  const expectedClassSize = Number.isFinite(sizeRaw) && sizeRaw > 0 ? Math.min(2000, Math.round(sizeRaw)) : null;
  return { mode: "timed", prompt: prompt || null, timerSec, privacyLevel, k, expectedClassSize };
}

// ---------------------------------------------------------------- joined counter (F9)

/** Window i covers [first·(2^i − 1), first·(2^(i+1) − 1)) seconds after creation. */
export function joinWindowIndex(elapsedMs: number): number {
  const first = CONFIG.joinedWindows.firstSec * 1000;
  return Math.floor(Math.log2(Math.max(0, elapsedMs) / first + 1));
}

export function joinWindowEndMs(i: number): number {
  return CONFIG.joinedWindows.firstSec * 1000 * (2 ** (i + 1) - 1);
}

/**
 * Release every join window that has closed. Each device joins once, so it
 * is counted in exactly one window: by parallel composition the whole series
 * costs the single ε charged at creation. The true per-window count is
 * deleted once its noisy value is released.
 */
async function releaseJoinWindows(store: Store, doc: SessionDoc, now: number, noise = discreteLaplace): Promise<boolean> {
  let changed = false;
  const eps = scaledEpsilon(CONFIG.epsilon.joined, doc.settings.privacyLevel);
  while (doc.joined.closed < CONFIG.joinedWindows.count && doc.createdAt + joinWindowEndMs(doc.joined.closed) <= now) {
    const key = K.joinWindow(doc.id, doc.joined.closed);
    const trueCount = Number((await store.get(key)) ?? 0);
    doc.joined.noisyIncrements.push(trueCount + noise(eps, 1));
    await store.del(key);
    doc.joined.closed++;
    changed = true;
  }
  return changed;
}

export function joinedReleased(doc: SessionDoc): Released | null {
  if (doc.joined.closed === 0) return null;
  const sum = doc.joined.noisyIncrements.reduce((a, b) => a + b, 0);
  return fromNoisy(sum, doc.settings.k);
}

// ---------------------------------------------------------------- create / auth

export async function createSession(
  input: SettingsInput,
  now = Date.now(),
  store: Store = getStore(),
): Promise<{ doc: SessionDoc; hostKey: string }> {
  const settings = normaliseSettings(input);
  const id = randomId(12);
  const hostKey = randomId(32);
  const budget = newBudget(settings.privacyLevel);
  // The joined counter's ε is paid once, up front.
  trySpend(budget, scaledEpsilon(CONFIG.epsilon.joined, settings.privacyLevel));
  const doc: SessionDoc = {
    id,
    hostKeyHash: sha256Hex(hostKey),
    joinSeed: randomId(32),
    createdAt: now,
    expiresAt: now + CONFIG.sessionTtlSec * 1000,
    settings,
    round: {
      n: 1,
      phase: "writing",
      writingEndsAt: now + settings.timerSec * 1000,
      closingEndsAt: now + (settings.timerSec + CONFIG.closingGraceSec) * 1000,
      pausedRemainingMs: null,
    },
    budget,
    joined: { closed: 0, noisyIncrements: [] },
  };
  await store.set(K.session(id), JSON.stringify(doc), expSec(doc), { nx: true });
  return { doc, hostKey };
}

export async function loadSession(id: string, store: Store = getStore()): Promise<SessionDoc | null> {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  const raw = await store.get(K.session(id));
  return raw ? (JSON.parse(raw) as SessionDoc) : null;
}

async function saveSession(store: Store, doc: SessionDoc) {
  await store.set(K.session(doc.id), JSON.stringify(doc), expSec(doc));
}

export function checkHostKey(doc: SessionDoc, hostKey: string | null | undefined): boolean {
  if (!hostKey) return false;
  return sha256Hex(hostKey) === doc.hostKeyHash;
}

// ---------------------------------------------------------------- join codes (§7)

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function joinCodeFor(seed: string, window: number): string {
  const bytes = hmacBytes(seed, `join|${window}`);
  let code = "";
  for (let i = 0; i < CONFIG.joinCodeLength; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

/**
 * The current rotating code. Called by the projector; registering the code
 * here means a code only exists while a projector is showing it, and each
 * code stops working about one window after it leaves the screen.
 */
export async function currentJoinCode(
  doc: SessionDoc,
  now = Date.now(),
  store: Store = getStore(),
): Promise<{ code: string; rotatesAt: number }> {
  const windowMs = CONFIG.joinCodeWindowSec * 1000;
  const w = Math.floor(now / windowMs);
  const code = joinCodeFor(doc.joinSeed, w);
  const rotatesAt = (w + 1) * windowMs;
  const expireAt = Math.min(expSec(doc), Math.ceil((rotatesAt + windowMs) / 1000));
  const existing = await store.get(K.joinCode(code));
  if (!existing) await store.set(K.joinCode(code), doc.id, expireAt, { nx: true });
  return { code, rotatesAt };
}

export function normaliseCode(code: unknown): string | null {
  if (typeof code !== "string") return null;
  const c = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length !== CONFIG.joinCodeLength) return null;
  for (const ch of c) if (!CODE_ALPHABET.includes(ch)) return null;
  return c;
}

export async function resolveJoinCode(code: unknown, store: Store = getStore()): Promise<SessionDoc | null> {
  const c = normaliseCode(code);
  if (!c) return null;
  const id = await store.get(K.joinCode(c));
  return id ? loadSession(id, store) : null;
}

// ---------------------------------------------------------------- devices (§7, F4)

export const tokenHash = (token: string) => sha256Hex(`device|${token}`);

/** Issue a random per-session device token. Only its hash is stored, apart from any content. */
export async function joinSession(doc: SessionDoc, now = Date.now(), store: Store = getStore()): Promise<string> {
  const token = randomId(32);
  await store.hset(K.tokens(doc.id), tokenHash(token), "1", expSec(doc));
  const w = joinWindowIndex(now - doc.createdAt);
  if (w < CONFIG.joinedWindows.count) await store.incr(K.joinWindow(doc.id, w), expSec(doc));
  return token;
}

export async function checkToken(doc: SessionDoc, token: unknown, store: Store = getStore()): Promise<string | null> {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  const h = tokenHash(token);
  return (await store.hget(K.tokens(doc.id), h)) ? h : null;
}

/** Per-round rewrite budget for one device (cost and abuse limit). */
export async function countRewrite(doc: SessionDoc, tokenH: string, store: Store = getStore()): Promise<boolean> {
  const n = await store.incr(`s:${doc.id}:r:${doc.round.n}:rw:${tokenH}`, expSec(doc));
  return n <= CONFIG.rewritesPerRound;
}

// ---------------------------------------------------------------- rounds

const doneKey = (id: string, round: number) => `s:${id}:r:${round}:done`;

function frozenAggregates(): ReleasedAggregates {
  const tags = Object.fromEntries(TAGS.map((t) => [t, frozenReleased()])) as Record<Tag, Released>;
  return { tags, weather: "cloudy", headline: "Numbers are frozen: this session's privacy budget is used up", fresh: false };
}

/**
 * F1 + F6 + F8: take the whole pool at once, delete it, and either release it
 * as one shuffled batch or, below k, reveal nothing.
 */
export async function finalizeRound(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const poolKey = K.pool(doc.id, doc.round.n);
  const items: PoolItem[] = (await store.hvals(poolKey)).map((v) => JSON.parse(v) as PoolItem);
  await store.del(poolKey);

  // k-anonymity needs the TRUE number of comments in the anonymity set; the
  // only thing revealed by this decision is "at least k people wrote".
  if (items.length < doc.settings.k) {
    doc.round.phase = "below_k";
    return;
  }

  const batchItems = secureShuffle(items).map((i) => ({ bullets: i.bullets, tag: i.tag }));
  const counts = Object.fromEntries(TAGS.map((t) => [t, 0])) as Record<Tag, number>;
  for (const i of batchItems) counts[i.tag]++;

  let aggregates: ReleasedAggregates;
  const eps = scaledEpsilon(CONFIG.epsilon.tags, doc.settings.privacyLevel);
  if (trySpend(doc.budget, eps)) {
    const hist = releaseHistogram(counts, { epsilon: eps, k: doc.settings.k });
    const w = weatherFromNoisy(
      { praise: hist.praise.noisy, mixed: hist.mixed.noisy, concern: hist.concern.noisy },
      doc.settings.k,
    );
    aggregates = {
      tags: Object.fromEntries(TAGS.map((t) => [t, hist[t].released])) as Record<Tag, Released>,
      weather: w.weather,
      headline: w.headline,
      fresh: true,
    };
  } else {
    aggregates = frozenAggregates();
  }

  const batch: Batch = { round: doc.round.n, items: batchItems, releasedAt: now, aggregates };
  await store.set(K.batch(doc.id, doc.round.n), JSON.stringify(batch), expSec(doc));
  doc.round.phase = "released";
}

/** Apply every transition that is due. Returns true if the document changed. */
export async function advance(store: Store, doc: SessionDoc, now: number): Promise<boolean> {
  let changed = await releaseJoinWindows(store, doc, now);
  const r = doc.round;
  if (r.phase === "writing" && r.pausedRemainingMs === null && now >= r.writingEndsAt) {
    r.phase = "closing";
    r.closingEndsAt = r.writingEndsAt + CONFIG.closingGraceSec * 1000;
    changed = true;
  }
  if (r.phase === "closing" && now >= r.closingEndsAt) {
    await finalizeRound(store, doc, now);
    changed = true;
  }
  return changed;
}

export async function loadAndAdvance(id: string, now = Date.now(), store: Store = getStore()): Promise<SessionDoc | null> {
  const doc = await loadSession(id, store);
  if (!doc) return null;
  // Fast path: nothing due.
  const r = doc.round;
  const joinDue =
    doc.joined.closed < CONFIG.joinedWindows.count && doc.createdAt + joinWindowEndMs(doc.joined.closed) <= now;
  const roundDue =
    (r.phase === "writing" && r.pausedRemainingMs === null && now >= r.writingEndsAt) ||
    (r.phase === "closing" && now >= r.closingEndsAt);
  if (!joinDue && !roundDue) return doc;
  return withLock(store, K.session(id), async () => {
    const fresh = await loadSession(id, store);
    if (!fresh) return null;
    if (await advance(store, fresh, now)) await saveSession(store, fresh);
    return fresh;
  });
}

export type HostAction =
  | { action: "pause" }
  | { action: "resume" }
  | { action: "end" }
  | { action: "next"; prompt?: unknown; timerSec?: unknown };

export async function hostAction(id: string, act: HostAction, now = Date.now(), store: Store = getStore()) {
  return withLock(store, K.session(id), async () => {
    const doc = await loadSession(id, store);
    if (!doc) throw new SessionError("Session not found", 404);
    await advance(store, doc, now);
    const r = doc.round;
    switch (act.action) {
      case "pause":
        if (r.phase !== "writing" || r.pausedRemainingMs !== null) throw new SessionError("Nothing to pause", 409);
        r.pausedRemainingMs = Math.max(0, r.writingEndsAt - now);
        break;
      case "resume":
        if (r.phase !== "writing" || r.pausedRemainingMs === null) throw new SessionError("Not paused", 409);
        r.writingEndsAt = now + r.pausedRemainingMs;
        r.pausedRemainingMs = null;
        break;
      case "end":
        if (r.phase !== "writing") throw new SessionError("The round is not open for writing", 409);
        r.writingEndsAt = now;
        r.pausedRemainingMs = null;
        await advance(store, doc, now);
        break;
      case "next": {
        if (r.phase !== "released" && r.phase !== "below_k") throw new SessionError("The current round is still open", 409);
        const next = normaliseSettings({
          ...doc.settings,
          prompt: act.prompt === undefined ? doc.settings.prompt : act.prompt,
          timerSec: act.timerSec === undefined ? doc.settings.timerSec : act.timerSec,
        });
        doc.settings.prompt = next.prompt;
        doc.settings.timerSec = next.timerSec;
        doc.round = {
          n: r.n + 1,
          phase: "writing",
          writingEndsAt: now + next.timerSec * 1000,
          closingEndsAt: now + (next.timerSec + CONFIG.closingGraceSec) * 1000,
          pausedRemainingMs: null,
        };
        break;
      }
    }
    await saveSession(store, doc);
    return doc;
  });
}

/** Close & delete: everything under the session prefix goes, immediately. */
export async function closeSession(id: string, store: Store = getStore()): Promise<void> {
  await store.delPrefix(K.session(id));
}

// ---------------------------------------------------------------- "I'm done" (F3)

/**
 * Accept one final message per device per round. Real messages carry a
 * server-signed item; dummies are dropped. The response is identical either
 * way, and the pool stores only { bullets, tag }: no token, no time, no order
 * (F4). Returns nothing on purpose.
 */
export async function submitFinal(
  doc: SessionDoc,
  tokenH: string,
  round: unknown,
  payload: unknown,
  store: Store = getStore(),
): Promise<void> {
  if (round !== doc.round.n) throw new SessionError("This round has ended", 409);
  const inner = decodeFinalPayload(payload);
  if (!inner) throw new SessionError("Malformed message", 400);
  await withLock(store, K.session(doc.id), async () => {
    const fresh = await loadSession(doc.id, store);
    if (!fresh || fresh.round.n !== round) throw new SessionError("This round has ended", 409);
    if (fresh.round.phase !== "writing" && fresh.round.phase !== "closing") {
      throw new SessionError("This round has ended", 409);
    }
    // One final message per device per round (rate limit by token, not IP).
    const first = await store.hsetnx(doneKey(fresh.id, fresh.round.n), tokenH, "1", expSec(fresh));
    if (!first) return;
    if (inner.kind !== "real") return; // dummy: dropped
    if (!verifyItem(fresh.id, fresh.round.n, inner.item, inner.sig)) return; // unsigned text never enters the pool
    const item: PoolItem = { bullets: inner.item.bullets, tag: inner.item.tag };
    // Random field name: the pool has no order and no link to the sender.
    await store.hset(K.pool(fresh.id, fresh.round.n), randomId(16), JSON.stringify(item), expSec(fresh));
  });
}

export async function hasSentFinal(doc: SessionDoc, tokenH: string, store: Store = getStore()): Promise<boolean> {
  return (await store.hget(doneKey(doc.id, doc.round.n), tokenH)) !== null;
}

// ---------------------------------------------------------------- views

export interface RoundView {
  n: number;
  phase: Phase;
  writingEndsAt: number;
  closingEndsAt: number;
  paused: boolean;
  pausedRemainingMs: number | null;
}

const roundView = (doc: SessionDoc): RoundView => ({
  n: doc.round.n,
  phase: doc.round.phase,
  writingEndsAt: doc.round.writingEndsAt,
  closingEndsAt: doc.round.closingEndsAt,
  paused: doc.round.pausedRemainingMs !== null,
  pausedRemainingMs: doc.round.pausedRemainingMs,
});

export interface StudentView {
  now: number;
  sessionId: string;
  prompt: string | null;
  k: number;
  timerSec: number;
  privacyLevel: PrivacyLevel;
  joined: Released | null;
  round: RoundView;
  sentFinal: boolean;
}

export async function studentView(doc: SessionDoc, tokenH: string, now = Date.now(), store: Store = getStore()): Promise<StudentView> {
  return {
    now,
    sessionId: doc.id,
    prompt: doc.settings.prompt,
    k: doc.settings.k,
    timerSec: doc.settings.timerSec,
    privacyLevel: doc.settings.privacyLevel,
    joined: joinedReleased(doc),
    round: roundView(doc),
    sentFinal: await hasSentFinal(doc, tokenH, store),
  };
}

export interface HostView {
  now: number;
  sessionId: string;
  settings: SessionSettings;
  joined: Released | null;
  round: RoundView;
  joinCode: string;
  joinCodeRotatesAt: number;
  batch: Batch | null;
  budget: { spent: number; cap: number; remaining: number };
  expiresAt: number;
  warnings: string[];
}

export async function hostView(doc: SessionDoc, now = Date.now(), store: Store = getStore()): Promise<HostView> {
  const { code, rotatesAt } = await currentJoinCode(doc, now, store);
  let batch: Batch | null = null;
  if (doc.round.phase === "released") {
    const raw = await store.get(K.batch(doc.id, doc.round.n));
    batch = raw ? (JSON.parse(raw) as Batch) : null;
  }
  const joined = joinedReleased(doc);
  const warnings: string[] = [];
  const size = doc.settings.expectedClassSize;
  if (size !== null && size < CONFIG.minMeaningfulClassSize) {
    warnings.push("With fewer than 5 students, no technique can give meaningful anonymity.");
  }
  if (size !== null && joined?.value != null && joined.value > Math.ceil(size * 1.2) + 3) {
    warnings.push(
      `About ${joined.display.replace("~", "")} devices joined but you expected ${size}. Extra devices can shrink the real anonymity set.`,
    );
  }
  return {
    now,
    sessionId: doc.id,
    settings: doc.settings,
    joined,
    round: roundView(doc),
    joinCode: code,
    joinCodeRotatesAt: rotatesAt,
    batch,
    budget: { spent: doc.budget.spent, cap: doc.budget.cap, remaining: remaining(doc.budget) },
    expiresAt: doc.expiresAt,
    warnings,
  };
}
