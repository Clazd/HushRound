/**
 * Session lifecycle for all modes: create, join, rounds, the timed mix (F1),
 * "I'm done" (F3), the k-threshold (F6), Class Voice and co-sign (F7, F13),
 * safe breakdowns (F14), presenter reports (F12) and the release step (F8/F9).
 * Live signals live in ./live.ts.
 *
 * State only advances when someone asks for it (lazy transitions under a
 * lock), so no background worker is needed and every instance agrees.
 */
import { CONFIG, type PrivacyLevel } from "../config";
import { hmacBytes, safeEqual, sha256Hex } from "../crypto/hash";
import { randomId } from "../crypto/random";
import { decodeFinalPayload } from "../mix/final-message";
import { sealedSignSeed, verifyItem } from "../mix/sign";
import { signPubFromSeed } from "../crypto/sealed";
import { emptyCounts, safeBreakdown, type BreakdownView, type Sentiment, SENTIMENTS } from "../privacy/breakdown";
import { newBudget, remaining, scaledEpsilon, trySpend } from "../privacy/budget";
import { discreteLaplace } from "../privacy/noise";
import { fromNoisy, frozenReleased, type Released, releaseAverage, releaseCount, releaseHistogram } from "../privacy/release";
import { secureShuffle } from "../privacy/shuffle";
import { weatherFromNoisy } from "../privacy/weather";
import { type PoolItem, type Tag, TAGS } from "../rewrite/types";
import { getStore, LockBusy, type Store, withLock } from "../store";
import { cluster } from "../voice";
import { advanceLive, endLive, type HostLiveView, hostLiveView, newLiveState, type StudentLiveView, studentLiveView } from "./live";
import { advanceGate, endGate, gateDue, type HostGateView, hostGateView, newGateState, type StudentGateView, studentGateView } from "./gate";
import {
  acceptSealed,
  markOpened,
  openerData,
  parseSealedSubmission,
  type SealedOpenerData,
  type SealedPublicView,
  sealedDue,
  sealedExpiresAt,
  sealedPublicView,
  stopSealed,
  validateSealedInput,
} from "./sealed";
import {
  type Batch,
  K,
  type LiveTally,
  type Mode,
  type Phase,
  type PresenterReport,
  type ReleasedAggregates,
  type SessionDoc,
  type SessionSettings,
  type VoiceStatement,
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
export const expSec = (doc: SessionDoc) => Math.floor(doc.expiresAt / 1000);

/** Finalizing a round may call the AI once (Class Voice), so the lock must outlive that call. */
const ADVANCE_LOCK = { ttlSec: 60, waitMs: 0 };
const ACTION_LOCK = { ttlSec: 60, waitMs: 30_000 };

// ---------------------------------------------------------------- settings

export interface SettingsInput {
  mode?: unknown;
  prompt?: unknown;
  timerSec?: unknown;
  privacyLevel?: unknown;
  k?: unknown;
  kc?: unknown;
  expectedClassSize?: unknown;
  individualComments?: unknown;
  context?: unknown;
  /** Presentation rounds: label of the first presenter. */
  label?: unknown;
  liveTally?: unknown;
  alertPercent?: unknown;
  gate?: unknown;
}

const clampInt = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;
};
const cleanText = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function normaliseContext(input: unknown): SessionSettings["context"] {
  if (!input || typeof input !== "object") return null;
  const { question, options } = input as { question?: unknown; options?: unknown };
  const q = cleanText(question, 120);
  const opts = Array.isArray(options) ? [...new Set(options.map((o) => cleanText(o, 40)).filter(Boolean))] : [];
  if (!q || opts.length < 2) return null;
  return { question: q, options: opts.slice(0, CONFIG.breakdown.maxOptions) };
}

