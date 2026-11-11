/**
 * Prime-order group for oblivious transfer (F19) and PSI (F20): ristretto255
 * from the audited @noble/curves library. Ristretto removes the cofactor of
 * edwards25519, so every encoded element is a valid group element.
 */
import { hashToRistretto255, ristretto255 } from "@noble/curves/ed25519";
import { bytesToNumberLE } from "@noble/curves/abstract/utils";
import { randomBytes } from "./random";

export const Point = ristretto255.Point;
export type GroupPoint = InstanceType<typeof Point>;
export const ORDER = Point.Fn.ORDER;

/** Uniform non-zero scalar (64 random bytes reduced mod the group order: negligible bias). */
export function randomScalar(): bigint {
  for (;;) {
    const s = bytesToNumberLE(randomBytes(64)) % ORDER;
    if (s !== 0n) return s;
  }
}

export function hashToGroup(message: Uint8Array, domain: string): GroupPoint {
  return hashToRistretto255(message, { DST: domain }) as GroupPoint;
}

export function pointFromHex(hex: unknown): GroupPoint | null {
  if (typeof hex !== "string" || !/^[0-9a-f]{64}$/.test(hex)) return null;
  try {
    const p = Point.fromHex(hex);
    return p.is0() ? null : p;
  } catch {
    return null;
  }
}
