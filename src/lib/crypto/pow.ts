/**
 * Bot check without third-party scripts: a hashcash-style proof of work.
 * The server issues a signed, single-use challenge; the browser finds a
 * nonce so that SHA-256(challenge ":" nonce) starts with `bits` zero bits.
 * Shared by server (verify) and browser (solve).
 */
import { sha256 } from "@noble/hashes/sha2";
import { utf8ToBytes } from "@noble/hashes/utils";

export function leadingZeroBits(hash: Uint8Array): number {
  let bits = 0;
  for (const byte of hash) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    bits += Math.clz32(byte) - 24;
    break;
  }
  return bits;
}

export function powHash(challenge: string, nonce: number): Uint8Array {
  return sha256(utf8ToBytes(`${challenge}:${nonce}`));
}

export function checkPow(challenge: string, nonce: number, bits: number): boolean {
  if (!Number.isSafeInteger(nonce) || nonce < 0) return false;
  return leadingZeroBits(powHash(challenge, nonce)) >= bits;
}

/** Solve in chunks so the UI stays responsive. */
export async function solvePow(
  challenge: string,
  bits: number,
  onProgress?: (tries: number) => void,
): Promise<number> {
  const chunk = 4096;
  for (let start = 0; ; start += chunk) {
    for (let nonce = start; nonce < start + chunk; nonce++) {
      if (leadingZeroBits(powHash(challenge, nonce)) >= bits) return nonce;
    }
    onProgress?.(start + chunk);
    await new Promise((r) => setTimeout(r, 0));
  }
}