export function normaliseSettings(input: SettingsInput): SessionSettings {
  const mode: Mode = input.mode === "live" || input.mode === "presentations" || input.mode === "sealed" ? input.mode : "timed";
  const gate = mode === "live" && input.gate === true;
  const liveTally: LiveTally = mode === "live" && !gate && (input.liveTally === "two-server" || input.liveTally === "alert") ? input.liveTally : "single";
  const sizeRaw = Number(input.expectedClassSize);
  return {
    mode,
    prompt: cleanText(input.prompt, 200) || null,
    timerSec: clampInt(input.timerSec, 30, 3600, CONFIG.timerPresetsSec[1]),
    privacyLevel: input.privacyLevel === "high" ? "high" : "standard",
    k: clampInt(input.k, CONFIG.minK, CONFIG.maxK, CONFIG.defaultK),
    kc: clampInt(input.kc, 2, 20, CONFIG.defaultKc),
    expectedClassSize: Number.isFinite(sizeRaw) && sizeRaw > 0 ? Math.min(2000, Math.round(sizeRaw)) : null,
    individualComments: input.individualComments === "always" ? "always" : "auto",
    // The context question only makes sense for timed comment rounds.
    context: mode === "timed" ? normaliseContext(input.context) : null,
    liveTally,
    alertPercent: clampInt(input.alertPercent, 5, 95, CONFIG.twoServer.defaultAlertPercent),
    gate,
  };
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

export function joinedNoisy(doc: SessionDoc): number | null {
  if (doc.joined.closed === 0) return null;
  return Math.max(0, doc.joined.noisyIncrements.reduce((a, b) => a + b, 0));
}

export function joinedReleased(doc: SessionDoc): Released | null {
  const n = joinedNoisy(doc);
  return n === null ? null : fromNoisy(n, doc.settings.k);
}

// ---------------------------------------------------------------- create / auth

function newRound(n: number, now: number, timerSec: number, label: string | null): SessionDoc["round"] {
  return {
    n,
    phase: "writing",
    writingEndsAt: now + timerSec * 1000,
    closingEndsAt: now + (timerSec + CONFIG.closingGraceSec) * 1000,
    pausedRemainingMs: null,
    label,
    cosignEndsAt: null,
    cosignReleased: false,
  };
}

export interface CreateExtras {
  /** Sealed mode: public keys, key box and the server's share, from the host's browser. */
  sealed?: unknown;
  /** Two-server live modes: Server B's public key (fetched from Server B by the route). */
  serverBKey?: string | null;
}

export async function createSession(
  input: SettingsInput,
  now = Date.now(),
  store: Store = getStore(),
  extras: CreateExtras = {},
): Promise<{ doc: SessionDoc; hostKey: string }> {
  const settings = normaliseSettings(input);
  const sealedSetup = settings.mode === "sealed" ? validateSealedInput(extras.sealed, now) : null;
  if (settings.mode === "live" && settings.liveTally !== "single" && !extras.serverBKey) {
    throw new SessionError("Two-server counting needs Server B, which isn't set up on this deployment.", 400);
  }
  const id = randomId(12);
  const hostKey = randomId(32);
  const budget = newBudget(settings.privacyLevel);
  // The joined counter's ε is paid once, up front.
  trySpend(budget, scaledEpsilon(CONFIG.epsilon.joined, settings.privacyLevel));
  const round = newRound(1, now, settings.timerSec, settings.mode === "presentations" ? cleanText(input.label, 60) || "Presenter 1" : null);
  if (settings.mode === "live") round.phase = "live";
  if (sealedSetup) {
    // No timer: collection stays open until the host stops it, or until the unseal date.
    round.writingEndsAt = sealedSetup.state.unsealAfter;
    round.closingEndsAt = sealedSetup.state.unsealAfter;
  }
  const doc: SessionDoc = {
    id,
    hostKeyHash: sha256Hex(hostKey),
    joinSeed: randomId(32),
    createdAt: now,
    // §9: sealed data lives until opened + 7 days, hard maximum 60 days; everything else 24 h.
    expiresAt: sealedSetup ? sealedExpiresAt(now) : now + CONFIG.sessionTtlSec * 1000,
    settings,
    round,
    budget,
    joined: { closed: 0, noisyIncrements: [] },
    live: settings.mode === "live" && !settings.gate ? newLiveState(now, settings.liveTally === "single" ? null : (extras.serverBKey ?? null)) : null,
    gate: settings.gate ? newGateState(now) : null,
    sealed: sealedSetup ? { ...sealedSetup.state, signPub: signPubFromSeed(sealedSignSeed(id)) } : null,
  };
  await store.set(K.session(id), JSON.stringify(doc), expSec(doc), { nx: true });
  // The server's share sits apart from the document, so no view can include it by accident.
  if (sealedSetup) await store.set(K.sealedShare(id), sealedSetup.serverShare, expSec(doc));
  return { doc, hostKey };
}

export async function loadSession(id: string, store: Store = getStore()): Promise<SessionDoc | null> {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  const raw = await store.get(K.session(id));
  return raw ? (JSON.parse(raw) as SessionDoc) : null;
}

export async function saveSession(store: Store, doc: SessionDoc) {
  await store.set(K.session(doc.id), JSON.stringify(doc), expSec(doc));
}

export function checkHostKey(doc: SessionDoc, hostKey: string | null | undefined): boolean {
  if (!hostKey) return false;
  return safeEqual(sha256Hex(hostKey), doc.hostKeyHash);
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
  // A code keeps working for a while after it leaves the screen (students scan late,
  // or scan a code that changed a second ago), then stops: forwarded codes still expire.
  const expireAt = Math.min(expSec(doc), Math.ceil((rotatesAt + CONFIG.joinCodeGraceSec * 1000) / 1000));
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

/**
 * AI call limits: per device per round, and a hard cap per session, so even
 * a flood of fake devices can only ever cost a small, bounded amount.
 */
export async function countRewrite(doc: SessionDoc, tokenH: string, store: Store = getStore()): Promise<boolean> {
  const n = await store.incr(`s:${doc.id}:r:${doc.round.n}:rw:${tokenH}`, expSec(doc));
  if (n > CONFIG.rewritesPerRound) return false;
  return (await store.incr(K.aiCalls(doc.id), expSec(doc))) <= CONFIG.aiCallsPerSession;
}

// ---------------------------------------------------------------- rounds

/** What sits in the pool: text + tag, plus the optional context answer used only for the breakdown. */
type PoolEntry = PoolItem & { group?: number };

function frozenAggregates(): ReleasedAggregates {
  const tags = Object.fromEntries(TAGS.map((t) => [t, frozenReleased()])) as Record<Tag, Released>;
  return { tags, weather: "cloudy", headline: "Numbers are paused: this session has reached its limit. Start a new session for fresh numbers.", mood: false, fresh: false };
}

const isSentiment = (t: Tag): t is Sentiment => (SENTIMENTS as readonly string[]).includes(t);

function buildBreakdown(doc: SessionDoc, entries: PoolEntry[]): BreakdownView | null {
  const ctx = doc.settings.context;
  if (!ctx) return null;
  const eps = scaledEpsilon(CONFIG.epsilon.breakdown, doc.settings.privacyLevel);
  if (!trySpend(doc.budget, eps)) return { question: ctx.question, groups: [], hidden: true, fresh: false };
  const perOption = ctx.options.map(() => emptyCounts());
  for (const e of entries) {
    if (e.group !== undefined && e.group < perOption.length && isSentiment(e.tag)) perOption[e.group][e.tag]++;
  }
  // Each device is in one (group, sentiment) cell: histogram sensitivity 1.
  return safeBreakdown(ctx.question, ctx.options, perOption, { noise: () => discreteLaplace(eps, 1) });
}

/**
 * F1 + F6 + F7 + F8: take the whole pool at once, delete it, and either
 * release it as one shuffled batch or, below k, reveal nothing.
 */
async function finalizeTimed(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const poolKey = K.pool(doc.id, doc.round.n);
  const entries: PoolEntry[] = (await store.hvals(poolKey)).map((v) => JSON.parse(v) as PoolEntry);
  await store.del(poolKey);

  // k-anonymity needs the TRUE number of comments in the anonymity set; the
  // only thing revealed by this decision is "at least k people wrote".
  if (entries.length < doc.settings.k) {
    doc.round.phase = "below_k";
    return;
  }

  const shuffled = secureShuffle(entries);
  const items: PoolItem[] = shuffled.map((i) => ({ bullets: i.bullets, tag: i.tag }));
  const counts = Object.fromEntries(TAGS.map((t) => [t, 0])) as Record<Tag, number>;
  for (const i of items) counts[i.tag]++;
  const level = doc.settings.privacyLevel;

  let aggregates: ReleasedAggregates;
  const eps = scaledEpsilon(CONFIG.epsilon.tags, level);
  if (trySpend(doc.budget, eps)) {
    const hist = releaseHistogram(counts, { epsilon: eps, k: doc.settings.k });
    const w = weatherFromNoisy({ praise: hist.praise.noisy, mixed: hist.mixed.noisy, concern: hist.concern.noisy }, doc.settings.k);
    aggregates = {
      tags: Object.fromEntries(TAGS.map((t) => [t, hist[t].released])) as Record<Tag, Released>,
      weather: w.weather,
      headline: w.headline,
      mood: w.mood,
      fresh: true,
    };
  } else {
    aggregates = frozenAggregates();
  }

  const breakdown = buildBreakdown(doc, shuffled);

  // F7: clusters of at least k_c become one statement each. A device is in at
  // most one cluster, so the cluster counts are a histogram of sensitivity 1.
  const clusters = await cluster(items, doc.settings.kc);
  const voiceEps = scaledEpsilon(CONFIG.epsilon.classVoice, level);
  const voiceFresh = clusters.length > 0 && trySpend(doc.budget, voiceEps);
  const voice: VoiceStatement[] = secureShuffle(clusters).map((c) => ({
    statement: c.statement,
    tag: c.tag,
    count: voiceFresh ? releaseCount(c.members.length, { epsilon: voiceEps, k: doc.settings.kc }).released : frozenReleased(),
  }));
  const clustered = new Set(clusters.flatMap((c) => c.members));
  const other = items.filter((_, i) => !clustered.has(i));

  // Default for classes under 15: summary only, no individual comments.
  const classSize = doc.settings.expectedClassSize ?? joinedNoisy(doc) ?? 0;
  const summaryOnly = doc.settings.individualComments === "auto" && classSize < CONFIG.summaryOnlyBelow;

  const batch: Batch = {
    round: doc.round.n,
    voice,
    items: summaryOnly ? [] : other,
    summaryOnly,
    cosign: null,
    breakdown,
    releasedAt: now,
    aggregates,
  };
  await store.set(K.batch(doc.id, doc.round.n), JSON.stringify(batch), expSec(doc));
  doc.round.phase = "released";
  if (voice.length > 0) doc.round.cosignEndsAt = now + CONFIG.cosignWindowSec * 1000;
}

/** F12: build the presenter's report. Ratings and comments are pooled separately so they cannot be linked. */
async function finalizePresentation(store: Store, doc: SessionDoc): Promise<void> {
  const n = doc.round.n;
  const ratings: number[][] = (await store.hvals(K.ratings(doc.id, n))).map((v) => JSON.parse(v) as number[]);
  const comments: PoolItem[] = (await store.hvals(K.pool(doc.id, n))).map((v) => JSON.parse(v) as PoolItem);
  await store.del(K.ratings(doc.id, n), K.pool(doc.id, n));

  let averages: PresenterReport["averages"] = null;
  let averagesFrozen = false;
  // Scores are clamped to 1–5, so each sum has sensitivity 4. Every report
  // spends from the SESSION budget (sequential composition): a student who
  // rates every presenter is protected by the session cap as a whole, even if
  // presenters compare reports. With the defaults, two presenters fit.
  const eps = scaledEpsilon(CONFIG.epsilon.rubricCriterion, doc.settings.privacyLevel);
  // Too few raters: the noise would swamp the average, so none is shown (and no ε is spent).
  const enough = ratings.length >= Math.max(doc.settings.k, CONFIG.rubricMinRaters);
  if (enough && !trySpend(doc.budget, eps * CONFIG.rubric.length)) {
    averagesFrozen = true;
  } else if (enough) {
    averages = Object.fromEntries(
      CONFIG.rubric.map((name, i) => [
        name,
        releaseAverage(
          ratings.reduce((s, r) => s + r[i], 0),
          ratings.length,
          { epsilon: eps, lo: 1, hi: 5 },
        ),
      ]),
    );
  }
  const report: PresenterReport = {
    round: n,
    label: doc.round.label,
    averages,
    comments: comments.length >= doc.settings.k ? secureShuffle(comments).map((c) => ({ bullets: c.bullets, tag: c.tag })) : null,
    k: doc.settings.k,
    minRaters: Math.max(doc.settings.k, CONFIG.rubricMinRaters),
    averagesFrozen,
  };
  await store.set(K.report(doc.id, n), JSON.stringify({ token: randomId(24), claimed: false, label: report.label, report }), expSec(doc));
  doc.round.phase = "released";
}

export async function finalizeRound(store: Store, doc: SessionDoc, now: number): Promise<void> {
  if (doc.settings.mode === "presentations") await finalizePresentation(store, doc);
  else await finalizeTimed(store, doc, now);
}

/**
 * F13: when the co-sign window closes, release one noisy count per statement
 * and delete the raw co-signs. A device may co-sign up to 3 statements, so the
 * sensitivity is 3.
 */
async function releaseCosign(store: Store, doc: SessionDoc): Promise<void> {
  const key = K.cosign(doc.id, doc.round.n);
  const raw = await store.get(K.batch(doc.id, doc.round.n));
  doc.round.cosignReleased = true;
  if (!raw) return;
  const batch = JSON.parse(raw) as Batch;
  const counts = batch.voice.map(() => 0);
  for (const v of await store.hvals(key)) {
    for (const i of JSON.parse(v) as number[]) if (i >= 0 && i < counts.length) counts[i]++;
  }
  await store.del(key);
  const eps = scaledEpsilon(CONFIG.epsilon.cosign, doc.settings.privacyLevel);
  batch.cosign = trySpend(doc.budget, eps)
    ? counts.map((c) => releaseCount(c, { epsilon: eps, sensitivity: CONFIG.cosignMax, k: doc.settings.kc }).released)
    : counts.map(() => frozenReleased());
  await store.set(K.batch(doc.id, doc.round.n), JSON.stringify(batch), expSec(doc));
}

function due(doc: SessionDoc, now: number): boolean {
  const r = doc.round;
  if (doc.joined.closed < CONFIG.joinedWindows.count && doc.createdAt + joinWindowEndMs(doc.joined.closed) <= now) return true;
  if (doc.sealed) return sealedDue(doc, now);
  if (doc.gate) return gateDue(doc, now);
  if (r.phase === "writing" && r.pausedRemainingMs === null && now >= r.writingEndsAt) return true;
  if (r.phase === "closing" && now >= r.closingEndsAt) return true;
  if (r.phase === "released" && r.cosignEndsAt !== null && !r.cosignReleased && now >= r.cosignEndsAt) return true;
  if (r.phase === "live" && doc.live && !doc.live.ended && now - doc.live.windowStartedAt >= CONFIG.live.minIntervalSec * 1000) return true;
  return false;
}

/** Apply every transition that is due. Returns true if the document changed. */
export async function advance(store: Store, doc: SessionDoc, now: number): Promise<boolean> {
  let changed = await releaseJoinWindows(store, doc, now);
  const r = doc.round;
  if (doc.sealed) {
    // F16: collection stops by itself on the unseal date at the latest.
    if (sealedDue(doc, now)) {
      stopSealed(doc, now);
      changed = true;
    }
    return changed;
  }
  if (doc.gate) return (await advanceGate(store, doc, now)) || changed;
  if (r.phase === "writing" && r.pausedRemainingMs === null && now >= r.writingEndsAt) {
    r.phase = "closing";
    r.closingEndsAt = r.writingEndsAt + CONFIG.closingGraceSec * 1000;
    changed = true;
  }
  if (r.phase === "closing" && now >= r.closingEndsAt) {
    await finalizeRound(store, doc, now);
    changed = true;
  }
  if (r.phase === "released" && r.cosignEndsAt !== null && !r.cosignReleased && now >= r.cosignEndsAt) {
    await releaseCosign(store, doc);
    changed = true;
  }
  if (r.phase === "live" && (await advanceLive(store, doc, now))) changed = true;
  return changed;
}

export async function loadAndAdvance(id: string, now = Date.now(), store: Store = getStore()): Promise<SessionDoc | null> {
  const doc = await loadSession(id, store);
  if (!doc || !due(doc, now)) return doc;
  try {
    return await withLock(
      store,
      K.session(id),
      async () => {
        const fresh = await loadSession(id, store);
        if (!fresh) return null;
        if (await advance(store, fresh, now)) await saveSession(store, fresh);
        return fresh;
      },
      ADVANCE_LOCK,
    );
  } catch (err) {
    // Someone else is advancing right now: show the current state, the next poll catches up.
    if (err instanceof LockBusy) return doc;
    throw err;
  }
}

export type HostAction =
  | { action: "pause" }
  | { action: "resume" }
  | { action: "end" }
  | { action: "next"; prompt?: unknown; timerSec?: unknown; label?: unknown };

export async function hostAction(id: string, act: HostAction, now = Date.now(), store: Store = getStore()) {
  return withLock(
    store,
    K.session(id),
    async () => {
      const doc = await loadSession(id, store);
      if (!doc) throw new SessionError("Session not found", 404);
      await advance(store, doc, now);
      const r = doc.round;
      if (doc.sealed) {
        if (act.action !== "end" || !doc.sealed.collecting) throw new SessionError("Nothing to do", 409);
        stopSealed(doc, now);
        await saveSession(store, doc);
        return doc;
      }
      if (doc.gate) {
        if (act.action !== "end" || doc.gate.ended) throw new SessionError("Nothing to do", 409);
        await endGate(store, doc);
        await saveSession(store, doc);
        return doc;
      }
      if (doc.settings.mode === "live") {
        if (act.action !== "end" || !doc.live || doc.live.ended) throw new SessionError("Nothing to do", 409);
        await endLive(store, doc, now);
        await saveSession(store, doc);
        return doc;
      }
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
          // Close the co-sign window early rather than lose it.
          if (r.phase === "released" && r.cosignEndsAt !== null && !r.cosignReleased) await releaseCosign(store, doc);
          const next = normaliseSettings({
            ...doc.settings,
            prompt: act.prompt === undefined ? doc.settings.prompt : act.prompt,
            timerSec: act.timerSec === undefined ? doc.settings.timerSec : act.timerSec,
          });
          doc.settings.prompt = next.prompt;
          doc.settings.timerSec = next.timerSec;
          const label = doc.settings.mode === "presentations" ? cleanText(act.label, 60) || `Presenter ${r.n + 1}` : null;
          doc.round = newRound(r.n + 1, now, next.timerSec, label);
          break;
        }
      }
      await saveSession(store, doc);
      return doc;
    },
    ACTION_LOCK,
  );
}

