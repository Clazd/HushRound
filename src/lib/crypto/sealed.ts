/**
 * F16 Sealed sessions (§8.6, Topic 03): the cryptography, shared by the
 * browser (host and students) and the server.
 *
 * - The host's browser creates a random 32-byte session key K.
 * - K is split with Shamir's Secret Sharing, 2-of-3, using an independently
 *   audited library (`shamir-secret-sharing`): share 1 for the professor,
 *   share 2 for the class rep, share 3 for the server (released only after
 *   the "grades published" date).
 * - From K the browser derives an X25519 key pair. Only the PUBLIC key goes to
 *   the server; students encrypt their comment to it, so the server stores
 *   ciphertext only and can't read anything without two shares.
 * - A "key box" (AES-256-GCM under a key derived from K) lets an opener check
 *   that the reconstructed K is right, and holds the Paillier private key in
 *   SP10.
 */
import { gcm } from "@noble/ciphers/aes";
import { ed25519 } from "@noble/curves/ed25519";
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import { combine, split } from "shamir-secret-sharing";
import { z } from "zod";
import { type PoolItem, TAGS } from "../rewrite/types";
import { eciesOpen, eciesSeal, padJson, unpadJson, x25519FromSeed, type X25519KeyPair } from "./ecies";
import { fromBase64Url, randomBytes, toBase64Url } from "./random";

export const SESSION_KEY_BYTES = 32;
/** Plaintext size of every sealed comment, real or dummy. */
export const SEALED_COMMENT_BYTES = 1200;
const SALT = utf8ToBytes("hushround-sealed-v1");

export function newSessionKey(): Uint8Array {
  return randomBytes(SESSION_KEY_BYTES);
}

function derive(K: Uint8Array, label: string): Uint8Array {
  if (K.length !== SESSION_KEY_BYTES) throw new RangeError("bad session key");
  return hkdf(sha256, K, SALT, utf8ToBytes(label), 32);
}

/** The key pair students encrypt their comments to. */
export function commentKeyPair(K: Uint8Array): X25519KeyPair {
  return x25519FromSeed(derive(K, "comments x25519"));
}

// ---------------------------------------------------------------- shares

const SHARE_PREFIX = "hr1-";

export function encodeShare(share: Uint8Array): string {
  return SHARE_PREFIX + toBase64Url(share);
}

/** Accepts a share code as typed or pasted (spaces, line breaks and case of the prefix are forgiven). */
export function decodeShare(code: unknown): Uint8Array | null {
  if (typeof code !== "string") return null;
  const clean = code.replace(/\s+/g, "");
  if (!clean.toLowerCase().startsWith(SHARE_PREFIX)) return null;
  const body = clean.slice(SHARE_PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
  try {
    const bytes = fromBase64Url(body);
    return bytes.length === SESSION_KEY_BYTES + 1 ? bytes : null;
  } catch {
    return null;
  }
}

/** Split K into three share codes: [professor, class rep, server]. Any two open it. */
export async function splitSessionKey(K: Uint8Array): Promise<[string, string, string]> {
  const shares = await split(K, 3, 2);
  return [encodeShare(shares[0]), encodeShare(shares[1]), encodeShare(shares[2])];
}

export class NotEnoughShares extends Error {}

/**
 * Rebuild K from share codes. Needs two DIFFERENT valid shares; a single
 * share (or the same share twice) is refused, because one share alone
 * carries no information about K.
 */
export async function combineShares(codes: unknown[]): Promise<Uint8Array> {
  const seen = new Map<string, Uint8Array>();
  for (const c of codes) {
    const s = decodeShare(c);
    if (s) seen.set(toBase64Url(s), s);
  }
  // The last byte is the share's x-coordinate; two shares must differ there.
  const byX = new Map<number, Uint8Array>();
  for (const s of seen.values()) byX.set(s[s.length - 1], s);
  if (byX.size < 2) throw new NotEnoughShares("Two different shares are needed");
  return combine([...byX.values()].slice(0, 2));
}

// ---------------------------------------------------------------- key box

/**
 * Encrypt a small JSON value under K. The opener uses it to check that the
 * shares really rebuild this session's key (AES-GCM authentication fails
 * otherwise).
 */
export function sealKeyBox(K: Uint8Array, value: unknown): string {
  const nonce = randomBytes(12);
  const ct = gcm(derive(K, "key box"), nonce).encrypt(utf8ToBytes(JSON.stringify(value)));
  return toBase64Url(concatBytes(nonce, ct));
}

export function openKeyBox<T = unknown>(K: Uint8Array, box: string): T | null {
  try {
    const bytes = fromBase64Url(box);
    const plain = gcm(derive(K, "key box"), bytes.subarray(0, 12)).decrypt(bytes.subarray(12));
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- comments

const ItemSchema = z.object({
  bullets: z.array(z.string().min(1).max(240)).min(1).max(3),
  tag: z.enum(TAGS),
});

export type SealedInner = { v: 1; kind: "real"; item: PoolItem; sig: string } | { v: 1; kind: "dummy" };

const aad = (sessionId: string) => utf8ToBytes(`hushround sealed comment|${sessionId}`);

/** Student's browser: encrypt one comment (or a dummy) to the session. Same size either way. */
export function sealComment(sessionId: string, commentPub: Uint8Array, inner: SealedInner): string {
  return toBase64Url(eciesSeal(commentPub, padJson(inner, SEALED_COMMENT_BYTES), aad(sessionId)));
}

/** Length of every sealed comment in base64url characters. */
export const SEALED_COMMENT_CHARS = Math.ceil(((SEALED_COMMENT_BYTES + 60) * 4) / 3);

export function isSealedCommentShape(blob: unknown): blob is string {
  return typeof blob === "string" && blob.length === SEALED_COMMENT_CHARS && /^[A-Za-z0-9_-]+$/.test(blob);
}

/** Opener's browser: decrypt one blob. Returns null for anything malformed. */
export function openComment(sessionId: string, keys: X25519KeyPair, blob: string): SealedInner | null {
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(blob);
  } catch {
    return null;
  }
  const plain = eciesOpen(keys, bytes, aad(sessionId));
  if (!plain) return null;
  const obj = unpadJson(plain) as { v?: unknown; kind?: unknown; item?: unknown; sig?: unknown } | null;
  if (!obj || obj.v !== 1) return null;
  if (obj.kind === "dummy") return { v: 1, kind: "dummy" };
  const item = ItemSchema.safeParse(obj.item);
  if (obj.kind === "real" && item.success && typeof obj.sig === "string") return { v: 1, kind: "real", item: item.data, sig: obj.sig };
  return null;
}

// ---------------------------------------------------------------- server signatures

/**
 * The server signs every comment its privacy check produced (Ed25519), so the
 * opener's browser can drop anything that skipped the check. The server never
 * sees which blob holds which comment, so it can't check this itself.
 */
export const sealedItemMessage = (sessionId: string, item: PoolItem) =>
  utf8ToBytes(`hushround sealed item|${sessionId}|${JSON.stringify({ b: item.bullets, t: item.tag })}`);

export function signPubFromSeed(seed: Uint8Array): string {
  return bytesToHex(ed25519.getPublicKey(seed));
}

export function signSealed(seed: Uint8Array, sessionId: string, item: PoolItem): string {
  return toBase64Url(ed25519.sign(sealedItemMessage(sessionId, item), seed));
}

export function verifySealed(signPubHex: string, sessionId: string, item: PoolItem, sig: string): boolean {
  try {
    return ed25519.verify(fromBase64Url(sig), sealedItemMessage(sessionId, item), hexToBytes(signPubHex));
  } catch {
    return false;
  }
}
