/**
 * F19 "Re-explain needed?" — Yao's garbled circuit (§8.9, Topic 06).
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ DEMO ONLY. A small, hand-written teaching module (§14: anything      │
 * │ hand-written is labelled demo-only). Semi-honest security: both      │
 * │ servers are assumed to follow the protocol.                          │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * Circuit: f(x, t; y) = [(x + y mod 2^W) ≥ t]. Server A (garbler) inputs its
 * share x and the threshold t; Server B (evaluator) inputs its share y.
 * A ripple-carry adder (W−1 AND gates) feeds a borrow-chain comparator
 * (W AND gates). Only one output bit exists.
 *
 * Garbling: free-XOR (XOR and NOT gates cost nothing), point-and-permute,
 * 4-row tables for AND gates, H = SHA-256 truncated to 128 bits with the gate
 * index as a tweak. The output wire's permute bit decodes the result.
 */
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import { randomBytes } from "./random";

export const LABEL_BYTES = 16;
export type Label = Uint8Array;

export type Gate = { op: "xor"; a: number; b: number; out: number } | { op: "and"; a: number; b: number; out: number } | { op: "not"; a: number; out: number };

export interface Circuit {
  bits: number;
  wires: number;
  /** Garbler's input wires: x (W bits, little-endian) then t (W bits). */
  inputsA: number[];
  /** Evaluator's input wires: y (W bits). */
  inputsB: number[];
  gates: Gate[];
  output: number;
}

/** Build the adder + comparator circuit for W-bit inputs. */
export function thresholdCircuit(bits: number): Circuit {
  if (!Number.isInteger(bits) || bits < 2 || bits > 16) throw new RangeError("bits must be 2..16");
  let wires = 0;
  const wire = () => wires++;
  const x = Array.from({ length: bits }, wire);
  const t = Array.from({ length: bits }, wire);
  const y = Array.from({ length: bits }, wire);
  const gates: Gate[] = [];
  const xor = (a: number, b: number) => {
    const out = wire();
    gates.push({ op: "xor", a, b, out });
    return out;
  };
  const and = (a: number, b: number) => {
    const out = wire();
    gates.push({ op: "and", a, b, out });
    return out;
  };
  const not = (a: number) => {
    const out = wire();
    gates.push({ op: "not", a, out });
    return out;
  };
  /** Majority with one AND: MAJ(p, q, r) = ((p ⊕ r) ∧ (q ⊕ r)) ⊕ r. */
  const maj = (p: number, q: number, r: number) => xor(and(xor(p, r), xor(q, r)), r);

  // s = x + y mod 2^W (ripple carry; the last carry is dropped).
  const s: number[] = [];
  let carry = -1;
  for (let i = 0; i < bits; i++) {
    if (carry < 0) {
      s.push(xor(x[i], y[i]));
      if (bits > 1) carry = and(x[i], y[i]);
    } else {
      s.push(xor(xor(x[i], y[i]), carry));
      if (i < bits - 1) carry = maj(x[i], y[i], carry);
    }
  }
  // borrow of s − t; s ≥ t exactly when the final borrow is 0.
  let borrow = -1;
  for (let i = 0; i < bits; i++) {
    const ns = not(s[i]);
    borrow = borrow < 0 ? and(ns, t[i]) : maj(ns, t[i], borrow);
  }
  const output = not(borrow);
  return { bits, wires, inputsA: [...x, ...t], inputsB: y, gates, output };
}

export const toBits = (v: number, bits: number) => Array.from({ length: bits }, (_, i) => (v >>> i) & 1);

/** Plaintext evaluation (the reference the garbled version is tested against). */
export function evalPlain(c: Circuit, aBits: number[], bBits: number[]): number {
  const w = new Array<number>(c.wires).fill(0);
  c.inputsA.forEach((wi, i) => (w[wi] = aBits[i]));
  c.inputsB.forEach((wi, i) => (w[wi] = bBits[i]));
  for (const g of c.gates) {
    if (g.op === "xor") w[g.out] = w[g.a] ^ w[g.b];
    else if (g.op === "and") w[g.out] = w[g.a] & w[g.b];
    else w[g.out] = w[g.a] ^ 1;
  }
  return w[c.output];
}