/** Close & delete: everything under the session prefix goes, immediately. */
export async function closeSession(id: string, store: Store = getStore()): Promise<void> {
  await store.delPrefix(K.session(id));
}

// ---------------------------------------------------------------- "I'm done" (F3)

/**
 * Accept one final message per device per round. Real messages may carry a
 * server-signed comment, a context answer and ratings; dummies are dropped.
 * The response is identical either way, and what is stored has no token, no
 * time and no order (F4). Returns nothing on purpose.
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
  try {
    await withLock(store, K.session(doc.id), async () => {
      const fresh = await loadSession(doc.id, store);
      if (!fresh || fresh.round.n !== round) throw new SessionError("This round has ended", 409);
      if (fresh.round.phase !== "writing" && fresh.round.phase !== "closing") {
        throw new SessionError("This round has ended", 409);
      }
      // One final message per device per round (rate limit by token, not IP).
      const first = await store.hsetnx(K.done(fresh.id, fresh.round.n), tokenH, "1", expSec(fresh));
      if (!first) return;
      if (inner.kind !== "real") return; // dummy: dropped
      const n = fresh.round.n;
      // Unsigned text never enters the pool. Random field names: no order, no link to the sender.
      if (inner.item && verifyItem(fresh.id, n, inner.item, inner.sig)) {
        const entry: PoolEntry = { bullets: inner.item.bullets, tag: inner.item.tag };
        const ctx = fresh.settings.context;
        if (ctx && inner.group !== undefined && inner.group < ctx.options.length) entry.group = inner.group;
        await store.hset(K.pool(fresh.id, n), randomId(16), JSON.stringify(entry), expSec(fresh));
      }
      // Ratings go to a separate pool so they cannot be linked to the comment.
      if (fresh.settings.mode === "presentations" && inner.ratings) {
        await store.hset(K.ratings(fresh.id, n), randomId(16), JSON.stringify(inner.ratings), expSec(fresh));
      }
    });
  } catch (err) {
    if (err instanceof LockBusy) throw new SessionError("This round has ended", 409);
    throw err;
  }
}

export async function hasSentFinal(doc: SessionDoc, tokenH: string, store: Store = getStore()): Promise<boolean> {
  return (await store.hget(K.done(doc.id, doc.round.n), tokenH)) !== null;
}

// ---------------------------------------------------------------- co-sign (F13)

async function loadBatch(store: Store, doc: SessionDoc): Promise<Batch | null> {
  if (doc.round.phase !== "released" || doc.settings.mode !== "timed") return null;
  const raw = await store.get(K.batch(doc.id, doc.round.n));
  return raw ? (JSON.parse(raw) as Batch) : null;
}

async function cosigned(store: Store, doc: SessionDoc, tokenH: string): Promise<number[]> {
  const raw = await store.hget(K.cosign(doc.id, doc.round.n), tokenH);
  return raw ? (JSON.parse(raw) as number[]) : [];
}

/** Toggle "I agree" on one Class Voice statement. At most 3 per device; stored apart from all content. */
export async function setCosign(
  doc: SessionDoc,
  tokenH: string,
  round: unknown,
  index: unknown,
  on: unknown,
  now = Date.now(),
  store: Store = getStore(),
): Promise<number[]> {
  const r = doc.round;
  if (round !== r.n || r.phase !== "released" || r.cosignEndsAt === null || r.cosignReleased || now >= r.cosignEndsAt) {
    throw new SessionError("Co-signing is closed", 409);
  }
  const batch = await loadBatch(store, doc);
  if (!batch || !Number.isInteger(index) || (index as number) < 0 || (index as number) >= batch.voice.length) {
    throw new SessionError("No such statement", 400);
  }
  return withLock(store, `${K.session(doc.id)}:cs:${tokenH}`, async () => {
    const mine = new Set(await cosigned(store, doc, tokenH));
    if (on) {
      if (!mine.has(index as number) && mine.size >= CONFIG.cosignMax) throw new SessionError(`You can agree with up to ${CONFIG.cosignMax}`, 409);
      mine.add(index as number);
    } else mine.delete(index as number);
    const list = [...mine];
    await store.hset(K.cosign(doc.id, r.n), tokenH, JSON.stringify(list), expSec(doc));
    return list;
  });
}

