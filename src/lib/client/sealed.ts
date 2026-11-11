/**
 * Sealed sessions in the browser (F16 + F17). Pure functions, shared by the
 * pages and the tests.
 *
 * Host's browser at creation: makes K, splits it 2-of-3, derives the comment
 * key, creates the Paillier key pair and seals its private key under K. Only
 * public material and the server's share leave the browser.
 *
 * Student's browser at "I'm done": encrypts the comment (or a dummy) and the
 * ratings (or zeros). Both are fixed-size, so the server can't tell writers
 * from non-writers, or raters from non-raters.
 *
 * Opener's browser: rebuilds K from two shares, decrypts, checks the server's
 * signature on every comment, applies the k-threshold, and turns the noisy
 * totals into averages.
 */
import { CONFIG } from "../config";
import { pubFromHex } from "../crypto/ecies";
import { decryptSigned, encryptVector, generateKeys, PAILLIER_BITS, type PaillierPrivJson, type PaillierPubJson } from "../crypto/paillier";
import { pubToHex } from "../crypto/ecies";
import {
  combineShares,
  commentKeyPair,
  newSessionKey,
  openComment,
  openKeyBox,
  sealComment,
  sealKeyBox,
  type SealedInner,
  splitSessionKey,
  verifySealed,
} from "../crypto/sealed";
import { averageFromNoisy, fromNoisy, type Released } from "../privacy/release";
import { secureShuffle } from "../privacy/shuffle";
import type { PoolItem } from "../rewrite/types";
import type { SealedOpenerData } from "../session/sealed";

export interface SealedKeyBoxContent {
  v: 1;
  paillier: PaillierPrivJson;
}

export interface PreparedSealed {
  /** Professor's share: stays on this device (plus a backup the professor keeps). */
  hostShare: string;
  /** Class rep's share: shown once as a QR on this device, then forgotten. */
  repShare: string;
  /** Sent to the server with the create request. */
  request: { unsealAfter: number; commentPub: string; paillier: PaillierPubJson; keyBox: string; serverShare: string };
}

export async function prepareSealedSession(unsealAfter: number, paillierBits = PAILLIER_BITS): Promise<PreparedSealed> {
  const K = newSessionKey();
  const [hostShare, repShare, serverShare] = await splitSessionKey(K);
  const { pub, priv } = generateKeys(paillierBits);
  const box: SealedKeyBoxContent = { v: 1, paillier: priv };
  const request = {
    unsealAfter,
    commentPub: pubToHex(commentKeyPair(K).pub),
    paillier: pub,
    keyBox: sealKeyBox(K, box),
    serverShare,
  };
  K.fill(0); // best effort: K is never needed again on this device
  return { hostShare, repShare, request };
}

export interface SealedStudentKeys {
  commentPub: string;
  paillier: PaillierPubJson;
}

/**
 * The one sealed message. `comment` and `ratings` are optional; whatever is
 * missing is replaced by a same-size dummy (comment) or zeros (ratings).
 */
export function buildSealedMessage(
  sessionId: string,
  keys: SealedStudentKeys,
  comment: { item: PoolItem; sig: string } | null,
  ratings: number[] | null,
): { blob: string; tally: string[] } {
  const pub = pubFromHex(keys.commentPub);
  if (!pub) throw new Error("bad session key");
  const inner: SealedInner = comment ? { v: 1, kind: "real", item: comment.item, sig: comment.sig } : { v: 1, kind: "dummy" };
  const valid = ratings && ratings.length === CONFIG.sealed.rubric.length && ratings.every((r) => Number.isInteger(r) && r >= 1 && r <= 5);
  const values = valid ? [1, ...ratings] : Array.from({ length: 1 + CONFIG.sealed.rubric.length }, () => 0);
  return { blob: sealComment(sessionId, pub, inner), tally: encryptVector(keys.paillier, values) };
}

export type RatingsStatus = "ok" | "below_k" | "frozen" | "discarded";

export interface OpenedSealed {
  /** Comments that passed the server-signature check, shuffled; null below k. */
  comments: PoolItem[] | null;
  /** True when some blobs failed to decrypt or carried an unsigned comment (dropped). */
  droppedSome: boolean;
  ratingsStatus: RatingsStatus;
  ratingCount: Released | null;
  averages: Record<string, Released> | null;
}

export class WrongShares extends Error {}

/** tail bound: P(|discrete Laplace| > m) < 1e-3 for scale Δ/ε. */
const margin = (eps: number, sens: number) => Math.ceil((sens / eps) * Math.log(1000));

/**
 * Open the results with two share codes. Throws NotEnoughShares (fewer than
 * two different shares) or WrongShares (they don't rebuild this session's K).
 */
export async function openSealedResults(data: SealedOpenerData, shareCodes: string[]): Promise<OpenedSealed> {
  const K = await combineShares(shareCodes);
  const box = openKeyBox<SealedKeyBoxContent>(K, data.keyBox);
  if (!box || box.v !== 1) throw new WrongShares("These shares don't open this session");
  const keys = commentKeyPair(K);
  K.fill(0);

  let droppedSome = false;
  const comments: PoolItem[] = [];
  for (const blob of data.blobs) {
    const inner = openComment(data.sessionId, keys, blob);
    if (!inner) {
      droppedSome = true;
      continue;
    }
    if (inner.kind === "dummy") continue;
    // Only text that went through the privacy check (signed by the server) is shown.
    if (verifySealed(data.signPub, data.sessionId, inner.item, inner.sig)) comments.push(inner.item);
    else droppedSome = true;
  }
  keys.priv.fill(0);

  let ratingsStatus: RatingsStatus = "ok";
  let ratingCount: Released | null = null;
  let averages: Record<string, Released> | null = null;
  if (!data.totals) ratingsStatus = "frozen";
  else {
    const [n, ...sums] = data.totals.map((c) => decryptSigned(box.paillier, c));
    const M = 5 * margin(data.epsilon.count, 1) + margin(data.epsilon.criterion, 5);
    // §8.7 sanity check: a cheater can encrypt 1000 instead of 1–5. Totals outside
    // [1·n, 5·n] (plus a noise margin) mean the result is discarded.
    const insane = sums.some((s) => s < n - M || s > 5 * n + M);
    if (insane) ratingsStatus = "discarded";
    else if (n < data.k) ratingsStatus = "below_k";
    else {
      ratingCount = fromNoisy(n, data.k);
      averages = Object.fromEntries(data.rubric.map((name, i) => [name, averageFromNoisy(sums[i], n, data.k, 1, 5)]));
    }
  }

  return {
    // k-threshold (F6) on the number of signed comments.
    comments: comments.length >= data.k ? secureShuffle(comments) : null,
    droppedSome,
    ratingsStatus,
    ratingCount,
    averages,
  };
}
