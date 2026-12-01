/**
 * Session lifecycle: create, join codes, devices, the "~N joined" counter,
 * host actions and the views each side receives. The questions themselves
 * (ask, mix, vote, approve) live in ./gate.ts.
 *
 * State only advances when someone asks for it (lazy transitions under a
 * lock), so no background worker is needed and every instance agrees.
 */
import { CONFIG } from "../config";
import { hmacBytes, safeEqual, sha256Hex } from "../crypto/hash";
import { randomId } from "../crypto/random";
import { newBudget, spend } from "../privacy/budget";
import { discreteLaplace } from "../privacy/noise";
import { fromNoisy, type Released } from "../privacy/release";
import { getStore, LockBusy, type Store, withLock } from "../store";
import { advanceGate, endGate, endVote, gateDue, type HostGateView, hostGateView, type MergePlan, newGateState, planMerge, startVote, type StudentGateView, studentGateView } from "./gate";
import { K, type SessionDoc, type SessionSettings } from "./model";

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

const ADVANCE_LOCK = { ttlSec: 30, waitMs: 0 };
const ACTION_LOCK = { ttlSec: 30, waitMs: 30_000 };

// ---------------------------------------------------------------- settings

/** The only setting: how many voters must agree. Everything else is fixed in CONFIG. */
export interface SettingsInput {
  agreeShare?: unknown;
  perRound?: unknown;
}