// ---------------------------------------------------------------- presenter reports (F12)

type StoredReport = { token: string; claimed: boolean; label: string | null; report: PresenterReport | null };

/** Open a presenter report with its one-time token. The first use consumes it. */
export async function claimReport(id: string, round: unknown, token: unknown, store: Store = getStore()): Promise<PresenterReport | null> {
  if (!Number.isInteger(round) || typeof token !== "string") return null;
  return withLock(store, `${K.session(id)}:rep:${round}`, async () => {
    const doc = await loadSession(id, store);
    const raw = doc ? await store.get(K.report(id, round as number)) : null;
    if (!doc || !raw) return null;
    const stored = JSON.parse(raw) as StoredReport;
    if (stored.claimed || !stored.report || !safeEqual(sha256Hex(stored.token), sha256Hex(token))) return null;
    // Once handed over, the server keeps nothing of the report.
    await store.set(K.report(id, round as number), JSON.stringify({ token: "", claimed: true, label: stored.label, report: null }), expSec(doc));
    return stored.report;
  });
}

// ---------------------------------------------------------------- sealed sessions (F16, F17)

/**
 * A student's one sealed message: an encrypted comment blob (real or dummy)
 * and encrypted ratings (real or all zero). Same size and same response
 * either way; one per device per session.
 */
