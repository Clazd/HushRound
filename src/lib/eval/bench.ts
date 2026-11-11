/**
 * §13 "HE vs MPC" and "GC, PSI" benchmarks. Runs in Node (eval/he-vs-mpc.ts)
 * and in the browser (/lab), so the phone numbers come from a real phone.
 * Everything runs locally; nothing is sent anywhere.
 */
import { newX25519 } from "../crypto/ecies";
import { decodeOutput, evaluate, garble, labelFor, thresholdCircuit, toBits } from "../crypto/garble";
import { otReceiverChoose, otReceiverFinish, otSenderFinish, otSenderStart } from "../crypto/ot";
import { addCiphertexts, decryptSigned, encryptVector, generateKeys, parseCiphertext, ZERO_TOTAL } from "../crypto/paillier";
import { blindTopics, newPsiSecret, psiResult, reblind } from "../crypto/psi";
import { addMod, openForB, sealForB, splitShare, sumShares } from "../crypto/shares";

const now = () => globalThis.performance.now();
const tick = () => new Promise((r) => setTimeout(r, 0));

export interface BenchResult {
  method: string;
  /** One-off setup on the host's device (ms). */
  setupMs: number | null;
  /** Work on the student's device per vote (ms). */
  deviceMsPerVote: number;
  /** Work on the server(s) per vote (ms). */
  serverMsPerVote: number;
  /** Opening the result (ms). */
  finishMs: number;
  /** Request size per vote (bytes). */
  bytesPerVote: number;
  correct: boolean;
}

/** F17 vs F18 for `votes` votes of 5 values each (a count + 4 criteria, as in Sealed mode). */
export async function benchTallies(votes = 20, paillierBits = 2048, progress?: (msg: string) => void): Promise<BenchResult[]> {
  const ratings = Array.from({ length: votes }, (_, i) => [1, 1 + (i % 5), 1 + ((i * 3) % 5), 1 + ((i * 7) % 5), 1 + ((i * 2) % 5)]);
  const truth = ratings[0].map((_, j) => ratings.reduce((s, r) => s + r[j], 0));

  progress?.("Paillier: generating keys…");
  await tick();
  let t = now();
  const { pub, priv } = generateKeys(paillierBits);
  const keygen = now() - t;
  progress?.("Paillier: encrypting votes…");
  await tick();
  t = now();
  const encrypted = ratings.map((r) => encryptVector(pub, r));
  const encMs = (now() - t) / votes;
  t = now();
  let totals = ratings[0].map(() => ZERO_TOTAL);
  for (const vote of encrypted) totals = totals.map((tot, j) => addCiphertexts(pub, tot, parseCiphertext(pub, vote[j])!));
  const heServer = (now() - t) / votes;
  t = now();
  const heOut = totals.map((c) => decryptSigned(priv, c));
  const heFinish = now() - t;

  progress?.("Two servers: splitting votes…");
  await tick();
  const b = newX25519();
  t = now();
  const sent = ratings.map((r) => {
    const pairs = r.map((v) => splitShare(v));
    return { a: pairs.map((p) => p[0]), blob: sealForB(b.pub, "benchSession", 1, pairs.map((p) => p[1])) };
  });
  const mpcDevice = (now() - t) / votes;
  t = now();
  const aSums = ratings[0].map((_, j) => sumShares(sent.map((s) => s.a[j])));
  const bShares = sent.map((s) => openForB(b, "benchSession", 1, s.blob, 5)!);
  const bSums = ratings[0].map((_, j) => sumShares(bShares.map((s) => s[j])));
  const mpcServer = (now() - t) / votes;
  t = now();
  const mpcOut = aSums.map((a, j) => addMod(a, bSums[j]));
  const mpcFinish = now() - t;

  return [
    {
      method: `Paillier HE (F17), ${paillierBits}-bit key`,
      setupMs: keygen,
      deviceMsPerVote: encMs,
      serverMsPerVote: heServer,
      finishMs: heFinish,
      bytesPerVote: encrypted[0].join("").length,
      correct: heOut.every((v, j) => v === truth[j]),
    },
    {
      method: "Two-server additive shares (F18)",
      setupMs: null,
      deviceMsPerVote: mpcDevice,
      serverMsPerVote: mpcServer,
      finishMs: mpcFinish,
      bytesPerVote: JSON.stringify(sent[0]).length,
      correct: mpcOut.every((v, j) => v === truth[j]),
    },
  ];
}

/** F19: one full garbled-circuit evaluation with OT (10-bit), timed, checked against plaintext. */
export function benchGarbled(runs = 20): { msPerRun: number; tableBytes: number; correct: number; runs: number } {
  const bits = 10;
  const c = thresholdCircuit(bits);
  let correct = 0;
  let tableBytes = 0;
  const t = now();
  for (let i = 0; i < runs; i++) {
    const x = (i * 97) % 1024;
    const y = (i * 389 + 5) % 1024;
    const th = (i * 211) % 1024;
    const { gc, secrets } = garble(c);
    tableBytes = gc.tables.length * 4 * 16;
    const yBits = toBits(y, bits);
    const labels = new Map<number, Uint8Array>();
    const aBits = [...toBits(x, bits), ...toBits(th, bits)];
    c.inputsA.forEach((w, k) => labels.set(w, labelFor(secrets, w, aBits[k])));
    c.inputsB.forEach((w, k) => {
      const s = otSenderStart();
      const r = otReceiverChoose(s.message, yBits[k])!;
      const pair = otSenderFinish(s.state, r.message, labelFor(secrets, w, 0), labelFor(secrets, w, 1))!;
      labels.set(w, otReceiverFinish(r.state, pair));
    });
    const bit = decodeOutput(c, secrets, evaluate(c, gc, labels));
    if (bit === ((x + y) % 1024 >= th ? 1 : 0)) correct++;
  }
  return { msPerRun: (now() - t) / runs, tableBytes, correct, runs };
}

/** F20: one comparison of 5 vs 5 topics, both sides, checked against plaintext. */
export function benchPsi(runs = 10): { msPerSide: number; correct: number; runs: number } {
  const topics = Array.from({ length: 30 }, (_, i) => `Slide ${i + 1}`);
  let correct = 0;
  const t = now();
  for (let i = 0; i < runs; i++) {
    const mine = topics.filter((_, j) => (j * 7 + i) % 6 === 0).slice(0, 5);
    const theirs = topics.filter((_, j) => (j * 5 + i) % 6 === 0).slice(0, 5);
    const a = newPsiSecret();
    const b = newPsiSecret();
    const a1 = blindTopics("benchsalt-123456", a, mine);
    const b1 = blindTopics("benchsalt-123456", b, theirs);
    const a2 = reblind(b, a1)!;
    const b2 = reblind(a, b1)!;
    const got = psiResult("items", mine, a2, b2).items!;
    const want = mine.filter((x) => theirs.includes(x));
    if (JSON.stringify(got) === JSON.stringify(want)) correct++;
  }
  return { msPerSide: (now() - t) / runs / 2, correct, runs };
}
