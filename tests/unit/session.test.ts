import { beforeEach, describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import { buildDoneBody, encodeFinalPayload, FINAL_PAYLOAD_CHARS } from "@/lib/mix/final-message";
import { signItem } from "@/lib/mix/sign";
import { isReleased } from "@/lib/privacy/release";
import type { PoolItem } from "@/lib/rewrite/types";
import { K, type SessionDoc } from "@/lib/session/model";
import {
  advance,
  closeSession,
  createSession,
  currentJoinCode,
  hostAction,
  hostView,
  joinSession,
  joinWindowEndMs,
  joinWindowIndex,
  loadAndAdvance,
  loadSession,
  resolveJoinCode,
  submitFinal,
  tokenHash,
} from "@/lib/session/service";
import { MemoryStore } from "@/lib/store/memory";
import { setClusterer } from "@/lib/voice";

let clock = Date.now();
let store: MemoryStore;
beforeEach(() => {
  clock = Date.now();
  store = new MemoryStore(() => clock / 1000);
  // Phase 1 behaviour: no clustering, every comment listed.
  setClusterer({ name: "none", cluster: async () => [] });
});

async function newSession(k = 5) {
  return createSession({ timerSec: 120, k, prompt: "What should I explain again?", individualComments: "always" }, clock, store);
}

async function join(doc: SessionDoc, n: number) {
  const tokens: string[] = [];
  for (let i = 0; i < n; i++) tokens.push(await joinSession(doc, clock, store));
  return tokens;
}

function real(doc: SessionDoc, round: number, item: PoolItem) {
  return encodeFinalPayload({ v: 1, kind: "real", item, sig: signItem(doc.id, round, item) });
}
const dummy = () => encodeFinalPayload({ v: 1, kind: "dummy" });

describe("SP1: sessions, joining, expiry", () => {
  it("stores only the host key hash and expires everything after 24 h", async () => {
    const { doc, hostKey } = await newSession();
    await join(doc, 3);
    await currentJoinCode(doc, clock, store);
    expect(store.dumpAll()).not.toContain(hostKey);
    for (const key of await store.keys("")) {
      const ttl = await store.ttl(key);
      expect(ttl, key).toBeGreaterThan(0);
      expect(ttl, key).toBeLessThanOrEqual(CONFIG.sessionTtlSec);
    }
    clock += CONFIG.sessionTtlSec * 1000 + 1000;
    expect(await store.keys("")).toEqual([]);
    expect(await loadSession(doc.id, store)).toBeNull();
  });

  it("Close & delete removes every key of the session immediately", async () => {
    const { doc } = await newSession();
    const tokens = await join(doc, 6);
    for (const t of tokens) await submitFinal(doc, tokenHash(t), 1, dummy(), store);
    expect((await store.keys(`s:${doc.id}`)).length).toBeGreaterThan(0);
    await closeSession(doc.id, store);
    expect(await store.keys(`s:${doc.id}`)).toEqual([]);
  });

  it("join codes rotate every 30 s, keep working 2 minutes after leaving the screen, then stop", async () => {
    const { doc } = await newSession();
    const a = await currentJoinCode(doc, clock, store);
    expect(a.code).toMatch(/^[A-Z2-9]{6}$/);
    expect((await resolveJoinCode(a.code, store))?.id).toBe(doc.id);
    expect((await resolveJoinCode(a.code.toLowerCase(), store))?.id).toBe(doc.id);
    clock = a.rotatesAt + 1;
    const b = await currentJoinCode(doc, clock, store);
    expect(b.code).not.toBe(a.code);
    // Scanned a little late: still the same session.
    clock += (CONFIG.joinCodeGraceSec - 10) * 1000;
    expect((await resolveJoinCode(a.code, store))?.id).toBe(doc.id);
    clock += 11_000;
    expect(await resolveJoinCode(a.code, store)).toBeNull();
    expect(await resolveJoinCode("NOPE00", store)).toBeNull();
  });

  it("joined count is released over geometric windows, never live", async () => {
    expect(joinWindowIndex(0)).toBe(0);
    expect(joinWindowIndex(joinWindowEndMs(0))).toBe(1);
    expect(joinWindowIndex(joinWindowEndMs(3) - 1)).toBe(3);
    const { doc } = await newSession();
    await join(doc, 10);
    let view = await hostView(doc, clock, store);
    expect(view.joined).toBeNull(); // nothing released before the first window closes
    clock += joinWindowEndMs(0) + 1;
    const fresh = (await loadAndAdvance(doc.id, clock, store))!;
    view = await hostView(fresh, clock, store);
    expect(isReleased(view.joined)).toBe(true);
    // The raw per-window count is gone once released.
    expect(await store.get(K.joinWindow(doc.id, 0))).toBeNull();
    // Joining more devices does not change the released value until the next window closes.
    await join(fresh, 5);
    const again = await hostView((await loadAndAdvance(doc.id, clock, store))!, clock, store);
    expect(again.joined).toEqual(view.joined);
  });
});

describe("SP3: timed mix, I'm done, k-threshold", () => {
  async function runRound(writers: number, nonWriters: number, k = 5) {
    const { doc } = await newSession(k);
    const tokens = await join(doc, writers + nonWriters);
    for (let i = 0; i < tokens.length; i++) {
      const payload =
        i < writers ? real(doc, 1, { bullets: [`Point number ${i}.`], tag: i % 2 ? "praise" : "confusion" }) : dummy();
      await submitFinal(doc, tokenHash(tokens[i]), 1, payload, store);
    }
    return { doc, tokens };
  }

  it("pool items carry no token, no timestamp, no order", async () => {
    const { doc, tokens } = await runRound(6, 2);
    const raw = await store.hvals(K.pool(doc.id, 1));
    expect(raw).toHaveLength(6);
    for (const r of raw) {
      expect(Object.keys(JSON.parse(r)).sort()).toEqual(["bullets", "tag"]);
    }
    const dump = await store.hvals(K.pool(doc.id, 1));
    for (const t of tokens) {
      expect(dump.join()).not.toContain(t);
      expect(dump.join()).not.toContain(tokenHash(t));
    }
    expect(dump.join()).not.toMatch(/\d{13}/); // no ms timestamps
  });

  it("writers and non-writers send identical-size requests", () => {
    const item: PoolItem = { bullets: ["The pace was too fast in part two.", "Please redo example 3."], tag: "suggestion" };
    const a = buildDoneBody(1, { v: 1, kind: "real", item, sig: "a".repeat(64) });
    const b = buildDoneBody(1, { v: 1, kind: "dummy" });
    expect(a.length).toBe(b.length);
    expect(Object.keys(JSON.parse(a))).toEqual(Object.keys(JSON.parse(b)));
    expect(JSON.parse(a).payload).toHaveLength(FINAL_PAYLOAD_CHARS);
    expect(JSON.parse(b).payload).toHaveLength(FINAL_PAYLOAD_CHARS);
  });

  it("drops dummies, unsigned text and second messages", async () => {
    const { doc } = await newSession();
    const [t1, t2, t3] = await join(doc, 3);
    await submitFinal(doc, tokenHash(t1), 1, real(doc, 1, { bullets: ["Real point."], tag: "praise" }), store);
    await submitFinal(doc, tokenHash(t1), 1, real(doc, 1, { bullets: ["Second try."], tag: "praise" }), store);
    await submitFinal(doc, tokenHash(t2), 1, dummy(), store);
    const forged = encodeFinalPayload({ v: 1, kind: "real", item: { bullets: ["Unchecked!"], tag: "concern" }, sig: "0".repeat(64) });
    await submitFinal(doc, tokenHash(t3), 1, forged, store);
    const pool = (await store.hvals(K.pool(doc.id, 1))).map((v) => JSON.parse(v));
    expect(pool).toEqual([{ bullets: ["Real point."], tag: "praise" }]);
  });

  it("releases one shuffled batch at the end, with released numbers only", async () => {
    const { doc } = await runRound(7, 3);
    clock = doc.round.closingEndsAt + 1;
    const fresh = (await loadAndAdvance(doc.id, clock, store))!;
    expect(fresh.round.phase).toBe("released");
    expect(await store.hvals(K.pool(doc.id, 1))).toEqual([]); // pool deleted
    const view = await hostView(fresh, clock, store);
    expect(view.batch?.items).toHaveLength(7);
    for (const it of view.batch!.items) expect(Object.keys(it).sort()).toEqual(["bullets", "tag"]);
    for (const r of Object.values(view.batch!.aggregates.tags)) expect(isReleased(r)).toBe(true);
    expect(fresh.budget.spent).toBeCloseTo(CONFIG.epsilon.joined + CONFIG.epsilon.tags);
  });

  it("below k, nothing is revealed and the comments are deleted", async () => {
    const { doc } = await runRound(4, 10, 5);
    clock = doc.round.closingEndsAt + 1;
    const fresh = (await loadAndAdvance(doc.id, clock, store))!;
    expect(fresh.round.phase).toBe("below_k");
    expect(await store.hvals(K.pool(doc.id, 1))).toEqual([]);
    expect(await store.get(K.batch(doc.id, 1))).toBeNull();
    const view = await hostView(fresh, clock, store);
    expect(view.batch).toBeNull();
    expect(JSON.stringify(view)).not.toContain("Point number");
  });

  it("rejects final messages after the round has ended", async () => {
    const { doc } = await newSession();
    const [t] = await join(doc, 1);
    clock = doc.round.closingEndsAt + 1;
    const fresh = (await loadAndAdvance(doc.id, clock, store))!;
    await expect(submitFinal(fresh, tokenHash(t), 1, dummy(), store)).rejects.toThrow(/ended/);
  });

  it("pause, resume and end early move the timer correctly", async () => {
    const { doc } = await newSession();
    clock += 10_000;
    let d = await hostAction(doc.id, { action: "pause" }, clock, store);
    expect(d.round.pausedRemainingMs).toBe(110_000);
    clock += 500_000; // long pause: nothing advances
    d = (await loadAndAdvance(doc.id, clock, store))!;
    expect(d.round.phase).toBe("writing");
    d = await hostAction(doc.id, { action: "resume" }, clock, store);
    expect(d.round.writingEndsAt).toBe(clock + 110_000);
    d = await hostAction(doc.id, { action: "end" }, clock, store);
    expect(d.round.phase).toBe("closing");
    expect(d.round.closingEndsAt).toBe(clock + CONFIG.closingGraceSec * 1000);
  });

  it("freezes numbers once the ε cap is reached", async () => {
    const { doc } = await newSession(3);
    let d = doc;
    // joined (1.0) + 8 rounds × 0.5 = 5.0; the 9th round must be frozen.
    for (let round = 1; round <= 9; round++) {
      const tokens = await join(d, 3);
      for (const t of tokens) {
        await submitFinal(d, tokenHash(t), round, real(d, round, { bullets: ["Fine."], tag: "praise" }), store);
      }
      clock = d.round.closingEndsAt + 1;
      d = (await loadAndAdvance(d.id, clock, store))!;
      expect(d.round.phase).toBe("released");
      const view = await hostView(d, clock, store);
      expect(view.batch!.aggregates.fresh).toBe(round <= 8);
      expect(d.budget.spent).toBeLessThanOrEqual(d.budget.cap);
      if (round < 9) d = await hostAction(d.id, { action: "next" }, clock, store);
    }
  });
});

describe("advance()", () => {
  it("goes writing → closing → released in one call when both are due", async () => {
    const { doc } = await newSession(3);
    const tokens = await join(doc, 3);
    for (const t of tokens) await submitFinal(doc, tokenHash(t), 1, real(doc, 1, { bullets: ["Ok."], tag: "praise" }), store);
    const d = (await loadSession(doc.id, store))!;
    expect(await advance(store, d, d.round.writingEndsAt + CONFIG.closingGraceSec * 1000 + 1)).toBe(true);
    expect(d.round.phase).toBe("released");
  });
});
