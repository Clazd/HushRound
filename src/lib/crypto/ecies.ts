/**
 * Public-key encryption to a recipient (ECIES): X25519 key agreement with a
 * fresh ephemeral key, HKDF-SHA256, then AES-256-GCM. Built only from audited
 * libraries (@noble/curves, @noble/hashes, @noble/ciphers), and pure
 * JavaScript, so it also works on phones that reach a dev server over plain
 * http (where Web Crypto's `subtle` is unavailable).
 *
 * Used by Sealed sessions (F16, students encrypt to the session key) and by
 * the two-server tally (F18, students encrypt Server B's share to Server B).
 *
 * Wire format: ephemeral public key (32) ‖ nonce (12) ‖ ciphertext ‖ tag (16).
 */
import { gcm } from "@noble/ciphers/aes";
import { x25519 } from "@noble/curves/ed25519";
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import { randomBytes } from "./random";

export const ECIES_OVERHEAD = 32 + 12 + 16;

export interface X25519KeyPair {
  priv: Uint8Array;
  pub: Uint8Array;
}

export function x25519FromSeed(seed: Uint8Array): X25519KeyPair {
  if (seed.length !== 32) throw new RangeError("seed must be 32 bytes");
  return { priv: seed, pub: x25519.getPublicKey(seed) };
}

export function newX25519(): X25519KeyPair {
  return x25519FromSeed(randomBytes(32));
}

export const pubToHex = (pub: Uint8Array) => bytesToHex(pub);

export function pubFromHex(hex: unknown): Uint8Array | null {
  if (typeof hex !== "string" || !/^[0-9a-f]{64}$/.test(hex)) return null;
  return hexToBytes(hex);
}

function aeadKey(shared: Uint8Array, ephPub: Uint8Array, recipientPub: Uint8Array): Uint8Array {
  return hkdf(sha256, shared, concatBytes(ephPub, recipientPub), utf8ToBytes("hushround-ecies-v1"), 32);
}

export function eciesSeal(recipientPub: Uint8Array, plaintext: Uint8Array, aad: Uint8Array): Uint8Array {
  const eph = randomBytes(32);
  const ephPub = x25519.getPublicKey(eph);
  const key = aeadKey(x25519.getSharedSecret(eph, recipientPub), ephPub, recipientPub);
  const nonce = randomBytes(12);
  return concatBytes(ephPub, nonce, gcm(key, nonce, aad).encrypt(plaintext));
}

/** Returns null for anything that does not decrypt and authenticate. */
export function eciesOpen(recipient: X25519KeyPair, blob: Uint8Array, aad: Uint8Array): Uint8Array | null {
  if (blob.length < ECIES_OVERHEAD) return null;
  try {
    const ephPub = blob.subarray(0, 32);
    const nonce = blob.subarray(32, 44);
    const key = aeadKey(x25519.getSharedSecret(recipient.priv, ephPub), ephPub, recipient.pub);
    return gcm(key, nonce, aad).decrypt(blob.subarray(44));
  } catch {
    return null;
  }
}

/**
 * Fixed-size plaintext: JSON, a 0x00 separator, then random padding. Every
 * message of one kind therefore encrypts to exactly the same length.
 */
export function padJson(value: unknown, size: number): Uint8Array {
  const json = utf8ToBytes(JSON.stringify(value));
  if (json.length + 1 > size) throw new RangeError("message too large");
  const out = randomBytes(size);
  out.set(json, 0);
  out[json.length] = 0;
  return out;
}

export function unpadJson(bytes: Uint8Array): unknown {
  const end = bytes.indexOf(0);
  if (end <= 0) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
  } catch {
    return null;
  }
}
