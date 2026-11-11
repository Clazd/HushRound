import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createPOST } from "@/app/api/sessions/route";
import { GET as hostGET, POST as hostPOST } from "@/app/api/sessions/[id]/host/route";
import { POST as joinPOST } from "@/app/api/join/route";
import { GET as studentGET } from "@/app/api/sessions/[id]/student/route";
import { POST as rewritePOST } from "@/app/api/sessions/[id]/rewrite/route";
import { GET as sealedGET, POST as sealedPOST } from "@/app/api/sessions/[id]/sealed/route";
import { buildSealedMessage, openSealedResults, prepareSealedSession, type PreparedSealed, WrongShares } from "@/lib/client/sealed";
import { addCiphertexts, addEncryptedNoise, decryptSigned, encryptVector, generateKeys, parseCiphertext, ZERO_TOTAL } from "@/lib/crypto/paillier";
import {
  combineShares,
  commentKeyPair,
  newSessionKey,
  NotEnoughShares,
  openComment,
  openKeyBox,
  SEALED_COMMENT_CHARS,
  sealComment,
  sealKeyBox,
  signPubFromSeed,
  signSealed,
  splitSessionKey,
  verifySealed,
} from "@/lib/crypto/sealed";
import { randomBytes } from "@/lib/crypto/random";
import { discreteLaplaceVariance } from "@/lib/privacy/noise";
import { isReleased } from "@/lib/privacy/release";
import type { SealedOpenerData } from "@/lib/session/sealed";
import { setSealedNoise, stopSealed } from "@/lib/session/sealed";
import { setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";
import { ctx, req, solved } from "./helpers";

const eq = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

describe("SP9 Shamir 2-of-3 (F16)", () => {
  it("can't open with one share, and opens with ANY two", async () => {
    const K = newSessionKey();
    const shares = await splitSessionKey(K);
    expect(new Set(shares).size).toBe(3);
    for (const one of shares) {
      await expect(combineShares([one])).rejects.toBeInstanceOf(NotEnoughShares);
      await expect(combineShares([one, one])).rejects.toBeInstanceOf(NotEnoughShares);
      await expect(combineShares([one, "hr1-garbage"])).rejects.toBeInstanceOf(NotEnoughShares);
    }
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 0],
    ]) {
      expect(eq(await combineShares([shares[a], shares[b]]), K)).toBe(true);
    }
    // Typed by hand: spaces and line breaks are forgiven.
    const spaced = shares[1].replace(/(.{6})/g, "$1 ");
    expect(eq(await combineShares([shares[0], spaced]), K)).toBe(true);
  });

  it("a single share reveals nothing: for one share, every key is equally possible", async () => {
    // Information-theoretic check on the first byte: the share byte is uniform whatever the secret.
    const counts = [new Map<number, number>(), new Map<number, number>()];
    for (let t = 0; t < 4000; t++) {
      const secret = new Uint8Array(32).fill(t % 2 === 0 ? 0 : 255);
      const [s1] = await splitSessionKey(secret);
      const byte = Buffer.from(s1.slice(4), "base64url")[0] >> 6; // 4 buckets
      const m = counts[t % 2];
      m.set(byte, (m.get(byte) ?? 0) + 1);
    }
    for (const m of counts) for (let b = 0; b < 4; b++) expect(m.get(b)! / 2000).toBeGreaterThan(0.2);
  });

  it("shares from another session don't open this one (the key box says no)", async () => {
    const K1 = newSessionKey();
    const K2 = newSessionKey();
    const box = sealKeyBox(K1, { v: 1 });
    const other = await splitSessionKey(K2);
    expect(openKeyBox(await combineShares([other[0], other[1]]), box)).toBeNull();
    const mine = await splitSessionKey(K1);
    expect(openKeyBox(await combineShares([mine[0], mine[2]]), box)).toEqual({ v: 1 });
  });
});

describe("SP9 sealed comments", () => {
  it("real and dummy blobs have the same length; only K opens them; signatures are checked", () => {
    const K = newSessionKey();
    const keys = commentKeyPair(K);
    const seed = randomBytes(32);
    const item = { bullets: ["The pacing in week 3 was too fast."], tag: "concern" as const };
    const sig = signSealed(seed, "sess1", item);
    const real = sealComment("sess1", keys.pub, { v: 1, kind: "real", item, sig });
    const dummy = sealComment("sess1", keys.pub, { v: 1, kind: "dummy" });
    expect(real.length).toBe(SEALED_COMMENT_CHARS);
    expect(dummy.length).toBe(SEALED_COMMENT_CHARS);
    expect(real).not.toContain("pacing");
    const opened = openComment("sess1", keys, real);
    expect(opened).toEqual({ v: 1, kind: "real", item, sig });
    expect(openComment("sess1", keys, dummy)).toEqual({ v: 1, kind: "dummy" });
    // Another key, or another session (AAD), opens nothing.
    expect(openComment("sess1", commentKeyPair(newSessionKey()), real)).toBeNull();
    expect(openComment("sess2", keys, real)).toBeNull();
    // Server signature (Ed25519) verifies, and fails for any change.
    const pub = signPubFromSeed(seed);
    expect(verifySealed(pub, "sess1", item, sig)).toBe(true);
    expect(verifySealed(pub, "sess1", { ...item, tag: "praise" }, sig)).toBe(false);
    expect(verifySealed(pub, "sess2", item, sig)).toBe(false);
  });
});

