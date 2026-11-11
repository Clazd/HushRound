/**
 * F18 additive secret sharing (§8.8, Topics 05 + 03) over Z_(2^32).
 *
 * x = s1 + s2 (mod 2^32), with s1 uniform. Each share alone is a uniformly
 * random 32-bit number whatever x is (a one-time pad), so a server holding
 * one share learns nothing. Sums of shares are shares of the sum.
 *
 * Z_(2^32) instead of Z_p: 2^8 divides 2^32, so the low 8 (or 10) bits of
 * each server's sum are additive shares of the count mod 2^8 (or 2^10), which
 * is exactly what the garbled-circuit alert (F19) takes as input.
 */
import { utf8ToBytes } from "@noble/hashes/utils";
import { eciesOpen, eciesSeal, padJson, unpadJson, type X25519KeyPair } from "./ecies";
import { fromBase64Url, toBase64Url } from "./random";

export function randomU32(): number {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return b[0];
}

export const addMod = (a: number, b: number) => (a + b) >>> 0;
export const subMod = (a: number, b: number) => (a - b) >>> 0;
/** Read a sum of shares as a signed 32-bit integer (noise can make it negative). */
export const toSigned = (u: number) => u | 0;
export const isU32 = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 0xffffffff;

export function splitShare(x: number): [number, number] {
  const s1 = randomU32();
  return [s1, subMod(x >>> 0, s1)];
}

export function sumShares(shares: number[]): number {
  return shares.reduce((acc, s) => addMod(acc, s), 0);
}

/** Size of the padded plaintext of every share sent to Server B. */
const B_SHARE_BYTES = 96;
export const B_BLOB_CHARS = Math.ceil(((B_SHARE_BYTES + 60) * 4) / 3);

const aad = (sessionId: string, windowId: number) => utf8ToBytes(`hushround share for B|${sessionId}|${windowId}`);

/**
 * Phone: Server B's shares, encrypted to Server B. The phone hands them to
 * Server A, which relays them without being able to read them; Server B
 * never learns which device sent which share.
 */
export function sealForB(serverBPub: Uint8Array, sessionId: string, windowId: number, values: number[]): string {
  return toBase64Url(eciesSeal(serverBPub, padJson({ v: values }, B_SHARE_BYTES), aad(sessionId, windowId)));
}

/** Server B: open one relayed share. Null if it is not for this session and window. */
export function openForB(keys: X25519KeyPair, sessionId: string, windowId: number, blob: unknown, width: number): number[] | null {
  if (typeof blob !== "string" || blob.length !== B_BLOB_CHARS) return null;
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(blob);
  } catch {
    return null;
  }
  const plain = eciesOpen(keys, bytes, aad(sessionId, windowId));
  if (!plain) return null;
  const obj = unpadJson(plain) as { v?: unknown } | null;
  if (!obj || !Array.isArray(obj.v) || obj.v.length !== width || !obj.v.every(isU32)) return null;
  return obj.v as number[];
}
