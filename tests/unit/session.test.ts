import { beforeEach, describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import { isReleased } from "@/lib/privacy/release";
import { ask, vote } from "@/lib/session/gate";
import { K, type SessionDoc } from "@/lib/session/model";
import {
  closeSession,
  countRewrite,
  createSession,
  currentJoinCode,
  hostAction,
  hostView,
  joinSession,
  joinWindowEndMs,
  joinWindowIndex,
  loadAndAdvance,
  loadSession,
  normaliseSettings,
  resolveJoinCode,
  SessionError,
  tokenHash,
} from "@/lib/session/service";
import { MemoryStore } from "@/lib/store/memory";

let clock = Date.now();
let store: MemoryStore;
beforeEach(() => {
  clock = Date.now();
  store = new MemoryStore(() => clock / 1000);
});

async function newSession() {
  return createSession({}, clock, store);
}

async function join(doc: SessionDoc, n: number) {
  const tokens: string[] = [];
  for (let i = 0; i < n; i++) tokens.push(await joinSession(doc, clock, store));
  return tokens;
}

const q = (text: string) => ({ bullets: [text], tag: "question" as const });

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
    for (const [i, t] of tokens.entries()) await ask(store, doc, tokenHash(t), q(`Question ${i}?`));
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

describe("sessions are live questions only", () => {
  it("the settings are the agree share and the questions per round, with defaults; anything else is ignored", () => {
    const s = normaliseSettings({ ...({ k: 1, privacyLevel: "high", expectedClassSize: 40, mode: "timed", timerSec: 300, prompt: "x" } as object) });
    expect(s).toEqual({ agreeShare: 0.5, perRound: 5 });
    expect(normaliseSettings({ agreeShare: 0.3, perRound: 8 })).toEqual({ agreeShare: 0.3, perRound: 8 });
    // Only the offered choices: anything else gets the default.
    expect(normaliseSettings({ perRound: 7 }).perRound).toBe(5);
    expect(normaliseSettings({ perRound: 1000 }).perRound).toBe(5);
  });

  it("a new session starts open for questions, with only the joined counter's ε spent", async () => {
    const { doc } = await newSession();
    expect(doc.gate.ended).toBe(false);
    expect(doc.gate.open).toEqual([]);
    expect(doc.budget.spent).toBe(CONFIG.epsilon.joined);
    const view = await hostView(doc, clock, store);
    expect(view.gate.approved).toEqual([]);
    expect(view.gate.approvals).toBe(0);
    expect(view.budget).toEqual({ spent: CONFIG.epsilon.joined });
  });

  it("ending the session deletes every waiting question and vote, and can only happen once", async () => {
    const { doc } = await newSession();
    const tokens = (await join(doc, 6)).map(tokenHash);
    for (const [i, t] of tokens.slice(0, 4).entries()) await ask(store, doc, t, q(`Question ${i}?`));
    const live = await hostAction(doc.id, { action: "start-vote" }, clock, store);
    // At least b go out; any kept back for the next vote wait in the pool.
    expect(live.gate.open.length).toBeGreaterThanOrEqual(CONFIG.mix.b);
    for (const t of tokens) await vote(store, live, t, live.gate.open[0].id, "a", clock);
    const ended = await hostAction(doc.id, { action: "end" }, clock, store);
    expect(ended.gate.ended).toBe(true);
    expect(ended.gate.open).toEqual([]);
    expect(await store.keys(K.gatePool(doc.id))).toEqual([]);
    expect(await store.keys(`s:${doc.id}:gate:votes:`)).toEqual([]);
    await expect(hostAction(doc.id, { action: "end" }, clock, store)).rejects.toBeInstanceOf(SessionError);
  });

  it("privacy checks are capped per device and per session", async () => {
    const { doc } = await newSession();
    const [t] = (await join(doc, 1)).map(tokenHash);
    for (let i = 0; i < CONFIG.rewritesPerDevice; i++) expect(await countRewrite(doc, t, store)).toBe(true);
    expect(await countRewrite(doc, t, store)).toBe(false);
    expect(await store.get(K.aiCalls(doc.id))).toBe(String(CONFIG.rewritesPerDevice));
  });
});
