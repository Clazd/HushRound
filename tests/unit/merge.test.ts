import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import { selectBatch } from "@/lib/mix/pool";
import { checkGrouping, localGroups, setGroupFn } from "@/lib/rewrite/merge";
import { ask, hostGateView, setGateNoise, setPoolKeep, vote } from "@/lib/session/gate";
import type { SessionDoc } from "@/lib/session/model";
import { createSession, type HostAction, hostAction, joinSession, tokenHash } from "@/lib/session/service";
import { setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";

let store: MemoryStore;
beforeEach(() => {
  store = new MemoryStore();
  setStore(store);
  setPoolKeep(0);
});
afterEach(() => {
  setGateNoise(null);
  setPoolKeep(null);
  setGroupFn(null);
});

const q = (text: string) => ({ bullets: [text], tag: "question" as const });
const act = (id: string, action: HostAction["action"], now: number) => hostAction(id, { action }, now, store);
const texts = (d: SessionDoc) => d.gate.open.map((o) => o.bullets[0]).sort();

async function gateSession(devices: number) {
  const { doc } = await createSession({}, Date.now(), store);
  const tokens: string[] = [];
  for (let i = 0; i < devices; i++) tokens.push(tokenHash(await joinSession(doc, doc.createdAt, store)));
  return { doc, tokens, t0: doc.createdAt };
}

describe("merging similar questions before a vote", () => {
  it("without AI, exact repeats (ignoring case, punctuation, spacing) become one card", async () => {
    const { doc, tokens, t0 } = await gateSession(8);
    await ask(store, doc, tokens[0], q("Can you explain slide 23?"));
    await ask(store, doc, tokens[1], q("can you explain   slide 23"));
    await ask(store, doc, tokens[2], q("What is a mix network?"));
    await ask(store, doc, tokens[3], q("When is the project due?"));
    const d = await act(doc.id, "start-vote", t0 + 1);
    expect(d.gate.open).toHaveLength(3);
    expect(texts(d).filter((t) => /slide 23/i.test(t))).toHaveLength(1);
    // The pool is empty: the repeat is deleted, not left waiting.
    expect(await store.hgetall(`s:${doc.id}:gate:pool`)).toEqual({});
  });

  it("the threshold counts askers, not cards: three students asking the same thing can go out as one card", async () => {
    const { doc, tokens, t0 } = await gateSession(8);
    for (let i = 0; i < CONFIG.mix.b; i++) await ask(store, doc, tokens[i], q("Please explain slide 23"));
    const d = await act(doc.id, "start-vote", t0 + 1);
    expect(d.gate.open).toHaveLength(1);
    // The number of askers is never in any view.
    expect(JSON.stringify(d.gate.open)).not.toMatch(/askers/);
    expect(JSON.stringify(hostGateView(d))).not.toMatch(/askers/);
  });

  it("below b askers, the merged card still waits: two students are not enough", async () => {
    const { doc, tokens, t0 } = await gateSession(8);
    await ask(store, doc, tokens[0], q("Please explain slide 23"));
    await ask(store, doc, tokens[1], q("please explain slide 23!"));
    await expect(act(doc.id, "start-vote", t0 + 1)).rejects.toThrow(/Not enough questions yet/);
  });

  it("a question that repeats one already on the screen is dropped", async () => {
    setGateNoise(() => 0);
    const { doc, tokens, t0 } = await gateSession(8);
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`First round ${i}`));
    let d = await act(doc.id, "start-vote", t0 + 1);
    for (const item of d.gate.open) for (const t of tokens) await vote(store, d, t, item.id, "a", t0 + 2);
    d = await act(doc.id, "end-vote", t0 + 3);
    const shown = d.gate.approved[0].bullets[0];
    await ask(store, d, tokens[3], q(shown.toUpperCase()));
    for (let i = 4; i < 7; i++) await ask(store, d, tokens[i], q(`Second round ${i}`));
    d = await act(doc.id, "start-vote", t0 + 4);
    expect(texts(d)).toEqual(["Second round 4", "Second round 5", "Second round 6"]);
    expect(store.dumpAll()).not.toContain(shown.toUpperCase());
  });

  it("with AI: the grouping decides, and the first (clearest) wording is the card", async () => {
    setGroupFn(async (qs) => ({ groups: [[qs.indexOf("What does slide 23 mean, step by step?"), qs.indexOf("explain slide 23")]], covered: [] }));
    const { doc, tokens, t0 } = await gateSession(8);
    await ask(store, doc, tokens[0], q("explain slide 23"));
    await ask(store, doc, tokens[1], q("What does slide 23 mean, step by step?"));
    await ask(store, doc, tokens[2], q("Other A"));
    await ask(store, doc, tokens[3], q("Other B"));
    const d = await act(doc.id, "start-vote", t0 + 1);
    expect(texts(d)).toEqual(["Other A", "Other B", "What does slide 23 mean, step by step?"]);
  });

  it("only the reworded text is sent to the grouping, and only once per Start vote", async () => {
    const seen: string[][] = [];
    setGroupFn(async (qs, onScreen) => {
      seen.push([...qs, ...onScreen]);
      return { groups: [], covered: [] };
    });
    const { doc, tokens, t0 } = await gateSession(8);
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Reworded ${i}`));
    await act(doc.id, "start-vote", t0 + 1);
    expect(seen).toHaveLength(1);
    expect(seen[0].sort()).toEqual(["Reworded 0", "Reworded 1", "Reworded 2"]);
  });
});

describe("merge helpers", () => {
  it("localGroups: exact repeats grouped, repeats of on-screen questions covered", async () => {
    const g = await localGroups(["A b?", "a B", "c", "Shown one"], ["shown ONE."]);
    expect(g).toEqual({ groups: [[0, 1]], covered: [3] });
  });

  it("checkGrouping drops bad AI output: out of range, repeated, single-item groups", () => {
    expect(checkGrouping({ groups: [[0, 1, 1], [2], [9, 3]], covered: [4, -1, 2.5, 4] }, 5)).toEqual({ groups: [[0, 1]], covered: [4] });
    expect(checkGrouping({ groups: [[2], [2, 3]], covered: [] }, 5)).toEqual({ groups: [[2, 3]], covered: [] });
    expect(checkGrouping("nonsense", 5)).toEqual({ groups: [], covered: [] });
  });

  it("selectBatch counts askers for the threshold", () => {
    const cards = [{ n: 3 }];
    expect(selectBatch(cards, 12, 0, undefined, (c) => c.n)).toEqual(cards);
    expect(selectBatch([{ n: 1 }, { n: 1 }], 12, 0, undefined, (c) => c.n)).toEqual([]);
    // Everything kept back, but at least b askers still go out.
    const always = { int: (n: number) => n - 1, unit: () => 0 };
    const out = selectBatch([{ n: 2 }, { n: 2 }, { n: 2 }], 12, 0.9, always, (c) => c.n);
    expect(out.reduce((s, c) => s + c.n, 0)).toBeGreaterThanOrEqual(CONFIG.mix.b);
    expect(out).toHaveLength(2);
  });
});
