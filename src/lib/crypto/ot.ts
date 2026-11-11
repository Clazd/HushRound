/**
 * 1-out-of-2 oblivious transfer for the garbled-circuit alert (F19).
 *
 * DEMO ONLY: the "simplest OT" of Chou and Orlandi (2015) over ristretto255,
 * semi-honest. The sender (Server A) offers two labels per input bit; the
 * receiver (Server B) gets exactly the one matching its bit, and the sender
 * doesn't learn which.
 *
 *   sender:   a ← random, A = a·G                     → A
 *   receiver: b ← random, B = b·G (bit 0) or A + b·G  → B
 *   sender:   k0 = H(A, B, a·B),  k1 = H(A, B, a·(B − A))
 *             sends m0 ⊕ k0, m1 ⊕ k1
 *   receiver: k = H(A, B, b·A) opens m_bit.
 */
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import { type GroupPoint, Point, pointFromHex, randomScalar } from "./group";

const key = (A: GroupPoint, B: GroupPoint, P: GroupPoint, len: number) => {
  const h = sha256(concatBytes(utf8ToBytes("hushround-ot-v1"), A.toBytes(), B.toBytes(), P.toBytes()));
  if (len > h.length) throw new RangeError("message too long for this OT");
  return h.subarray(0, len);
};
const xor = (a: Uint8Array, b: Uint8Array) => a.map((v, i) => v ^ b[i]);

export interface OtSender {
  a: bigint;
  A: GroupPoint;
}

export function otSenderStart(): { state: OtSender; message: string } {
  const a = randomScalar();
  const A = Point.BASE.multiply(a);
  return { state: { a, A }, message: A.toHex() };
}

export interface OtReceiver {
  b: bigint;
  A: GroupPoint;
  B: GroupPoint;
  bit: number;
}

export function otReceiverChoose(senderMessage: string, bit: number): { state: OtReceiver; message: string } | null {
  const A = pointFromHex(senderMessage);
  if (!A || (bit !== 0 && bit !== 1)) return null;
  const b = randomScalar();
  const bG = Point.BASE.multiply(b);
  const B = bit ? A.add(bG) : bG;
  return { state: { b, A, B, bit }, message: B.toHex() };
}

/** Sender: encrypt both messages; only one can be opened by the receiver. */
export function otSenderFinish(s: OtSender, receiverMessage: string, m0: Uint8Array, m1: Uint8Array): [string, string] | null {
  const B = pointFromHex(receiverMessage);
  if (!B || m0.length !== m1.length) return null;
  const k0 = key(s.A, B, B.multiply(s.a), m0.length);
  const k1 = key(s.A, B, B.subtract(s.A).multiply(s.a), m1.length);
  return [bytesToHex(xor(m0, k0)), bytesToHex(xor(m1, k1))];
}

export function otReceiverFinish(r: OtReceiver, ciphertexts: [string, string]): Uint8Array {
  const c = hexToBytes(ciphertexts[r.bit]);
  return xor(c, key(r.A, r.B, r.A.multiply(r.b), c.length));
}