describe("SP10 Paillier tallies (F17)", () => {
  const { pub, priv } = generateKeys(1024);

  it("the decrypted noisy total matches the plaintext sum within the noise", () => {
    const scores = Array.from({ length: 40 }, (_, i) => (i % 5) + 1);
    let total = ZERO_TOTAL;
    for (const s of scores) total = addCiphertexts(pub, total, parseCiphertext(pub, encryptVector(pub, [s])[0])!);
    const plain = scores.reduce((a, b) => a + b, 0);
    // The homomorphic sum is exact.
    expect(decryptSigned(priv, total)).toBe(plain);
    // Encrypted noise (negative too) is added exactly: the only error left is the DP noise itself.
    for (const n of [-37, -1, 0, 1, 12]) expect(decryptSigned(priv, addEncryptedNoise(pub, total, n))).toBe(plain + n);
  });

  it("noise is drawn by the server and the total stays within its tail bound", () => {
    const doc = {
      settings: { privacyLevel: "standard" },
      budget: { spent: 1, cap: 5 },
      round: { phase: "writing" },
      sealed: { collecting: true, closedAt: null, paillier: pub, tally: [ZERO_TOTAL, ZERO_TOTAL, ZERO_TOTAL, ZERO_TOTAL, ZERO_TOTAL], totals: null },
    } as unknown as Parameters<typeof stopSealed>[0];
    const ratings = [
      [1, 5, 4, 3, 5],
      [1, 2, 2, 2, 2],
      [0, 0, 0, 0, 0],
    ];
    for (const r of ratings) {
      const enc = encryptVector(pub, r);
      doc.sealed!.tally = doc.sealed!.tally.map((t, i) => addCiphertexts(pub, t, parseCiphertext(pub, enc[i])!));
    }
    stopSealed(doc, Date.now());
    expect(doc.sealed!.tally).toEqual([]); // exact totals are gone
    expect(doc.budget.spent).toBeCloseTo(1 + 2.5);
    const dec = doc.sealed!.totals!.map((c) => decryptSigned(priv, c));
    const sd = Math.sqrt(discreteLaplaceVariance(0.5, 5));
    expect(Math.abs(dec[0] - 2)).toBeLessThan(40);
    expect(Math.abs(dec[1] - 7)).toBeLessThan(10 * sd);
  });

  it("rejects malformed ciphertexts", () => {
    const good = encryptVector(pub, [3])[0];
    expect(parseCiphertext(pub, good)).not.toBeNull();
    expect(parseCiphertext(pub, good.slice(1))).toBeNull();
    expect(parseCiphertext(pub, "0".repeat(good.length))).toBeNull();
    expect(parseCiphertext(pub, 3)).toBeNull();
  });
});

