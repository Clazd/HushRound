/**
 * Sealed sessions on the server (F16 + F17, §8.6–§8.7).
 *
 * What the server ever holds for a sealed session:
 * - public keys (comment key, Paillier key, its own signing key),
 * - fixed-size ciphertexts: one comment blob per device (real or dummy, the
 *   server can't tell which) and ONE running Paillier total,
 * - its own Shamir share, kept under a separate key and released only after
 *   the "grades published" date, to the host only.
 *
 * It never holds K, a second share, a plaintext comment or a plaintext score.
 */
import { CONFIG } from "../config";
import { pubFromHex } from "../crypto/ecies";
import { addCiphertexts, addEncryptedNoise, parseCiphertext, parsePublicKey, ZERO_TOTAL } from "../crypto/paillier";
import { decodeShare, isSealedCommentShape } from "../crypto/sealed";
import { randomId } from "../crypto/random";
import { scaledEpsilon, trySpend } from "../privacy/budget";
import { discreteLaplace } from "../privacy/noise";
import { secureShuffle } from "../privacy/shuffle";
import type { Store } from "../store";
import { K, type SealedState, type SessionDoc } from "./model";

const DAY = 24 * 60 * 60 * 1000;
const expSec = (doc: SessionDoc) => Math.floor(doc.expiresAt / 1000);

export class SealedError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Number of encrypted values each device sends: [count, criterion 1..4]. */
export const TALLY_SIZE = 1 + CONFIG.sealed.rubric.length;

export interface SealedSetup {
  state: Omit<SealedState, "signPub">;
  serverShare: string;
}

/**
 * Validate what the host's browser sends at creation. The browser keeps K
 * and shares 1–2; only public material and share 3 arrive here.
 */
export function validateSealedInput(input: unknown, now: number): SealedSetup {
  const bad = (msg: string) => new SealedError(msg, 400);
  if (!input || typeof input !== "object") throw bad("Missing sealed-session keys");
  const i = input as Record<string, unknown>;
  const unsealRaw = Number(i.unsealAfter);
  if (!Number.isFinite(unsealRaw)) throw bad("Choose the date grades are published");
  // A date in the past means "as soon as collection stops".
  const unsealAfter = Math.min(Math.max(now, Math.round(unsealRaw)), now + CONFIG.sealed.maxUnsealDays * DAY);
  if (!pubFromHex(i.commentPub)) throw bad("Bad comment key");
  const paillier = parsePublicKey(i.paillier, CONFIG.sealed.minPaillierBits);
  if (!paillier) throw bad("Bad tally key");
  if (typeof i.keyBox !== "string" || !/^[A-Za-z0-9_-]{20,4000}$/.test(i.keyBox)) throw bad("Bad key box");
  if (!decodeShare(i.serverShare)) throw bad("Bad server share");
  return {
    state: {
      unsealAfter,
      commentPub: i.commentPub as string,
      paillier,
      keyBox: i.keyBox,
      collecting: true,
      closedAt: null,
      openedAt: null,
      tally: Array.from({ length: TALLY_SIZE }, () => ZERO_TOTAL),
      totals: null,
    },
    serverShare: i.serverShare as string,
  };
}

/** Hard maximum life: 60 days from creation (§9). */
export const sealedExpiresAt = (now: number) => now + CONFIG.sealed.maxDays * DAY;

export function parseSealedSubmission(doc: SessionDoc, body: { blob?: unknown; tally?: unknown }): { blob: string; tally: bigint[] } {
  const s = doc.sealed!;
  if (!isSealedCommentShape(body.blob) || !Array.isArray(body.tally) || body.tally.length !== TALLY_SIZE) {
    throw new SealedError("Malformed message", 400);
  }
  const tally: bigint[] = [];
  for (const c of body.tally) {
    const parsed = parseCiphertext(s.paillier, c);
    if (parsed === null) throw new SealedError("Malformed message", 400);
    tally.push(parsed);
  }
  return { blob: body.blob, tally };
}

/**
 * Accept one sealed message per device. Must run under the session lock with
 * a fresh document; the caller saves it. The blob is stored under a random
 * field (no token, no time, no order) and the ratings are folded into the
 * running total straight away.
 */
export async function acceptSealed(store: Store, doc: SessionDoc, tokenH: string, msg: { blob: string; tally: bigint[] }): Promise<boolean> {
  const s = doc.sealed!;
  if (!s.collecting) throw new SealedError("Collection has closed", 409);
  if (!(await store.hsetnx(K.done(doc.id, 1), tokenH, "1", expSec(doc)))) return false;
  await store.hset(K.sealedBlobs(doc.id), randomId(16), msg.blob, expSec(doc));
  s.tally = s.tally.map((t, i) => addCiphertexts(s.paillier, t, msg.tally[i]));
  return true;
}