export async function submitSealed(doc: SessionDoc, tokenH: string, body: { blob?: unknown; tally?: unknown }, store: Store = getStore()): Promise<void> {
  if (!doc.sealed) throw new SessionError("Not a sealed session", 400);
  const msg = parseSealedSubmission(doc, body);
  try {
    await withLock(store, K.session(doc.id), async () => {
      const fresh = await loadSession(doc.id, store);
      if (!fresh?.sealed) throw new SessionError("Session ended", 404);
      if (await acceptSealed(store, fresh, tokenH, msg)) await saveSession(store, fresh);
    }, ACTION_LOCK);
  } catch (err) {
    if (err instanceof LockBusy) throw new SessionError("Busy, try again", 503);
    throw err;
  }
}

/** Host only: everything the browser needs to open the results (ciphertexts, and the server share once due). */
export async function sealedOpener(id: string, now = Date.now(), store: Store = getStore()): Promise<SealedOpenerData> {
  return withLock(store, K.session(id), async () => {
    const doc = await loadSession(id, store);
    if (!doc?.sealed) throw new SessionError("Session not found", 404);
    await advance(store, doc, now);
    const data = await openerData(store, doc, now);
    await saveSession(store, doc);
    return data;
  }, ACTION_LOCK);
}

/** Early path (professor + class rep): the host's browser reports that it opened the results, which starts the 7-day clock. */
export async function sealedMarkOpened(id: string, now = Date.now(), store: Store = getStore()): Promise<void> {
  await withLock(store, K.session(id), async () => {
    const doc = await loadSession(id, store);
    if (!doc?.sealed) throw new SessionError("Session not found", 404);
    if (doc.sealed.collecting) throw new SessionError("Stop collecting first", 409);
    await markOpened(store, doc, now);
    await saveSession(store, doc);
  }, ACTION_LOCK);
}