describe("SP9 + SP10 through the route handlers", () => {
  let prepared: PreparedSealed;
  let store: MemoryStore;
  beforeAll(async () => {
    prepared = await prepareSealedSession(Date.now() + 10 * 86400_000);
  }, 60_000);
  beforeEach(() => {
    store = new MemoryStore();
    setStore(store);
  });
  afterEach(() => {
    setSealedNoise(null);
    vi.restoreAllMocks();
  });

  async function create(unsealAfter: number) {
    const res = await createPOST(
      req("/api/sessions", {
        method: "POST",
        body: { ...(await solved("create")), settings: { mode: "sealed", k: 3, prompt: "End-of-term feedback" }, sealed: { ...prepared.request, unsealAfter } },
      }),
    );
    expect(res.status).toBe(201);
    const { id, hostKey } = await res.json();
    const auth = { authorization: `Bearer ${hostKey}` };
    const host = await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json();
    return { id, auth, code: host.joinCode as string, host };
  }

  async function student(id: string, code: string, text: string | null, ratings: number[] | null) {
    const join = await joinPOST(req("/api/join", { method: "POST", body: { code, ...(await solved("join")) } }));
    const { token } = await join.json();
    const h = { "x-device-token": token };
    const view = await (await studentGET(req(`/api/sessions/${id}/student`, { headers: h }), ctx(id))).json();
    expect(view.sealed.commentPub).toBe(prepared.request.commentPub);
    let comment = null;
    if (text) {
      const rw = await (await rewritePOST(req(`/api/sessions/${id}/rewrite`, { method: "POST", headers: h, body: { text } }), ctx(id))).json();
      expect(typeof rw.sealSig).toBe("string");
      comment = { item: { bullets: rw.preview.bullets, tag: rw.preview.tag }, sig: rw.sealSig };
    }
    const msg = buildSealedMessage(id, view.sealed, comment, ratings);
    const body = JSON.stringify(msg);
    const res = await sealedPOST(req(`/api/sessions/${id}/sealed`, { method: "POST", headers: h, body: msg }), ctx(id));
    expect(res.status).toBe(200);
    return { h, body, msg };
  }

  /** Joins and prepares a message, but doesn't send it. */
  async function lateDevice(id: string, code: string) {
    const join = await joinPOST(req("/api/join", { method: "POST", body: { code, ...(await solved("join")) } }));
    const { token } = await join.json();
    const h = { "x-device-token": token };
    const view = await (await studentGET(req(`/api/sessions/${id}/student`, { headers: h }), ctx(id))).json();
    return { h, msg: buildSealedMessage(id, view.sealed, null, [3, 3, 3, 3]) };
  }

  it("seals everything, opens only with two shares, and keeps data 7 days after opening", async () => {
    // Small noise here so the averages are checkable (the noise itself is tested above).
    setSealedNoise(() => 0);
    const unsealAfter = Date.now() + 10 * 86400_000;
    const { id, auth, code, host } = await create(unsealAfter);
    expect(host.sealed).toMatchObject({ collecting: true, serverShareReady: false });
    expect(host.expiresAt - Date.now()).toBeGreaterThan(59 * 86400_000);

    const texts = ["the week 3 pacing was too fast UNIQ1", "loved the worked examples UNIQ2", "more practice problems please UNIQ3", null, null];
    const ratings = [[5, 4, 3, 5], [4, 4, 4, 4], null, [2, 3, 1, 2], null];
    const bodies: string[] = [];
    for (let i = 0; i < texts.length; i++) bodies.push((await student(id, code, texts[i], ratings[i])).body);
    // Writers, raters and silent students send the same-size message.
    expect(new Set(bodies.map((b) => b.length)).size).toBe(1);

    // The server holds no plaintext comment and no plaintext score.
    const dump = store.dumpAll();
    for (const t of ["UNIQ1", "UNIQ2", "UNIQ3", "week 3", "practice"]) expect(dump).not.toContain(t);
    expect(dump).not.toContain(prepared.hostShare);
    expect(dump).not.toContain(prepared.repShare);
    expect(dump).not.toContain('"lambda"');

    // Nothing can be fetched while collecting.
    expect((await sealedGET(req(`/api/sessions/${id}/sealed`, { headers: auth }), ctx(id))).status).toBe(409);
    // Students can't read it at all.
    expect((await sealedGET(req(`/api/sessions/${id}/sealed`), ctx(id))).status).toBe(403);

    // Stop collecting (host action "end").
    const stopped = await (await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "end" } }), ctx(id))).json();
    expect(stopped.round.phase).toBe("sealed");
    expect(JSON.stringify(stopped)).not.toContain(prepared.request.serverShare);

    // Before the date: ciphertexts yes, server share no.
    const early = (await (await sealedGET(req(`/api/sessions/${id}/sealed`, { headers: auth }), ctx(id))).json()) as SealedOpenerData;
    expect(early.serverShare).toBeNull();
    expect(early.blobs).toHaveLength(5);
    expect(early.openedAt).toBeNull();
    // One share alone: refused.
    await expect(openSealedResults(early, [prepared.hostShare])).rejects.toBeInstanceOf(NotEnoughShares);
    // A share from another session: refused.
    const foreign = await prepareSealedSession(unsealAfter, 1024);
    await expect(openSealedResults(early, [prepared.hostShare, foreign.repShare])).rejects.toBeInstanceOf(WrongShares);

    // Early path: professor + class rep.
    const opened = await openSealedResults(early, [prepared.hostShare, prepared.repShare]);
    expect(opened.droppedSome).toBe(false);
    expect(opened.comments).toHaveLength(3);
    expect(opened.comments!.map((c) => c.bullets.join(" ")).join(" ")).toMatch(/UNIQ1[\s\S]*|UNIQ2/);
    expect(opened.ratingsStatus).toBe("ok");
    setSealedNoise(null);
    // Three raters: teaching (5+4+2)/3 = 3.7, materials 3.7, pace 2.7, overall 3.7.
    expect(Object.fromEntries(Object.entries(opened.averages!).map(([k, v]) => [k, v.display]))).toEqual({
      teaching: "~3.7",
      materials: "~3.7",
      pace: "~2.7",
      overall: "~3.7",
    });
    for (const v of Object.values(opened.averages!)) {
      expect(isReleased(v)).toBe(true);
      expect(v.value!).toBeGreaterThanOrEqual(1);
      expect(v.value!).toBeLessThanOrEqual(5);
    }
    expect(isReleased(opened.ratingCount)).toBe(true);

    // Reporting the early opening starts the 7-day clock for every key.
    expect((await sealedPOST(req(`/api/sessions/${id}/sealed`, { method: "POST", headers: auth, body: { action: "opened" } }), ctx(id))).status).toBe(200);
    for (const key of await store.keys(`s:${id}`)) expect(await store.ttl(key)).toBeLessThanOrEqual(7 * 86400 + 1);
    expect(await store.ttl(`s:${id}`)).toBeGreaterThan(6 * 86400);
  }, 60_000);

  it("after the date the server releases its share: professor + server and rep + server both open", async () => {
    // The date is one minute away; the clock is moved past it below (no race with slow machines).
    const { id, auth, code } = await create(Date.now() + 60_000);
    await student(id, code, "please post the slides earlier UNIQ4", [3, 3, 3, 3]);
    await student(id, code, "the labs were great UNIQ5", [5, 5, 5, 5]);
    await student(id, code, "too much reading UNIQ6", [2, 2, 2, 2]);
    await student(id, code, "more office hours UNIQ7", null);
    const late = await lateDevice(id, code);
    const realNow = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(realNow + 61_000);
    // Collection stopped by itself on the date (lazy transition).
    const data = (await (await sealedGET(req(`/api/sessions/${id}/sealed`, { headers: auth }), ctx(id))).json()) as SealedOpenerData;
    expect(data.serverShare).toBe(prepared.request.serverShare);
    expect(data.openedAt).not.toBeNull();
    for (const pair of [
      [prepared.hostShare, data.serverShare!],
      [prepared.repShare, data.serverShare!],
    ]) {
      const opened = await openSealedResults(data, pair);
      expect(opened.comments).toHaveLength(4);
    }
    // A device that joined but never sent can't send after the collection closed.
    expect((await sealedPOST(req(`/api/sessions/${id}/sealed`, { method: "POST", headers: late.h, body: late.msg }), ctx(id))).status).toBe(409);
  }, 60_000);

  it("below k nothing is shown, and a duplicate message from one device is ignored", async () => {
    setSealedNoise(() => 0);
    const { id, auth, code } = await create(Date.now() + 86400_000);
    const s = await student(id, code, "only one writer UNIQ8", [4, 4, 4, 4]);
    // Same device again: accepted silently, counted once.
    const again = await sealedPOST(req(`/api/sessions/${id}/sealed`, { method: "POST", headers: s.h, body: s.msg }), ctx(id));
    expect(again.status).toBe(200);
    await student(id, code, null, null);
    await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "end" } }), ctx(id));
    const data = (await (await sealedGET(req(`/api/sessions/${id}/sealed`, { headers: auth }), ctx(id))).json()) as SealedOpenerData;
    expect(data.blobs).toHaveLength(2);
    const opened = await openSealedResults(data, [prepared.hostShare, prepared.repShare]);
    expect(opened.comments).toBeNull();
    expect(opened.averages).toBeNull();
    expect(opened.ratingsStatus).toBe("below_k");
    setSealedNoise(null);
  }, 60_000);

  it("the sanity check discards totals that no honest class could produce", async () => {
    const { id, auth, code } = await create(Date.now() + 86400_000);
    for (let i = 0; i < 3; i++) await student(id, code, null, [3, 3, 3, 3]);
    // A cheater encrypts 1000 instead of a score (range checks are out of scope, §8.7).
    const join = await joinPOST(req("/api/join", { method: "POST", body: { code, ...(await solved("join")) } }));
    const { token } = await join.json();
    const h = { "x-device-token": token };
    const view = await (await studentGET(req(`/api/sessions/${id}/student`, { headers: h }), ctx(id))).json();
    const msg = buildSealedMessage(id, view.sealed, null, null);
    msg.tally = encryptVector(view.sealed.paillier, [1, 1000, 1000, 1000, 1000]);
    await sealedPOST(req(`/api/sessions/${id}/sealed`, { method: "POST", headers: h, body: msg }), ctx(id));
    await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "end" } }), ctx(id));
    const data = (await (await sealedGET(req(`/api/sessions/${id}/sealed`, { headers: auth }), ctx(id))).json()) as SealedOpenerData;
    const opened = await openSealedResults(data, [prepared.hostShare, prepared.repShare]);
    expect(opened.ratingsStatus).toBe("discarded");
    expect(opened.averages).toBeNull();
  }, 60_000);
});