/**
 * Stop collecting. The running total gets encrypted DP noise (F17 "DP inside
 * HE") and is then forgotten, so even the key holder can only ever decrypt
 * noisy totals.
 */
let noiseSource: typeof discreteLaplace = discreteLaplace;
/** Tests only: make the encrypted noise deterministic. */
export function setSealedNoise(fn: typeof discreteLaplace | null) {
  noiseSource = fn ?? discreteLaplace;
}

export function stopSealed(doc: SessionDoc, now: number, noise = noiseSource): void {
  const s = doc.sealed!;
  if (!s.collecting) return;
  s.collecting = false;
  s.closedAt = now;
  doc.round.phase = "sealed";
  const level = doc.settings.privacyLevel;
  const countEps = scaledEpsilon(CONFIG.epsilon.sealedCount, level);
  const critEps = scaledEpsilon(CONFIG.epsilon.sealedCriterion, level);
  if (trySpend(doc.budget, countEps + critEps * CONFIG.sealed.rubric.length)) {
    s.totals = s.tally.map((t, i) => addEncryptedNoise(s.paillier, t, i === 0 ? noise(countEps, 1) : noise(critEps, 5)));
  } else {
    s.totals = null;
  }
  // The exact encrypted totals must not survive: only the noisy ones exist from now on.
  s.tally = [];
}

export function sealedDue(doc: SessionDoc, now: number): boolean {
  return !!doc.sealed && doc.sealed.collecting && now >= doc.sealed.unsealAfter;
}

/**
 * Retention rule (§8.6, §9): once opened, keep the data 7 more days, never
 * beyond the 60-day maximum. Moves the expiry of every key of the session.
 */
export async function markOpened(store: Store, doc: SessionDoc, now: number): Promise<void> {
  const s = doc.sealed!;
  if (s.openedAt !== null) return;
  s.openedAt = now;
  doc.expiresAt = Math.min(doc.expiresAt, now + CONFIG.sealed.afterOpenDays * DAY);
  for (const key of await store.keys(K.session(doc.id))) await store.expireAt(key, expSec(doc));
}

export interface SealedOpenerData {
  sessionId: string;
  prompt: string | null;
  k: number;
  unsealAfter: number;
  closedAt: number;
  openedAt: number | null;
  signPub: string;
  keyBox: string;
  paillier: { n: string; g: string };
  /** Noisy encrypted totals [count, criteria…], or null if the privacy budget was used up. */
  totals: string[] | null;
  rubric: readonly string[];
  /** ε of each total, so the opener can size the sanity check (§8.7). */
  epsilon: { count: number; criterion: number };
  /** Every sealed comment blob, shuffled. */
  blobs: string[];
  /** The server's share: only from the unseal date on. */
  serverShare: string | null;
  expiresAt: number;
}

/** What the host's browser needs to open the results. Only after collection has stopped. */
export async function openerData(store: Store, doc: SessionDoc, now: number): Promise<SealedOpenerData> {
  const s = doc.sealed!;
  if (s.collecting || s.closedAt === null) throw new SealedError("Stop collecting first", 409);
  const released = now >= s.unsealAfter;
  const serverShare = released ? await store.get(K.sealedShare(doc.id)) : null;
  if (serverShare) await markOpened(store, doc, now);
  const level = doc.settings.privacyLevel;
  return {
    sessionId: doc.id,
    prompt: doc.settings.prompt,
    k: doc.settings.k,
    unsealAfter: s.unsealAfter,
    closedAt: s.closedAt,
    openedAt: s.openedAt,
    signPub: s.signPub,
    keyBox: s.keyBox,
    paillier: s.paillier,
    totals: s.totals,
    rubric: CONFIG.sealed.rubric,
    epsilon: {
      count: scaledEpsilon(CONFIG.epsilon.sealedCount, level),
      criterion: scaledEpsilon(CONFIG.epsilon.sealedCriterion, level),
    },
    blobs: secureShuffle(await store.hvals(K.sealedBlobs(doc.id))),
    serverShare,
    expiresAt: doc.expiresAt,
  };
}

/** Views: public facts only (never the share, never ciphertexts). */
export interface SealedPublicView {
  unsealAfter: number;
  collecting: boolean;
  closedAt: number | null;
  openedAt: number | null;
  /** True once the server will hand its share to the host. */
  serverShareReady: boolean;
}

export function sealedPublicView(doc: SessionDoc, now: number): SealedPublicView {
  const s = doc.sealed!;
  return {
    unsealAfter: s.unsealAfter,
    collecting: s.collecting,
    closedAt: s.closedAt,
    openedAt: s.openedAt,
    serverShareReady: !s.collecting && now >= s.unsealAfter,
  };
}