// ---------------------------------------------------------------- views

export interface RoundView {
  n: number;
  phase: Phase;
  writingEndsAt: number;
  closingEndsAt: number;
  paused: boolean;
  pausedRemainingMs: number | null;
  label: string | null;
}

const roundView = (doc: SessionDoc): RoundView => ({
  n: doc.round.n,
  phase: doc.round.phase,
  writingEndsAt: doc.round.writingEndsAt,
  closingEndsAt: doc.round.closingEndsAt,
  paused: doc.round.pausedRemainingMs !== null,
  pausedRemainingMs: doc.round.pausedRemainingMs,
  label: doc.round.label,
});

export interface StudentView {
  now: number;
  sessionId: string;
  mode: Mode;
  prompt: string | null;
  k: number;
  timerSec: number;
  privacyLevel: PrivacyLevel;
  joined: Released | null;
  round: RoundView;
  sentFinal: boolean;
  context: SessionSettings["context"];
  /** S6: statements to co-sign after the reveal. */
  cosign: { statements: { statement: string; tag: Tag }[]; endsAt: number; open: boolean; mine: number[] } | null;
  live: StudentLiveView | null;
  /** Sealed mode: the rule students see, plus the public keys their phone encrypts to. */
  sealed: (SealedPublicView & { commentPub: string; paillier: { n: string; g: string } }) | null;
  /** F21 Class Gate: the vote list (the same for every phone). */
  gate: StudentGateView | null;
}