export function normaliseSettings(input: SettingsInput): SessionSettings {
  return {
    agreeShare: (CONFIG.gate.agreeShares as readonly unknown[]).includes(input.agreeShare) ? (input.agreeShare as number) : CONFIG.gate.questionTau,
    perRound: (CONFIG.gate.perRoundChoices as readonly unknown[]).includes(input.perRound) ? (input.perRound as number) : CONFIG.gate.perRound,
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
  const eps = CONFIG.epsilon.joined;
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
  return n === null ? null : fromNoisy(n, CONFIG.k);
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
  const budget = newBudget();
  // The joined counter's ε is paid once, up front.
  spend(budget, CONFIG.epsilon.joined);
  const doc: SessionDoc = {
    id,
    hostKeyHash: sha256Hex(hostKey),
    joinSeed: randomId(32),
    createdAt: now,
    // §9: all session data is deleted after 24 h.
    expiresAt: now + CONFIG.sessionTtlSec * 1000,
    settings,
    budget,
    joined: { closed: 0, noisyIncrements: [] },
    joinOpen: true,
    gate: newGateState(),
  };
  await store.set(K.session(id), JSON.stringify(doc), expSec(doc), { nx: true });
  return { doc, hostKey };
}

export async function loadSession(id: string, store: Store = getStore()): Promise<SessionDoc | null> {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  const raw = await store.get(K.session(id));
  if (!raw) return null;
  const doc = JSON.parse(raw) as SessionDoc;
  // A session from an older version of the app (no rounds yet) is treated as ended.
  return doc.gate && doc.gate.phase ? doc : null;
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

/** The session a code belongs to, if the code is live (joining may still be closed: check `joinOpen`). */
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
  if (!doc.joinOpen) throw new SessionError("Joining is closed for this session.", 403);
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
 * AI call limits: per device, and a hard cap per session, so even a flood of
 * fake devices can only ever cost a small, bounded amount.
 */
export async function countRewrite(doc: SessionDoc, tokenH: string, store: Store = getStore()): Promise<boolean> {
  const n = await store.incr(K.rewrites(doc.id, tokenH), expSec(doc));
  if (n > CONFIG.rewritesPerDevice) return false;
  return (await store.incr(K.aiCalls(doc.id), expSec(doc))) <= CONFIG.aiCallsPerSession;
}

// ---------------------------------------------------------------- transitions

function due(doc: SessionDoc, now: number): boolean {
  if (doc.joined.closed < CONFIG.joinedWindows.count && doc.createdAt + joinWindowEndMs(doc.joined.closed) <= now) return true;
  return gateDue(doc, now);
}

/** Apply every transition that is due. Returns true if the document changed. */
export async function advance(store: Store, doc: SessionDoc, now: number): Promise<boolean> {
  const changed = await releaseJoinWindows(store, doc, now);
  return (await advanceGate(store, doc, now)) || changed;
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

export type HostAction = { action: "end" | "start-vote" | "end-vote" | "close-join" | "open-join" | "close-ask" | "open-ask" };
export const HOST_ACTIONS: readonly HostAction["action"][] = ["end", "start-vote", "end-vote", "close-join", "open-join", "close-ask", "open-ask"];

/**
 * What the professor can do: run the rounds (Start vote, End vote), close or
 * reopen joining (the QR code), stop or allow new questions (to finish the
 * ones already waiting), and end the session (everything not approved
 * is deleted). Close & delete is separate (closeSession).
 */
export async function hostAction(id: string, act: HostAction, now = Date.now(), store: Store = getStore()) {
  // Start vote, step 1: combine similar questions before taking the lock (the AI can take seconds).
  let merge: MergePlan | undefined;
  if (act.action === "start-vote") {
    const before = await loadSession(id, store);
    if (before) merge = await planMerge(store, before, async () => (await store.incr(K.aiCalls(id), expSec(before))) <= CONFIG.aiCallsPerSession);
  }
  return withLock(
    store,
    K.session(id),
    async () => {
      const doc = await loadSession(id, store);
      if (!doc) throw new SessionError("Session not found", 404);
      await advance(store, doc, now);
      if (doc.gate.ended) throw new SessionError("This session has ended", 409);
      switch (act.action) {
        case "start-vote":
          await startVote(store, doc, now, merge);
          break;
        case "end-vote":
          await endVote(store, doc, now);
          break;
        case "close-join":
          doc.joinOpen = false;
          break;
        case "open-join":
          doc.joinOpen = true;
          break;
        case "close-ask":
          doc.gate.askClosed = true;
          break;
        case "open-ask":
          doc.gate.askClosed = false;
          break;
        case "end":
          await endGate(store, doc);
          break;
        default:
          throw new SessionError("Unknown action", 400);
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

// ---------------------------------------------------------------- views

export interface StudentView {
  now: number;
  sessionId: string;
  joined: Released | null;
  /** The vote list (the same for every phone), and what the class approved. */
  gate: StudentGateView;
}

export async function studentView(doc: SessionDoc, tokenH: string, now = Date.now(), store: Store = getStore()): Promise<StudentView> {
  return {
    now,
    sessionId: doc.id,
    joined: joinedReleased(doc),
    gate: await studentGateView(store, doc, tokenH),
  };
}

export interface HostView {
  now: number;
  sessionId: string;
  settings: SessionSettings;
  joined: Released | null;
  /** Joining is open: the QR code and the code below are on the projector. */
  joinOpen: boolean;
  /** null while joining is closed (no code exists then). */
  joinCode: string | null;
  joinCodeRotatesAt: number | null;
  /** The session's total privacy loss so far (ε): "~N joined" + 1 per approval. */
  budget: { spent: number };
  expiresAt: number;
  /** Approved questions only. */
  gate: HostGateView;
}

export async function hostView(doc: SessionDoc, now = Date.now(), store: Store = getStore()): Promise<HostView> {
  // While joining is closed no code is made, so none can be scanned or passed on.
  const join = doc.joinOpen && !doc.gate.ended ? await currentJoinCode(doc, now, store) : null;
  const joined = joinedReleased(doc);
  return {
    now,
    sessionId: doc.id,
    settings: doc.settings,
    joined,
    joinOpen: doc.joinOpen,
    joinCode: join?.code ?? null,
    joinCodeRotatesAt: join?.rotatesAt ?? null,
    budget: { spent: doc.budget.spent },
    expiresAt: doc.expiresAt,
    gate: hostGateView(doc),
  };
}
