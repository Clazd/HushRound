/**
 * Server B (F18 two-server tally, F19 garbled-circuit alert).
 *
 * Runs as a separate deployment (HUSHROUND_ROLE=b) with its own secret and
 * its own store. What it ever sees: shares relayed by Server A (uniformly
 * random numbers), and A's garbled tables and labels (random-looking). It
 * returns only its own NOISY sum share, or a garbled output label it can't
 * read itself.
 *
 * B protects the students on its own, without trusting A: it adds its own DP
 * noise, answers each (session, window) once, and keeps its own ε budget per
 * session.
 */
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import { CONFIG } from "../config";
import { pubToHex, x25519FromSeed, type X25519KeyPair } from "../crypto/ecies";
import { type Circuit, evaluate, type Label, LABEL_BYTES, thresholdCircuit, toBits } from "../crypto/garble";
import { type OtReceiver, otReceiverChoose, otReceiverFinish } from "../crypto/ot";
import { pointFromHex } from "../crypto/group";
import { randomId } from "../crypto/random";
import { addMod, openForB } from "../crypto/shares";
import { discreteLaplace } from "../privacy/noise";
import { serverSecret } from "../secret";
import { nowSec, type Store, withLock } from "../store";
import { type GcEvalRequest, type GcEvalResponse, type GcStartRequest, type GcStartResponse, ServerBError, type TallyRequest, type TallyResponse } from "./protocol";

const DAY_SEC = 86_400;

let cachedKeys: { secret: string; keys: X25519KeyPair } | null = null;
/** B's long-term key, derived from B's OWN server secret (never A's). */
export function serverBKeys(): X25519KeyPair {
  const secret = serverSecret();
  if (cachedKeys?.secret !== secret) {
    cachedKeys = { secret, keys: x25519FromSeed(hkdf(sha256, utf8ToBytes(secret), undefined, utf8ToBytes("hushround server B x25519"), 32)) };
  }
  return cachedKeys.keys;
}

export const serverBPublicKey = () => pubToHex(serverBKeys().pub);

let noiseSource: typeof discreteLaplace = discreteLaplace;
/** Tests only. */
export function setServerBNoise(fn: typeof discreteLaplace | null) {
  noiseSource = fn ?? discreteLaplace;
}

const ID = /^[A-Za-z0-9_-]{8,40}$/;

function checkRequest(req: TallyRequest) {
  if (!ID.test(String(req.sessionId))) throw new ServerBError("bad session");
  if (!Number.isInteger(req.windowId) || req.windowId < 1 || req.windowId > 10_000) throw new ServerBError("bad window");
  if (!(req.epsilon >= 0.01 && req.epsilon <= 1)) throw new ServerBError("bad epsilon");
  if (!Number.isInteger(req.width) || req.width < 1 || req.width > 4) throw new ServerBError("bad width");
  if (!Array.isArray(req.blobs) || req.blobs.length > 5000) throw new ServerBError("bad shares");
}

/**
 * Once per (session, window), within B's own budget. Charged BEFORE answering,
 * so a failed or repeated request can never buy a second noisy answer.
 */
async function chargeOnce(store: Store, req: TallyRequest): Promise<void> {
  const exp = nowSec() + DAY_SEC;
  const base = `b:${req.sessionId}`;
  if (!(await store.set(`${base}:w:${req.windowId}`, "1", exp, { nx: true }))) throw new ServerBError("This window was already counted", 409);
  await withLock(store, `${base}:eps`, async () => {
    const spent = Number((await store.get(`${base}:eps`)) ?? 0);
    if (spent + req.epsilon > CONFIG.epsilon.cap + 1e-9) throw new ServerBError("Server B's privacy budget for this session is used up", 409);
    await store.set(`${base}:eps`, String(Math.round((spent + req.epsilon) * 1e9) / 1e9), exp);
  });
}