export async function studentView(doc: SessionDoc, tokenH: string, now = Date.now(), store: Store = getStore()): Promise<StudentView> {
  const batch = await loadBatch(store, doc);
  const r = doc.round;
  return {
    now,
    sessionId: doc.id,
    mode: doc.settings.mode,
    prompt: doc.settings.prompt,
    k: doc.settings.k,
    timerSec: doc.settings.timerSec,
    privacyLevel: doc.settings.privacyLevel,
    joined: joinedReleased(doc),
    round: roundView(doc),
    sentFinal: await hasSentFinal(doc, tokenH, store),
    context: doc.settings.context,
    cosign:
      batch && batch.voice.length > 0 && r.cosignEndsAt !== null
        ? {
            statements: batch.voice.map((v) => ({ statement: v.statement, tag: v.tag })),
            endsAt: r.cosignEndsAt,
            open: !r.cosignReleased && now < r.cosignEndsAt,
            mine: r.cosignReleased ? [] : await cosigned(store, doc, tokenH),
          }
        : null,
    live: doc.live ? await studentLiveView(store, doc, tokenH) : null,
    sealed: doc.sealed
      ? { ...sealedPublicView(doc, now), commentPub: doc.sealed.commentPub, paillier: doc.sealed.paillier }
      : null,
    gate: doc.gate ? await studentGateView(store, doc, tokenH) : null,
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
  cosignEndsAt: number | null;
  live: HostLiveView | null;
  /** Presenter report links. Tokens are included only for the host menu, never for the projector. */
  reports: { round: number; label: string | null; claimed: boolean; token: string | null }[];
  budget: { spent: number; cap: number; remaining: number };
  expiresAt: number;
  warnings: string[];
  sealed: SealedPublicView | null;
  /** F21: approved questions only. */
  gate: HostGateView | null;
}

export async function hostView(
  doc: SessionDoc,
  now = Date.now(),
  store: Store = getStore(),
  opts: { withReportTokens?: boolean } = {},
): Promise<HostView> {
  const { code, rotatesAt } = await currentJoinCode(doc, now, store);
  const batch = await loadBatch(store, doc);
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
  const reports: HostView["reports"] = [];
  if (doc.settings.mode === "presentations") {
    const last = doc.round.phase === "released" ? doc.round.n : doc.round.n - 1;
    for (let n = 1; n <= last; n++) {
      const raw = await store.get(K.report(doc.id, n));
      if (!raw) continue;
      const s = JSON.parse(raw) as StoredReport;
      reports.push({
        round: n,
        label: s.label,
        claimed: s.claimed,
        token: opts.withReportTokens && !s.claimed ? s.token : null,
      });
    }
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
    cosignEndsAt: doc.round.cosignReleased ? null : doc.round.cosignEndsAt,
    live: doc.live ? hostLiveView(doc) : null,
    reports,
    budget: { spent: doc.budget.spent, cap: doc.budget.cap, remaining: remaining(doc.budget) },
    expiresAt: doc.expiresAt,
    warnings,
    sealed: doc.sealed ? sealedPublicView(doc, now) : null,
    gate: doc.gate ? hostGateView(doc) : null,
  };
}
