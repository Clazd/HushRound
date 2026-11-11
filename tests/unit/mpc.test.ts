import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pubFromHex } from "@/lib/crypto/ecies";
import { decodeOutput, evalPlain, evaluate, garble, labelFor, thresholdCircuit, toBits } from "@/lib/crypto/garble";
import { otReceiverChoose, otReceiverFinish, otSenderFinish, otSenderStart } from "@/lib/crypto/ot";
import { addMod, openForB, sealForB, splitShare, sumShares, toSigned } from "@/lib/crypto/shares";
import { abSignature, garbledAlert, setServerANoise, setServerB, twoServerTally } from "@/lib/mpc/client";
import type { ServerB } from "@/lib/mpc/protocol";
import { bGcEval, bGcStart, bTally, serverBKeys, serverBPublicKey, setServerBNoise } from "@/lib/mpc/server-b";
import { POST as bTallyPOST } from "@/app/api/b/tally/route";
import { createSession, joinSession, loadAndAdvance, hostView } from "@/lib/session/service";
import { shareReport } from "@/lib/session/live";
import { isReleased } from "@/lib/privacy/release";
import { setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";

/** Server B in this process, with its OWN store (never A's). */
function inProcessB(store: MemoryStore): ServerB {
  return {
    publicKey: async () => serverBPublicKey(),
    tally: (r) => bTally(store, JSON.parse(JSON.stringify(r))),
    gcStart: (r) => bGcStart(store, JSON.parse(JSON.stringify(r))),
    gcEval: (r) => bGcEval(store, JSON.parse(JSON.stringify(r))),
  };
}

/** Chi-square over 16 buckets of the top 4 bits; 30.58 is the 0.99 quantile for 15 dof. */
function chiSquareTop4(values: number[]): number {
  const counts = new Array(16).fill(0);
  for (const v of values) counts[v >>> 28]++;
  const e = values.length / 16;
  return counts.reduce((s, c) => s + (c - e) ** 2 / e, 0);
}

afterEach(() => {
  setServerANoise(null);
  setServerBNoise(null);
  setServerB(undefined);
});

describe("SP11 additive shares (F18)", () => {
  it("shares rebuild the value, and sums of shares are shares of the sum", () => {
    for (const x of [0, 1, 7, 255, 2 ** 32 - 1]) {
      const [a, b] = splitShare(x);
      expect(addMod(a, b)).toBe(x >>> 0);
    }
    const xs = Array.from({ length: 50 }, (_, i) => i % 2);
    const pairs = xs.map((x) => splitShare(x));
    expect(addMod(sumShares(pairs.map((p) => p[0])), sumShares(pairs.map((p) => p[1])))).toBe(25);
    expect(toSigned(addMod(25, -30 >>> 0))).toBe(-5);
  });

  it("each server alone sees only random-looking numbers, whether the student tapped or not", () => {
    for (const x of [0, 1]) {
      const pairs = Array.from({ length: 8000 }, () => splitShare(x));
      expect(chiSquareTop4(pairs.map((p) => p[0]))).toBeLessThan(30.58);
      expect(chiSquareTop4(pairs.map((p) => p[1]))).toBeLessThan(30.58);
      // Low bit: half and half, so not even parity leaks.
      const odd = pairs.filter((p) => p[1] & 1).length / pairs.length;
      expect(Math.abs(odd - 0.5)).toBeLessThan(0.03);
    }
  });

  it("B's share travels encrypted to B, bound to the session and window", () => {
    const pub = pubFromHex(serverBPublicKey())!;
    const blob = sealForB(pub, "sessAAAA1", 3, [123, 456]);
    expect(openForB(serverBKeys(), "sessAAAA1", 3, blob, 2)).toEqual([123, 456]);
    expect(openForB(serverBKeys(), "sessAAAA1", 4, blob, 2)).toBeNull();
    expect(openForB(serverBKeys(), "sessBBBB1", 3, blob, 2)).toBeNull();
  });
});

describe("SP11 two-server tally", () => {
  function phones(taps: number[][]) {
    const pub = pubFromHex(serverBPublicKey())!;
    const a: number[][] = [];
    const blobs: string[] = [];
    for (const [lost, fast] of taps) {
      const [la, lb] = splitShare(lost);
      const [fa, fb] = splitShare(fast);
      a.push([la, fa]);
      blobs.push(sealForB(pub, "sessTally1", 1, [lb, fb]));
    }
    return { a, blobs };
  }

  it("the combined result is correct (noise off), and noisy within its bound (noise on)", async () => {
    const taps = Array.from({ length: 40 }, (_, i) => [i % 4 === 0 ? 1 : 0, i % 5 === 0 ? 1 : 0]);
    const truth = [10, 8];
    setServerANoise(() => 0);
    setServerBNoise(() => 0);
    const { a, blobs } = phones(taps);
    const b = inProcessB(new MemoryStore());
    expect(await twoServerTally(b, { sessionId: "sessTally1", windowId: 1, epsilon: 0.1, a, blobs })).toEqual(truth);

    setServerANoise(null);
    setServerBNoise(null);
    const errs: number[] = [];
    for (let w = 0; w < 9; w++) {
      const pub = pubFromHex(serverBPublicKey())!;
      const blobsW = a.map((_, i) => sealForB(pub, "sessTally1", w + 2, [taps[i][0] - a[i][0], taps[i][1] - a[i][1]].map((v) => v >>> 0)));
      const [lost] = await twoServerTally(b, { sessionId: "sessTally1", windowId: w + 2, epsilon: 0.5, a, blobs: blobsW });
      errs.push(lost - truth[0]);
    }
    // Two independent discrete Laplace(scale 2) noises: mean ~0, and nowhere near the 2^32 range.
    // (9 windows × ε 0.5 + 0.1 fits Server B's own cap of 5.)
    expect(Math.abs(errs.reduce((x, y) => x + y, 0) / errs.length)).toBeLessThan(6);
    expect(errs.every((e) => Math.abs(e) < 40)).toBe(true);
  });

  it("a broken phone can't corrupt the count: B reports what it rejected and A drops those", async () => {
    setServerANoise(() => 0);
    setServerBNoise(() => 0);
    const { a, blobs } = phones([[1, 0], [1, 0], [0, 1], [1, 1]]);
    blobs[1] = blobs[0]; // a duplicate
    blobs[2] = "x".repeat(blobs[2].length); // junk
    const res = await twoServerTally(inProcessB(new MemoryStore()), { sessionId: "sessTally1", windowId: 1, epsilon: 0.1, a, blobs });
    expect(res).toEqual([2, 1]); // devices 0 and 3 only
  });

  it("Server B answers each window once and keeps its own ε budget", async () => {
    const store = new MemoryStore();
    const { blobs } = phones([[1, 0]]);
    const req = { sessionId: "sessTally1", windowId: 1, epsilon: 1, blobs, width: 2 };
    await bTally(store, req);
    await expect(bTally(store, req)).rejects.toThrow(/already counted/);
    for (let w = 2; w <= 5; w++) await bTally(store, { ...req, windowId: w });
    await expect(bTally(store, { ...req, windowId: 6 })).rejects.toThrow(/budget/);
  });

  it("Server B only answers calls signed by Server A", async () => {
    process.env.HUSHROUND_ROLE = "b";
    process.env.HUSHROUND_AB_SECRET = "ab-secret-ab-secret-ab-secret";
    setStore(new MemoryStore());
    try {
      const body = JSON.stringify({ sessionId: "sessTally1", windowId: 1, epsilon: 0.1, blobs: [], width: 2 });
      const ts = String(Date.now());
      const make = (mac: string, t = ts) =>
        new Request("http://b/api/b/tally", { method: "POST", body, headers: { "x-hr-ts": t, "x-hr-mac": mac } });
      expect((await bTallyPOST(make("0".repeat(64)))).status).toBe(403);
      expect((await bTallyPOST(make(abSignature("ab-secret-ab-secret-ab-secret", String(Date.now() - 120_000), "/api/b/tally", body), String(Date.now() - 120_000)))).status).toBe(403);
      expect((await bTallyPOST(make(abSignature("ab-secret-ab-secret-ab-secret", ts, "/api/b/tally", body)))).status).toBe(200);
      delete process.env.HUSHROUND_ROLE;
      expect((await bTallyPOST(make(abSignature("ab-secret-ab-secret-ab-secret", ts, "/api/b/tally", body)))).status).toBe(404);
    } finally {
      delete process.env.HUSHROUND_ROLE;
      delete process.env.HUSHROUND_AB_SECRET;
    }
  });
});

describe("SP12 garbled-circuit alert (F19, demo)", () => {
  it("is clearly labelled as a demo", () => {
    for (const f of ["src/lib/crypto/garble.ts", "src/lib/crypto/ot.ts"]) {
      expect(readFileSync(path.resolve(__dirname, "../..", f), "utf8")).toMatch(/DEMO ONLY/);
    }
  });

  it("the 8-bit circuit (plan §8.9) matches plaintext for every (a, b) and several thresholds", () => {
    const c = thresholdCircuit(8);
    expect(c.gates.filter((g) => g.op === "and")).toHaveLength(15); // 7 adder + 8 comparator
    for (const t of [0, 1, 77, 128, 200, 255]) {
      for (let x = 0; x < 256; x++) {
        for (let y = 0; y < 256; y++) {
          const want = (x + y) % 256 >= t ? 1 : 0;
          if (evalPlain(c, [...toBits(x, 8), ...toBits(t, 8)], toBits(y, 8)) !== want) throw new Error(`plain mismatch ${x} ${y} ${t}`);
        }
      }
    }
  });

  it("the GARBLED 8-bit circuit matches plaintext for all 65,536 input pairs", () => {
    const c = thresholdCircuit(8);
    for (const t of [3, 130]) {
      // One garbling, evaluated on every input pair (only possible in a test, which holds all labels).
      const { gc, secrets } = garble(c);
      for (let x = 0; x < 256; x++) {
        const aBits = [...toBits(x, 8), ...toBits(t, 8)];
        for (let y = 0; y < 256; y++) {
          const yBits = toBits(y, 8);
          const labels = new Map<number, Uint8Array>();
          c.inputsA.forEach((w, i) => labels.set(w, labelFor(secrets, w, aBits[i])));
          c.inputsB.forEach((w, i) => labels.set(w, labelFor(secrets, w, yBits[i])));
          const bit = decodeOutput(c, secrets, evaluate(c, gc, labels));
          if (bit !== ((x + y) % 256 >= t ? 1 : 0)) throw new Error(`garbled mismatch ${x} ${y} ${t}`);
        }
      }
    }
  }, 60_000);

  it("a forged output label is refused", () => {
    const c = thresholdCircuit(8);
    const { secrets } = garble(c);
    expect(decodeOutput(c, secrets, new Uint8Array(16))).toBeNull();
  });

  it("oblivious transfer gives the receiver exactly the chosen message", () => {
    const m0 = new Uint8Array(16).fill(0xaa);
    const m1 = new Uint8Array(16).fill(0x55);
    for (const bit of [0, 1]) {
      const s = otSenderStart();
      const r = otReceiverChoose(s.message, bit)!;
      const cts = otSenderFinish(s.state, r.message, m0, m1)!;
      expect(otReceiverFinish(r.state, cts)).toEqual(bit ? m1 : m0);
      // The other message stays hidden: decrypting it with the receiver's key gives garbage.
      const other = otReceiverFinish({ ...r.state, bit: 1 - bit }, cts);
      expect(other).not.toEqual(bit ? m0 : m1);
    }
  });

  it("the full protocol between the two servers (10-bit circuit with OT) matches plaintext", async () => {
    setServerANoise(() => 0);
    setServerBNoise(() => 0);
    const pub = pubFromHex(serverBPublicKey())!;
    const b = inProcessB(new MemoryStore());
    let windowId = 1;
    for (const [lostCount, n, threshold] of [
      [0, 10, 3],
      [2, 10, 3],
      [3, 10, 3],
      [9, 30, 9],
      [8, 30, 9],
      [30, 30, 30],
      [120, 300, 90],
    ]) {
      const a: number[][] = [];
      const blobs: string[] = [];
      for (let i = 0; i < n; i++) {
        const [la, lb] = splitShare(i < lostCount ? 1 : 0);
        const [fa, fb] = splitShare(0);
        a.push([la, fa]);
        blobs.push(sealForB(pub, "sessAlert1", windowId, [lb, fb]));
      }
      const yes = await garbledAlert(b, { sessionId: "sessAlert1", windowId, epsilon: 0.1, a, blobs }, threshold);
      expect(yes, `${lostCount}/${n} vs ${threshold}`).toBe(lostCount >= threshold);
      windowId++;
    }
  }, 60_000);

  it("negative noise doesn't wrap around (offset)", async () => {
    setServerANoise(() => -40);
    setServerBNoise(() => -40);
    const pub = pubFromHex(serverBPublicKey())!;
    const [la, lb] = splitShare(0);
    const a = [[la, 0], ...Array.from({ length: 4 }, () => [0, 0])];
    const blobs = [sealForB(pub, "sessAlert2", 1, [lb, 0]), ...Array.from({ length: 4 }, () => sealForB(pub, "sessAlert2", 1, [0, 0]))];
    // Noisy count −80 must read as "below 1", not as a huge number.
    expect(await garbledAlert(inProcessB(new MemoryStore()), { sessionId: "sessAlert2", windowId: 1, epsilon: 0.1, a, blobs }, 1)).toBe(false);
  });
});

describe("SP11 + SP12 in a live session", () => {
  let store: MemoryStore;
  beforeEach(() => {
    store = new MemoryStore();
    setStore(store);
  });

  async function run(tally: "two-server" | "alert", lostTaps: number, devices: number) {
    const bStore = new MemoryStore();
    setServerB(inProcessB(bStore));
    setServerANoise(() => 0);
    setServerBNoise(() => 0);
    const t0 = Date.now();
    const { doc } = await createSession({ mode: "live", liveTally: tally, alertPercent: 30 }, t0, store, { serverBKey: serverBPublicKey() });
    const pub = pubFromHex(doc.live!.serverBKey)!;
    const tokens: string[] = [];
    for (let i = 0; i < devices; i++) tokens.push(await joinSession(doc, t0, store));
    for (let i = 0; i < devices; i++) {
      const [la, lb] = splitShare(i < lostTaps ? 1 : 0);
      const [fa, fb] = splitShare(0);
      const { tokenHash } = await import("@/lib/session/service");
      await shareReport(store, doc, tokenHash(tokens[i]), 1, [la, fa], sealForB(pub, doc.id, 1, [lb, fb]));
    }
    // Server A's store holds only random numbers and ciphertext: no token, no tap.
    const dump = store.dumpAll();
    expect(dump).not.toMatch(/"a":\[1,0\]|"a":\[0,0\]/);
    const after = await loadAndAdvance(doc.id, t0 + 61_000, store);
    return { after: after!, bStore, view: await hostView(after!, t0 + 61_000, store) };
  }

  it("two-server mode releases noisy counts through the pipeline", async () => {
    const { after, view } = await run("two-server", 6, 12);
    expect(after.live!.releases).toHaveLength(1);
    expect(after.live!.releases[0].lost.display).toBe("~6");
    expect(isReleased(view.live!.releases[0].lost)).toBe(true);
    expect(await store.keys(`s:${after.id}:live:1:shares`)).toEqual([]); // shares deleted after counting
  });

  it("alert mode reveals only yes/no", async () => {
    const yes = await run("alert", 5, 12); // 5 ≥ ceil(30% of 12) = 4
    expect(yes.after.live!.alerts).toEqual([{ alert: true, percent: 30 }]);
    expect(yes.after.live!.releases).toEqual([]);
    expect(JSON.stringify(yes.view)).not.toMatch(/"lost"|"fast"/);
    const no = await run("alert", 3, 12);
    expect(no.after.live!.alerts).toEqual([{ alert: false, percent: 30 }]);
  });

  it("refuses two-server mode when Server B isn't set up", async () => {
    await expect(createSession({ mode: "live", liveTally: "alert" }, Date.now(), store, {})).rejects.toThrow(/Server B/);
  });
});

describe("one server by default (owner's decision)", () => {
  it("offers the two-server options only when a Server B is configured", async () => {
    const { GET } = await import("@/app/api/features/route");
    setServerB(null);
    expect(await (await GET()).json()).toEqual({ twoServer: false });
    setServerB(inProcessB(new MemoryStore()));
    expect(await (await GET()).json()).toEqual({ twoServer: true });
  });
});
