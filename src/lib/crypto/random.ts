/**
 * Cryptographic randomness only (§11). Works in Node 20+ and browsers via
 * the global Web Crypto object.
 */
export function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  // getRandomValues is limited to 65536 bytes per call.
  for (let i = 0; i < n; i += 65536) {
    globalThis.crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  }
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomId(bytes = 16): string {
  return toBase64Url(randomBytes(bytes));
}

/** Uniform integer in [0, n) without modulo bias (rejection sampling). */
export function randomInt(n: number): number {
  if (!Number.isInteger(n) || n <= 0 || n > 2 ** 32) throw new RangeError("randomInt: bad bound");
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

/** Uniform double in the open interval (0, 1), 53 bits of randomness. */
export function randomUnitOpen(): number {
  const buf = new Uint32Array(2);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    const x = (buf[0] * 2 ** 21 + (buf[1] >>> 11)) / 2 ** 53;
    if (x > 0) return x;
  }
}