const xorBytes = (a: Uint8Array, b: Uint8Array) => a.map((v, i) => v ^ b[i]);
const lsb = (l: Label) => l[LABEL_BYTES - 1] & 1;

function H(a: Label, b: Label, gate: number): Uint8Array {
  const buf = new Uint8Array(2 * LABEL_BYTES + 4);
  buf.set(a, 0);
  buf.set(b, LABEL_BYTES);
  new DataView(buf.buffer).setUint32(2 * LABEL_BYTES, gate);
  return sha256(buf).subarray(0, LABEL_BYTES);
}

export interface GarbledCircuit {
  /** One 4-row table per AND gate, in gate order (hex labels). */
  tables: string[][];
  /** Permute bit of the output wire: bit = lsb(label) ⊕ outputPerm. */
  outputPerm: number;
}

export interface GarblerSecrets {
  /** label for value 0 of every wire; value 1 is label0 ⊕ R. */
  zero: Label[];
  R: Label;
}

export function garble(c: Circuit): { gc: GarbledCircuit; secrets: GarblerSecrets } {
  const R = randomBytes(LABEL_BYTES);
  R[LABEL_BYTES - 1] |= 1; // lsb(R) = 1: the two labels of a wire always differ in their permute bit
  const zero: Label[] = new Array(c.wires);
  for (const wi of [...c.inputsA, ...c.inputsB]) zero[wi] = randomBytes(LABEL_BYTES);
  const tables: string[][] = [];
  c.gates.forEach((g, gi) => {
    if (g.op === "xor") zero[g.out] = xorBytes(zero[g.a], zero[g.b]);
    else if (g.op === "not") zero[g.out] = xorBytes(zero[g.a], R);
    else {
      zero[g.out] = randomBytes(LABEL_BYTES);
      const rows: string[] = new Array(4);
      for (const i of [0, 1]) {
        for (const j of [0, 1]) {
          const la = i ? xorBytes(zero[g.a], R) : zero[g.a];
          const lb = j ? xorBytes(zero[g.b], R) : zero[g.b];
          const out = i & j ? xorBytes(zero[g.out], R) : zero[g.out];
          rows[2 * lsb(la) + lsb(lb)] = bytesToHex(xorBytes(H(la, lb, gi), out));
        }
      }
      tables.push(rows);
    }
  });
  return { gc: { tables, outputPerm: lsb(zero[c.output]) }, secrets: { zero, R } };
}

export function labelFor(secrets: GarblerSecrets, wire: number, bit: number): Label {
  return bit ? xorBytes(secrets.zero[wire], secrets.R) : secrets.zero[wire];
}

/** Evaluator: one label per input wire in, the output wire's label out. Learns nothing else. */
export function evaluate(c: Circuit, gc: GarbledCircuit, inputLabels: Map<number, Label>): Label {
  const w: Label[] = new Array(c.wires);
  for (const [wi, l] of inputLabels) w[wi] = l;
  let t = 0;
  c.gates.forEach((g, gi) => {
    if (g.op === "xor") w[g.out] = xorBytes(w[g.a], w[g.b]);
    else if (g.op === "not") w[g.out] = w[g.a];
    else {
      const row = gc.tables[t++][2 * lsb(w[g.a]) + lsb(w[g.b])];
      w[g.out] = xorBytes(H(w[g.a], w[g.b], gi), hexToBytes(row));
    }
  });
  return w[c.output];
}

/** Garbler: decode the evaluator's output label, refusing anything that is not one of the two real labels. */
export function decodeOutput(c: Circuit, secrets: GarblerSecrets, label: Label): number | null {
  const z = secrets.zero[c.output];
  const one = xorBytes(z, secrets.R);
  const same = (a: Label, b: Label) => a.length === b.length && a.every((v, i) => v === b[i]);
  if (same(label, z)) return 0;
  if (same(label, one)) return 1;
  return null;
}