/** Sum the relayed shares (duplicates dropped) and add B's own noise. */
function noisySums(req: TallyRequest): { sums: number[]; rejected: number[] } {
  const keys = serverBKeys();
  const sums = new Array<number>(req.width).fill(0);
  const seen = new Set<string>();
  const rejected: number[] = [];
  req.blobs.forEach((blob, idx) => {
    const v = typeof blob === "string" && !seen.has(blob) ? openForB(keys, req.sessionId, req.windowId, blob, req.width) : null;
    if (typeof blob === "string") seen.add(blob);
    if (!v) {
      rejected.push(idx);
      return;
    }
    v.forEach((x, i) => (sums[i] = addMod(sums[i], x)));
  });
  // Each device changes each value by at most 1: sensitivity 1 per value.
  return { sums: sums.map((s) => addMod(s, noiseSource(req.epsilon, 1) >>> 0)), rejected };
}

/** F18: B's noisy sum share. */
export async function bTally(store: Store, req: TallyRequest): Promise<TallyResponse> {
  checkRequest(req);
  await chargeOnce(store, req);
  return noisySums(req);
}

type StoredGc = { bits: number; receivers: { b: string; A: string; B: string; bit: number }[] };

/** F19 round 1: B fixes its input (noisy "lost" sum mod 2^W) and answers the OT. */
export async function bGcStart(store: Store, req: GcStartRequest): Promise<GcStartResponse> {
  checkRequest(req);
  if (req.bits !== CONFIG.twoServer.circuitBits) throw new ServerBError("bad circuit width");
  if (!Array.isArray(req.ot) || req.ot.length !== req.bits) throw new ServerBError("bad OT");
  await chargeOnce(store, req);
  const { sums, rejected } = noisySums(req);
  const y = sums[0] & ((1 << req.bits) - 1);
  const bits = toBits(y, req.bits);
  const receivers: StoredGc["receivers"] = [];
  const ot: string[] = [];
  for (let i = 0; i < req.bits; i++) {
    const r = otReceiverChoose(req.ot[i], bits[i]);
    if (!r) throw new ServerBError("bad OT");
    receivers.push({ b: r.state.b.toString(16), A: r.state.A.toHex(), B: r.state.B.toHex(), bit: bits[i] });
    ot.push(r.message);
  }
  const gcId = randomId(16);
  await store.set(`b:gc:${gcId}`, JSON.stringify({ bits: req.bits, receivers } satisfies StoredGc), nowSec() + 120);
  return { gcId, ot, rejected };
}

/** F19 round 2: B gets its labels by OT, evaluates, and returns only the output label. */
export async function bGcEval(store: Store, req: GcEvalRequest): Promise<GcEvalResponse> {
  if (typeof req.gcId !== "string" || !ID.test(req.gcId)) throw new ServerBError("bad request");
  const raw = await store.get(`b:gc:${req.gcId}`);
  if (!raw) throw new ServerBError("Unknown or expired evaluation", 404);
  await store.del(`b:gc:${req.gcId}`); // each garbled circuit is evaluated once
  const st = JSON.parse(raw) as StoredGc;
  const c: Circuit = thresholdCircuit(st.bits);
  const andGates = c.gates.filter((g) => g.op === "and").length;
  const hex16 = (h: unknown) => typeof h === "string" && /^[0-9a-f]+$/.test(h) && h.length === LABEL_BYTES * 2;
  if (
    !Array.isArray(req.tables) ||
    req.tables.length !== andGates ||
    !req.tables.every((t) => Array.isArray(t) && t.length === 4 && t.every(hex16)) ||
    !Array.isArray(req.labelsA) ||
    req.labelsA.length !== c.inputsA.length ||
    !req.labelsA.every(hex16) ||
    !Array.isArray(req.ot) ||
    req.ot.length !== c.inputsB.length ||
    !req.ot.every((p) => Array.isArray(p) && p.length === 2 && p.every(hex16))
  ) {
    throw new ServerBError("bad garbled circuit");
  }
  const labels = new Map<number, Label>();
  c.inputsA.forEach((w, i) => labels.set(w, hexToBytes(req.labelsA[i])));
  c.inputsB.forEach((w, i) => {
    const r = st.receivers[i];
    const A = pointFromHex(r.A);
    const B = pointFromHex(r.B);
    if (!A || !B) throw new ServerBError("bad OT state");
    const state: OtReceiver = { b: BigInt(`0x${r.b}`), A, B, bit: r.bit };
    labels.set(w, otReceiverFinish(state, req.ot[i]));
  });
  return { label: bytesToHex(evaluate(c, { tables: req.tables, outputPerm: 0 }, labels)) };
}
