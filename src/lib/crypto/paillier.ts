/**
 * F17 Encrypted tallies (§8.7, Topic 04) with the `paillier-bigint` library.
 *
 * - Students' browsers encrypt [1, s1, …, s4] (a real rating) or [0, 0, …, 0]
 *   (a dummy). Paillier is IND-CPA, so the server can't tell the two apart.
 * - The server multiplies ciphertexts (= adds plaintexts) into a running
 *   total and never stores an individual ciphertext.
 * - At close the server adds ENCRYPTED discrete Laplace noise, so the key
 *   holder only ever decrypts a total that is already noisy (DP inside HE).
 *
 * Every ciphertext travels as fixed-length hex, so real and dummy requests
 * are the same size.
 */
import { generateRandomKeysSync, PrivateKey, PublicKey } from "paillier-bigint";

export interface PaillierPubJson {
  n: string;
  g: string;
}
export interface PaillierPrivJson extends PaillierPubJson {
  lambda: string;
  mu: string;
}

export const PAILLIER_BITS = 2048;

const hex = (x: bigint) => x.toString(16);
const big = (h: string) => BigInt(`0x${h}`);

export function generateKeys(bits = PAILLIER_BITS): { pub: PaillierPubJson; priv: PaillierPrivJson } {
  const { publicKey, privateKey } = generateRandomKeysSync(bits);
  const pub = { n: hex(publicKey.n), g: hex(publicKey.g) };
  return { pub, priv: { ...pub, lambda: hex(privateKey.lambda), mu: hex(privateKey.mu) } };
}

export function publicKey(json: PaillierPubJson): PublicKey {
  return new PublicKey(big(json.n), big(json.g));
}

export function privateKey(json: PaillierPrivJson): PrivateKey {
  return new PrivateKey(big(json.lambda), big(json.mu), publicKey(json));
}

/** Validate a public key sent by a host's browser. */
export function parsePublicKey(input: unknown, minBits: number): PaillierPubJson | null {
  if (!input || typeof input !== "object") return null;
  const { n, g } = input as { n?: unknown; g?: unknown };
  if (typeof n !== "string" || typeof g !== "string" || !/^[0-9a-f]{1,2048}$/.test(n) || !/^[0-9a-f]{1,4096}$/.test(g)) return null;
  const N = big(n);
  const G = big(g);
  if (N.toString(2).length < minBits || N % 2n === 0n) return null;
  if (G <= 1n || G >= N * N) return null;
  return { n, g };
}

/** Hex length of every ciphertext under this key (n² padded). */
export function ciphertextChars(pub: PaillierPubJson): number {
  const n = big(pub.n);
  return Math.ceil((n * n).toString(16).length / 2) * 2;
}

const pad = (h: string, len: number) => h.padStart(len, "0");

/** Student's browser: encrypt each value (non-negative integers). */
export function encryptVector(pub: PaillierPubJson, values: number[]): string[] {
  const pk = publicKey(pub);
  const len = ciphertextChars(pub);
  return values.map((v) => {
    if (!Number.isInteger(v) || v < 0) throw new RangeError("values must be non-negative integers");
    return pad(hex(pk.encrypt(BigInt(v))), len);
  });
}

function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Server: accept only well-formed ciphertexts of the right length, in Z*_{n²}. */
export function parseCiphertext(pub: PaillierPubJson, input: unknown): bigint | null {
  if (typeof input !== "string" || input.length !== ciphertextChars(pub) || !/^[0-9a-f]+$/.test(input)) return null;
  const c = big(input);
  const n = big(pub.n);
  if (c <= 0n || c >= n * n || gcd(c, n) !== 1n) return null;
  return c;
}

/** The encryption of 0 that starts a running total (the identity for homomorphic addition). */
export const ZERO_TOTAL = "1";

/** Server: homomorphic addition, Enc(a)·Enc(b) mod n² = Enc(a + b). */
export function addCiphertexts(pub: PaillierPubJson, a: string, b: bigint): string {
  const n = big(pub.n);
  return hex((big(a) * b) % (n * n));
}

/** Server: add encrypted noise. Negative noise is encoded as n − |noise| (wraps on decryption). */
export function addEncryptedNoise(pub: PaillierPubJson, total: string, noise: number): string {
  const pk = publicKey(pub);
  const m = ((BigInt(noise) % pk.n) + pk.n) % pk.n;
  return pad(hex((big(total) * pk.encrypt(m)) % pk._n2), ciphertextChars(pub));
}

/** Key holder: decrypt to a signed integer (values above n/2 are negative). */
export function decryptSigned(priv: PaillierPrivJson, c: string): number {
  const sk = privateKey(priv);
  const m = sk.decrypt(big(c));
  const n = big(priv.n);
  const signed = m > n / 2n ? m - n : m;
  return Number(signed);
}
