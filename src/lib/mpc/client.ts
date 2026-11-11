/**
 * Server A's side of the two-server protocols (F18, F19).
 *
 * - `getServerB()`: an HTTP client for Server B when HUSHROUND_SERVER_B_URL is
 *   set (with HUSHROUND_AB_SECRET on both sides), or whatever a test installed.
 * - `twoServerTally()`: A's noisy sum + B's noisy sum.
 * - `garbledAlert()`: A garbles [(a + b mod 2^W) ≥ t], B evaluates, A decodes.
 */
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import { CONFIG } from "../config";
import { hmacHex } from "../crypto/hash";
import { decodeOutput, garble, labelFor, thresholdCircuit, toBits } from "../crypto/garble";
import { otSenderFinish, otSenderStart } from "../crypto/ot";
import { addMod, sumShares, toSigned } from "../crypto/shares";
import { discreteLaplace } from "../privacy/noise";
import { type ServerB, ServerBError } from "./protocol";

const g = globalThis as unknown as { __hushroundServerB?: ServerB | null };

/** HMAC over timestamp, path and body: proves the call comes from Server A. Opens no data. */
export function abSignature(secret: string, ts: string, path: string, body: string): string {
  return hmacHex(secret, `${ts}.${path}.${body}`);
}

function httpServerB(baseUrl: string, secret: string): ServerB {
  const call = async <T>(path: string, body: unknown): Promise<T> => {
    const text = body === undefined ? "" : JSON.stringify(body);
    const ts = String(Date.now());
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", "x-hr-ts": ts, "x-hr-mac": abSignature(secret, ts, path, text) },
      body: body === undefined ? undefined : text,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new ServerBError(data.error ?? `Server B answered ${res.status}`, res.status);
    return data;
  };
  return {
    publicKey: async () => (await call<{ key: string }>("/api/b/key", undefined)).key,
    tally: (req) => call("/api/b/tally", req),
    gcStart: (req) => call("/api/b/gc/start", req),
    gcEval: (req) => call("/api/b/gc/eval", req),
  };
}

export function getServerB(): ServerB | null {
  if (g.__hushroundServerB !== undefined) return g.__hushroundServerB;
  const url = process.env.HUSHROUND_SERVER_B_URL;
  const secret = process.env.HUSHROUND_AB_SECRET;
  g.__hushroundServerB = url && secret && secret.length >= 16 ? httpServerB(url, secret) : null;
  return g.__hushroundServerB;
}

/** Tests only. */
export function setServerB(b: ServerB | null | undefined) {
  if (b === undefined) delete g.__hushroundServerB;
  else g.__hushroundServerB = b;
}

let noiseSource: typeof discreteLaplace = discreteLaplace;
/** Tests only. */
export function setServerANoise(fn: typeof discreteLaplace | null) {
  noiseSource = fn ?? discreteLaplace;
}

export interface WindowShares {
  sessionId: string;
  windowId: number;
  epsilon: number;
  /** A's shares, one array per device: [lost, fast]. */
  a: number[][];
  /** B's shares, encrypted to B, in the same device order. */
  blobs: string[];
}

/** Keep only the devices whose B-share Server B could use, so both sums cover the same devices. */
function usedShares(a: number[][], rejected: unknown): number[][] {
  const drop = new Set(Array.isArray(rejected) ? rejected.filter((i) => Number.isInteger(i)) : []);
  return a.filter((_, i) => !drop.has(i));
}

/**
 * F18: each server sums its shares and adds its OWN noise at the full ε.
 * Neither server knows the other's noise, so neither (nor either one together
 * with the host) learns the exact total: to A the result is "true + B's
 * noise", to B it is "true + A's noise", both ε-DP.
 */
export async function twoServerTally(b: ServerB, w: WindowShares): Promise<number[]> {
  const width = 2;
  const res = await b.tally({ sessionId: w.sessionId, windowId: w.windowId, epsilon: w.epsilon, blobs: w.blobs, width });
  if (!Array.isArray(res.sums) || res.sums.length !== width) throw new ServerBError("bad answer from Server B", 502);
  const used = usedShares(w.a, res.rejected);
  return Array.from({ length: width }, (_, i) => {
    const mine = addMod(sumShares(used.map((v) => v[i])), noiseSource(w.epsilon, 1) >>> 0);
    return toSigned(addMod(mine, res.sums[i] >>> 0));
  });
}

/**
 * F19: A garbles f(x, t; y) = [(x + y mod 2^W) ≥ t], with x = A's noisy "lost"
 * sum share + offset and t = threshold + offset (the offset keeps negative
 * noise from wrapping). B gets its input labels by OT, evaluates, and returns
 * the output label; only A can decode it. Returns the one bit.
 */
export async function garbledAlert(b: ServerB, w: WindowShares, threshold: number): Promise<boolean> {
  const bits = CONFIG.twoServer.circuitBits;
  const mask = (1 << bits) - 1;
  const c = thresholdCircuit(bits);
  const { gc, secrets } = garble(c);
  const senders = c.inputsB.map(() => otSenderStart());
  const start = await b.gcStart({
    sessionId: w.sessionId,
    windowId: w.windowId,
    epsilon: w.epsilon,
    blobs: w.blobs,
    width: 2,
    bits,
    ot: senders.map((s) => s.message),
  });
  if (!Array.isArray(start.ot) || start.ot.length !== bits) throw new ServerBError("bad answer from Server B", 502);
  const offset = CONFIG.twoServer.offset;
  const x = addMod(addMod(sumShares(usedShares(w.a, start.rejected).map((v) => v[0])), noiseSource(w.epsilon, 1) >>> 0), offset) & mask;
  const t = Math.min(mask, Math.max(0, threshold + offset));
  const aBits = [...toBits(x, bits), ...toBits(t, bits)];
  const ot = c.inputsB.map((wire, i) => {
    const pair = otSenderFinish(senders[i].state, start.ot[i], labelFor(secrets, wire, 0), labelFor(secrets, wire, 1));
    if (!pair) throw new ServerBError("bad OT from Server B", 502);
    return pair;
  });
  const res = await b.gcEval({
    gcId: start.gcId,
    tables: gc.tables,
    labelsA: c.inputsA.map((wire, i) => bytesToHex(labelFor(secrets, wire, aBits[i]))),
    ot,
  });
  const bit = typeof res.label === "string" && /^[0-9a-f]{32}$/.test(res.label) ? decodeOutput(c, secrets, hexToBytes(res.label)) : null;
  if (bit === null) throw new ServerBError("Server B returned an invalid label", 502);
  return bit === 1;
}
