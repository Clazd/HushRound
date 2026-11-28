import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as gatePOST } from "@/app/api/sessions/[id]/gate/route";
import { GET as hostGET } from "@/app/api/sessions/[id]/host/route";
import { POST as createPOST } from "@/app/api/sessions/route";
import { POST as joinPOST } from "@/app/api/join/route";
import { GET as studentGET } from "@/app/api/sessions/[id]/student/route";
import { CONFIG } from "@/lib/config";
import { isReleased } from "@/lib/privacy/release";
import { aboveThreshold, startRun } from "@/lib/privacy/svt";
import { isAbusive } from "@/lib/rewrite/abuse";
import { ask, setGateNoise, vote } from "@/lib/session/gate";
import type { SessionDoc } from "@/lib/session/model";
import { createSession, joinSession, loadAndAdvance, tokenHash } from "@/lib/session/service";
import { setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";
import { ctx, req, solved } from "./helpers";

const WIN = CONFIG.live.minIntervalSec * 1000;
let store: MemoryStore;
beforeEach(() => {
  store = new MemoryStore();
  setStore(store);
});
afterEach(() => setGateNoise(null));

async function gateSession(devices: number, t0 = Date.now(), k = 3) {
  const { doc } = await createSession({ k }, t0, store);
  const tokens: string[] = [];
  for (let i = 0; i < devices; i++) tokens.push(tokenHash(await joinSession(doc, t0, store)));
  return { doc, tokens, t0 };
}

const q = (text: string) => ({ bullets: [text], tag: "question" as const });

async function load(id: string, now: number) {
  return (await loadAndAdvance(id, now, store)) as SessionDoc;
}

describe("SP15 Class Gate: the mix (questions never shown alone or at once)", () => {
  it("nothing is released below 3 questions or before the window ends; batches are at least 3", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    await ask(store, doc, tokens[0], q("Q-one"));
    await ask(store, doc, tokens[1], q("Q-two"));
    let d = await load(doc.id, t0 + WIN + 1);
    expect(d.gate!.open).toHaveLength(0); // only 2 waiting
    await ask(store, d, tokens[2], q("Q-three"));
    d = await load(doc.id, t0 + WIN + 2);
    expect(d.gate!.open).toHaveLength(0); // window not over yet
    d = await load(doc.id, t0 + 2 * WIN + 5);
    expect(d.gate!.open).toHaveLength(3); // released together
  });

  it("threshold-or-timeout: a lone question goes out once the pool has waited the maximum, not before", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    await ask(store, doc, tokens[0], q("Q-alone"), t0);
    let d = await load(doc.id, t0 + WIN + 1);
    expect(d.gate.open).toHaveLength(0); // one window later: still waiting for others
    d = await load(doc.id, t0 + CONFIG.gate.maxWaitSec * 1000 - 1);
    expect(d.gate.open).toHaveLength(0);
    d = await load(doc.id, t0 + CONFIG.gate.maxWaitSec * 1000);
    expect(d.gate.open.map((o) => o.bullets[0])).toEqual(["Q-alone"]);
    expect(d.gate.pooled).toBe(0);
    expect(d.gate.pooledSince).toBeNull();
  });

  it("questions kept back by a release start a new wait, so none waits forever", async () => {
    let checked = false;
    for (let r = 0; r < 40 && !checked; r++) {
      store = new MemoryStore();
      setStore(store);
      const { doc, tokens, t0 } = await gateSession(10);
      for (let i = 0; i < 4; i++) await ask(store, doc, tokens[i], q(`Q${i}`), t0);
      let d = await load(doc.id, t0 + WIN + 1);
      if (d.gate.pooled === 0) continue; // all 4 went out this time; try again
      checked = true;
      expect(d.gate.pooled).toBe(1);
      expect(d.gate.pooledSince).toBe(t0 + WIN + 1);
      d = await load(doc.id, t0 + WIN + 1 + CONFIG.gate.maxWaitSec * 1000);
      expect(d.gate.pooled).toBe(0);
      expect(d.gate.open).toHaveLength(1); // the kept question, on its own after the wait
    }
    expect(checked).toBe(true);
  });

  it("random retention: with 6 waiting, the batch size varies and is never below 3", async () => {
    const sizes = new Set<number>();
    for (let r = 0; r < 40; r++) {
      store = new MemoryStore();
      setStore(store);
      const { doc, tokens, t0 } = await gateSession(6);
      for (let i = 0; i < 6; i++) await ask(store, doc, tokens[i], q(`Q${i}`));
      const d = await load(doc.id, t0 + WIN + 1);
      const n = d.gate!.open.length;
      expect(n).toBeGreaterThanOrEqual(3);
      expect(d.gate!.pooled).toBe(6 - n);
      sizes.add(n);
    }
    expect(sizes.size).toBeGreaterThan(1);
  });

  it("the order shown doesn't follow the order of writing (statistical)", async () => {
    let firstStaysFirst = 0;
    const R = 120;
    for (let r = 0; r < R; r++) {
      store = new MemoryStore();
      setStore(store);
      const { doc, tokens, t0 } = await gateSession(3);
      for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Q${i}`));
      const d = await load(doc.id, t0 + WIN + 1);
      if (d.gate!.open[0].bullets[0] === "Q0") firstStaysFirst++;
    }
    // Uniform shuffle: 1/3 expected (≈40 of 120); far from "always".
    expect(firstStaysFirst).toBeGreaterThan(20);
    expect(firstStaysFirst).toBeLessThan(65);
  });
});

describe("SP15 Class Gate: approval (Sparse Vector Technique)", () => {
  /** One AboveThreshold check of a question with this agreement, at this class size. */
  function approvedShare(voters: number, agreeShare: number, eps: number, runs = 3000) {
    let yes = 0;
    for (let r = 0; r < runs; r++) {
      const run = startRun(eps);
      if (aboveThreshold(run, Math.round(agreeShare * voters) - 0.5 * voters)) yes++;
    }
    return yes / runs;
  }

  it("70% agreement is approved in most runs, 20% rarely (30 voters at ε 1.0; 100 voters at ε 0.5)", () => {
    for (const [voters, eps] of [
      [30, CONFIG.epsilon.gateDecisionSmall],
      [100, CONFIG.epsilon.gateDecision],
    ]) {
      expect(approvedShare(voters, 0.7, eps)).toBeGreaterThan(0.75);
      expect(approvedShare(voters, 0.2, eps)).toBeLessThan(0.12);
    }
  });

  it("needs at least k voters, decides once at the end of the window, and shows only text + a noisy percent", async () => {
    setGateNoise(() => 0);
    const { doc, tokens, t0 } = await gateSession(12, Date.now(), 5);
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Can you redo slide ${12 + i}?`));
    let d = await load(doc.id, t0 + WIN + 1);
    const [few, enough] = d.gate!.open;
    // 4 agree: below k = 5 voters. The other: 5 agree + 1 skip (a skip is not a voter).
    for (let i = 0; i < 4; i++) await vote(store, d, tokens[i], few.id, "a");
    for (let i = 0; i < 5; i++) await vote(store, d, tokens[i], enough.id, "a");
    await vote(store, d, tokens[5], enough.id, "s");
    d = await load(doc.id, t0 + 2 * WIN + 2);
    expect(d.gate!.approved).toHaveLength(0); // nothing is decided before the window ends
    d = await load(doc.id, enough.endsAt! + 1);
    expect(d.gate!.approved.map((a) => a.bullets[0])).toEqual([enough.bullets[0]]);
    expect(isReleased(d.gate!.approved[0].percent)).toBe(true);
    // Small class (under 60): ε 1.0 for the decision + 0.3 for the percent; the below-k question cost nothing.
    expect(d.budget.spent).toBeCloseTo(CONFIG.epsilon.joined + CONFIG.epsilon.gateDecisionSmall + CONFIG.epsilon.gatePercent);
    // Both questions and all their votes are gone.
    expect((await store.keys(`s:${doc.id}:gate:votes:`)).length).toBe(0);
    expect(d.gate!.open).toHaveLength(0); // all three windows ended
  });

  it("a failing question can't be pushed through by checking: 1000 windows, one decision, one run's ε", async () => {
    let queries = 0;
    const eps = CONFIG.epsilon.gateDecisionSmall;
    setGateNoise((scale) => {
      if (Math.abs(scale - 4 / eps) < 1e-9) queries++;
      return 0;
    });
    const { doc, tokens, t0 } = await gateSession(10, Date.now(), 3);
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Bad idea ${i}`));
    let d = await load(doc.id, t0 + WIN + 1);
    const target = d.gate!.open[0];
    for (let i = 0; i < 10; i++) await vote(store, d, tokens[i], target.id, "d");
    let t = t0 + WIN + 1;
    for (let c = 0; c < 1000; c++) {
      t += WIN;
      d = await load(doc.id, t);
    }
    expect(queries).toBe(1);
    expect(d.gate!.approved).toHaveLength(0);
    // The run reserved for that one decision stays open; nothing else was spent.
    expect(d.budget.spent).toBeCloseTo(CONFIG.epsilon.joined + eps);
  }, 60_000);

  it("stops at the session limit: 3 approvals in a class under 60 (ε 1.3 each), 5 in a class of 60+", async () => {
    setGateNoise(() => 0);
    for (const [devices, expected] of [
      [12, 3],
      [70, 5],
    ]) {
      store = new MemoryStore();
      setStore(store);
      const t0 = Date.now() - 600_000; // joined windows already released, so the class size is known
      const { doc, tokens } = await gateSession(devices, t0, 3);
      let d = await load(doc.id, Date.now());
      let t = Date.now();
      for (let round = 0; round < 8; round++) {
        if (d.gate.limitReached) break;
        for (let i = 0; i < 3; i++) await ask(store, d, tokens[(round * 3 + i) % devices], q(`Round ${round} question ${i}`));
        t += WIN + 1;
        d = await load(doc.id, t);
        for (const item of d.gate!.open) for (const tk of tokens.slice(0, 6)) await vote(store, d, tk, item.id, "a");
        t += CONFIG.gate.voteWindowSec * 1000 + 1;
        d = await load(doc.id, t);
      }
      expect(d.gate!.approved).toHaveLength(expected);
      expect(d.gate!.limitReached).toBe(true);
      expect(d.budget.spent).toBeLessThanOrEqual(d.budget.cap + 1e-9);
    }
  }, 60_000);
});

describe("SP15 Class Gate: what each side sees and keeps", () => {
  async function routeSetup() {
    const create = await createPOST(req("/api/sessions", { method: "POST", body: { ...(await solved("create")), settings: { mode: "live", gate: true, k: 3 } } }));
    const { id, hostKey } = await create.json();
    const auth = { authorization: `Bearer ${hostKey}` };
    const host = await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json();
    const phones: Record<string, string>[] = [];
    for (let i = 0; i < 5; i++) {
      const j = await joinPOST(req("/api/join", { method: "POST", body: { code: host.joinCode, ...(await solved("join")) } }));
      phones.push({ "x-device-token": (await j.json()).token });
    }
    return { id, auth, phones };
  }

  it("rejects insults at the privacy check: never pooled, never in any response or the store", async () => {
    const { id, auth, phones } = await routeSetup();
    const bad = await gatePOST(req(`/api/sessions/${id}/gate`, { method: "POST", headers: phones[0], body: { action: "check", text: "the professor is a total idiot ZZBAD" } }), ctx(id));
    expect(bad.status).toBe(422);
    expect((await bad.json()).code).toBe("rejected");
    expect(store.dumpAll()).not.toContain("ZZBAD");
    const host = await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json();
    expect(JSON.stringify(host)).not.toContain("ZZBAD");
    const student = await (await studentGET(req(`/api/sessions/${id}/student`, { headers: phones[1] }), ctx(id))).json();
    expect(JSON.stringify(student)).not.toContain("ZZBAD");
  });

  it("the professor's API never contains a non-approved question; students get the same list", async () => {
    const { id, auth, phones } = await routeSetup();
    for (let i = 0; i < 3; i++) {
      const chk = await (await gatePOST(req(`/api/sessions/${id}/gate`, { method: "POST", headers: phones[i], body: { action: "check", text: `could you explain topic UNAPPROVED${i} again` } }), ctx(id))).json();
      const res = await gatePOST(req(`/api/sessions/${id}/gate`, { method: "POST", headers: phones[i], body: { action: "ask", item: { bullets: chk.preview.bullets, tag: chk.preview.tag }, sig: chk.itemSig } }), ctx(id));
      expect(res.status).toBe(200);
    }
    // A forged (unchecked) question is refused.
    const forged = await gatePOST(req(`/api/sessions/${id}/gate`, { method: "POST", headers: phones[3], body: { action: "ask", item: { bullets: ["raw text"], tag: "question" }, sig: "00" } }), ctx(id));
    expect(forged.status).toBe(409);
    await loadAndAdvance(id, Date.now() + WIN + 1, store);
    const views = await Promise.all(phones.map(async (h) => (await (await studentGET(req(`/api/sessions/${id}/student`, { headers: h }), ctx(id))).json()).gate.open));
    // The author's list is the same as everyone else's.
    for (const v of views) expect(v).toEqual(views[0]);
    expect(JSON.stringify(views[0])).toMatch(/UNAPPROVED/i);
    const host = await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json();
    expect(JSON.stringify(host)).not.toMatch(/UNAPPROVED/i);
    expect(Object.keys(host.gate).sort()).toEqual(["agreeShare", "approved", "ended", "limitReached", "maxApprovals", "smallClass", "voting"]);
    expect(host.gate.voting).toBe(true); // the class is voting (every phone shows that list anyway)

    // Votes: every request has the same size, whatever the choice or the item.
    const sizes = new Set<number>();
    for (const itemId of [views[0][0].id, views[0].at(-1).id]) for (const v of ["a", "d", "s"]) sizes.add(JSON.stringify({ action: "vote", item: itemId, v }).length);
    expect(sizes.size).toBe(1);
  });

  it("after its window, a question and its votes are gone from the store", async () => {
    const { doc, tokens, t0 } = await gateSession(5);
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`GONE${i} question`));
    let d = await load(doc.id, t0 + WIN + 1);
    for (const item of d.gate!.open) await vote(store, d, tokens[4], item.id, "d");
    expect(store.dumpAll()).toMatch(/GONE/);
    d = await load(doc.id, t0 + WIN + 1 + CONFIG.gate.voteWindowSec * 1000 + 1);
    expect(store.dumpAll()).not.toMatch(/GONE/);
    expect((await store.keys(`s:${doc.id}:gate:votes:`)).length).toBe(0);
  });
});

describe("Class Gate: after the screen is full, and the host's threshold", () => {
  it("once the limit is reached, nothing new is asked, released or voted on", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    for (let i = 0; i < 4; i++) await ask(store, doc, tokens[i], q(`Q${i}`), t0);
    let d = await load(doc.id, t0 + WIN + 1);
    // Simulate a full screen.
    const raw = JSON.parse((await store.get(`s:${doc.id}`))!) as SessionDoc;
    raw.gate.limitReached = true;
    await store.set(`s:${doc.id}`, JSON.stringify(raw), Math.floor(raw.expiresAt / 1000));
    d = await load(doc.id, t0 + 2 * WIN + 2);
    expect(d.gate.open).toEqual([]);
    expect(d.gate.pooled).toBe(0);
    expect(await store.keys(`s:${doc.id}:gate:votes:`)).toEqual([]);
    await expect(ask(store, d, tokens[5], q("Too late"), t0 + 2 * WIN + 3)).rejects.toThrow(/full/);
  });

  it("the host's 'about a third' setting is the τ of every released question", async () => {
    const { doc } = await createSession({ k: 3, agreeShare: 0.3 }, Date.now(), store);
    expect(doc.settings.agreeShare).toBe(0.3);
    const t0 = doc.createdAt;
    const tokens: string[] = [];
    for (let i = 0; i < 3; i++) tokens.push(tokenHash(await joinSession(doc, t0, store)));
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Q${i}`), t0);
    const d = await load(doc.id, t0 + WIN + 1);
    expect(d.gate.open.map((o) => o.tau)).toEqual([0.3, 0.3, 0.3]);
    // Anything else falls back to half.
    expect((await createSession({ agreeShare: 0.01 }, Date.now(), store)).doc.settings.agreeShare).toBe(0.5);
  });
});

describe("SP15 insult filter", () => {
  it("rejects insults aimed at people and profanity, lets ordinary questions through", () => {
    for (const bad of ["The professor is an idiot", "you are so useless", "this lecture is f*cking boring sh1t", "shut up already, he is dumb"]) {
      expect(isAbusive(bad), bad).toBe(true);
    }
    for (const ok of ["Is this a stupid question about recursion?", "I feel dumb about slide 12", "Can you explain the worst case again?", "What does useless variable mean here?"]) {
      expect(isAbusive(ok), ok).toBe(false);
    }
  });
});
