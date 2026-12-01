import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as gatePOST } from "@/app/api/sessions/[id]/gate/route";
import { GET as hostGET, POST as hostPOST } from "@/app/api/sessions/[id]/host/route";
import { POST as createPOST } from "@/app/api/sessions/route";
import { POST as joinPOST } from "@/app/api/join/route";
import { GET as studentGET } from "@/app/api/sessions/[id]/student/route";
import { CONFIG } from "@/lib/config";
import { aboveThreshold, startRun } from "@/lib/privacy/svt";
import { isAbusive } from "@/lib/rewrite/abuse";
import { approvalQuery, ask, setGateNoise, vote } from "@/lib/session/gate";
import type { SessionDoc } from "@/lib/session/model";
import { createSession, type HostAction, hostAction, joinSession, loadAndAdvance, tokenHash } from "@/lib/session/service";
import { setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";
import { ctx, req, solved } from "./helpers";

const VOTE = CONFIG.gate.voteWindowSec * 1000;
let store: MemoryStore;
beforeEach(() => {
  store = new MemoryStore();
  setStore(store);
});
afterEach(() => setGateNoise(null));

async function gateSession(devices: number, t0 = Date.now()) {
  const { doc } = await createSession({}, t0, store);
  const tokens: string[] = [];
  for (let i = 0; i < devices; i++) tokens.push(tokenHash(await joinSession(doc, t0, store)));
  return { doc, tokens, t0 };
}

const q = (text: string) => ({ bullets: [text], tag: "question" as const });

async function load(id: string, now: number) {
  return (await loadAndAdvance(id, now, store)) as SessionDoc;
}

/** The professor's buttons. */
const act = (id: string, action: HostAction["action"], now: number) => hostAction(id, { action }, now, store);

describe("SP15 Class Gate: rounds and the mix (a question never goes out alone)", () => {
  it("Start vote is refused below 3 waiting, without saying how many; at 3 they all go out together", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    await ask(store, doc, tokens[0], q("Q-one"));
    await ask(store, doc, tokens[1], q("Q-two"));
    const err = await act(doc.id, "start-vote", t0 + 1).catch((e: Error) => e);
    expect(String(err)).toMatch(/Not enough questions yet/);
    expect(String(err)).not.toMatch(/\b2\b/); // the number waiting is never said
    let d = await load(doc.id, t0 + 2);
    expect(d.gate.open).toHaveLength(0);
    expect(d.gate.phase).toBe("collect");
    await ask(store, d, tokens[2], q("Q-three"));
    d = await act(doc.id, "start-vote", t0 + 3);
    expect(d.gate.open).toHaveLength(3);
    expect(d.gate.pooled).toBe(0);
    expect(d.gate.phase).toBe("vote");
    expect(d.gate.voteEndsAt).toBe(t0 + 3 + VOTE);
    await expect(act(doc.id, "start-vote", t0 + 4)).rejects.toThrow(/already voting/);
  });

  it("no timer releases anything while students ask, however long they wait", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    for (let i = 0; i < 5; i++) await ask(store, doc, tokens[i], q(`Q${i}`));
    const d = await load(doc.id, t0 + 3_600_000);
    expect(d.gate.open).toHaveLength(0);
    expect(d.gate.phase).toBe("collect");
  });

  it("a question asked during a vote waits for the next round; End vote ends the round", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Q${i}`));
    let d = await act(doc.id, "start-vote", t0 + 1);
    await ask(store, d, tokens[3], q("Late"));
    d = await load(doc.id, t0 + 2);
    expect(d.gate.open.map((o) => o.bullets[0])).not.toContain("Late");
    d = await act(doc.id, "end-vote", t0 + 3);
    expect(d.gate.phase).toBe("collect");
    expect(d.gate.round).toBe(2);
    expect(d.gate.open).toHaveLength(0);
    expect(d.gate.pooled).toBe(1); // still waiting, never shown alone
    await expect(act(doc.id, "end-vote", t0 + 4)).rejects.toThrow(/no vote/);
    await expect(act(doc.id, "start-vote", t0 + 5)).rejects.toThrow(/Not enough/);
  });

  it("when the vote time runs out, the round ends by itself and votes are closed", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Q${i}`));
    let d = await act(doc.id, "start-vote", t0);
    const item = d.gate.open[0];
    await expect(vote(store, d, tokens[5], item.id, "a", t0 + VOTE)).rejects.toThrow(/closed/);
    d = await load(doc.id, t0 + VOTE - 1);
    expect(d.gate.phase).toBe("vote");
    d = await load(doc.id, t0 + VOTE);
    expect(d.gate.phase).toBe("collect");
    expect(d.gate.round).toBe(2);
  });

  it("each device can ask 2 questions per round, and again in the next round", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    await ask(store, doc, tokens[0], q("A1"));
    await ask(store, doc, tokens[0], q("A2"));
    await expect(ask(store, doc, tokens[0], q("A3"))).rejects.toThrow(/next round/);
    await ask(store, doc, tokens[1], q("B1"));
    await act(doc.id, "start-vote", t0 + 1);
    const d = await act(doc.id, "end-vote", t0 + 2);
    await expect(ask(store, d, tokens[0], q("A3"))).resolves.toBeUndefined();
  });

  it("the order shown doesn't follow the order of writing (statistical)", async () => {
    let firstStaysFirst = 0;
    const R = 120;
    for (let r = 0; r < R; r++) {
      store = new MemoryStore();
      setStore(store);
      const { doc, tokens, t0 } = await gateSession(3);
      for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Q${i}`));
      const d = await act(doc.id, "start-vote", t0 + 1);
      if (d.gate.open[0].bullets[0] === "Q0") firstStaysFirst++;
    }
    // Uniform shuffle: 1/3 expected (≈40 of 120); far from "always".
    expect(firstStaysFirst).toBeGreaterThan(20);
    expect(firstStaysFirst).toBeLessThan(65);
  });

  it("Stop questions: new ones are refused, the waiting ones still go out in the next votes", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    for (let i = 0; i < 5; i++) await ask(store, doc, tokens[i], q(`Before ${i}`));
    let d = await act(doc.id, "close-ask", t0 + 1);
    expect(d.gate.askClosed).toBe(true);
    await expect(ask(store, d, tokens[6], q("After"))).rejects.toThrow(/stopped new questions/);
    d = await act(doc.id, "start-vote", t0 + 2);
    expect(d.gate.open.map((o) => o.bullets[0]).sort()).toEqual(["Before 0", "Before 1", "Before 2", "Before 3", "Before 4"]);
    await expect(ask(store, d, tokens[7], q("During"))).rejects.toThrow(/stopped new questions/);
    d = await act(doc.id, "end-vote", t0 + 3);
    expect(d.gate.pooled).toBe(0);
    expect(store.dumpAll()).not.toMatch(/After|During/);
    // Nothing left: the next tap is refused, without a count.
    await expect(act(doc.id, "start-vote", t0 + 4)).rejects.toThrow(/fewer than 3/);
    d = await act(doc.id, "open-ask", t0 + 5);
    expect(d.gate.askClosed).toBe(false);
    await expect(ask(store, d, tokens[6], q("Again"))).resolves.toBeUndefined();
  });

  it("closing joining refuses new phones; phones already in keep working", async () => {
    const { doc, tokens, t0 } = await gateSession(3);
    let d = await act(doc.id, "close-join", t0 + 1);
    expect(d.joinOpen).toBe(false);
    await expect(joinSession(d, t0 + 2, store)).rejects.toThrow(/closed/);
    await expect(ask(store, d, tokens[0], q("Still here"))).resolves.toBeUndefined();
    d = await act(doc.id, "open-join", t0 + 3);
    await expect(joinSession(d, t0 + 4, store)).resolves.toBeTruthy();
  });
});

describe("SP15 Class Gate: approval (Sparse Vector Technique)", () => {
  /** One AboveThreshold check of a question with this agreement. */
  function approvedShare(voters: number, agreeShare: number, runs = 3000) {
    let yes = 0;
    for (let r = 0; r < runs; r++) {
      const run = startRun(CONFIG.epsilon.gateDecision);
      if (aboveThreshold(run, approvalQuery(Math.round(agreeShare * voters), voters, 0.5))) yes++;
    }
    return yes / runs;
  }

  it("70% agreement is approved in most runs, 20% rarely (30 and 100 voters)", () => {
    for (const voters of [30, 100]) {
      expect(approvedShare(voters, 0.7)).toBeGreaterThan(0.75);
      expect(approvedShare(voters, 0.2)).toBeLessThan(0.12);
    }
  });

  it("the minimum-voters rule is inside the noisy test, so a decision never depends on a true count alone", () => {
    // q = min(agree − τ·voters, voters − k): 4 voters who all agree are still below k = 5.
    expect(approvalQuery(4, 4, 0.5)).toBe(-1);
    expect(approvalQuery(5, 5, 0.5)).toBe(0);
    expect(approvalQuery(10, 20, 0.5)).toBe(0);
    // Sensitivity ≤ 1: one more device (agree, disagree or skip) moves q by at most 1.
    for (const [a, v] of [
      [4, 4],
      [7, 12],
      [3, 20],
      [15, 15],
    ]) {
      const q0 = approvalQuery(a, v, 0.5);
      for (const q1 of [approvalQuery(a + 1, v + 1, 0.5), approvalQuery(a, v + 1, 0.5), approvalQuery(a, v, 0.5)]) {
        expect(Math.abs(q1 - q0)).toBeLessThanOrEqual(1);
      }
    }
    // Because the rule is noisy, a question just below k can pass (rarely) and one just above can fail:
    // the "approved" output has non-zero probability on both neighbours, as ε-DP requires.
    const pass = (agree: number, voters: number) => {
      let yes = 0;
      for (let r = 0; r < 4000; r++) if (aboveThreshold(startRun(CONFIG.epsilon.gateDecision), approvalQuery(agree, voters, 0.5))) yes++;
      return yes / 4000;
    };
    expect(pass(4, 4)).toBeGreaterThan(0);
    expect(pass(5, 5)).toBeLessThan(1);
  });

  it("decides once when the vote ends, and shows only the text", async () => {
    setGateNoise(() => 0);
    const { doc, tokens, t0 } = await gateSession(12, Date.now());
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Can you redo slide ${12 + i}?`));
    let d = await act(doc.id, "start-vote", t0 + 1);
    const [few, enough] = d.gate!.open;
    // 4 agree: below k = 5 voters. The other: 5 agree + 1 skip (a skip is not a voter).
    for (let i = 0; i < 4; i++) await vote(store, d, tokens[i], few.id, "a", t0 + 2);
    for (let i = 0; i < 5; i++) await vote(store, d, tokens[i], enough.id, "a", t0 + 2);
    await vote(store, d, tokens[5], enough.id, "s", t0 + 2);
    d = await load(doc.id, t0 + VOTE);
    expect(d.gate!.approved).toHaveLength(0); // nothing is decided before the vote ends
    d = await load(doc.id, enough.endsAt! + 1);
    expect(d.gate!.approved.map((a) => a.bullets[0])).toEqual([enough.bullets[0]]);
    // Text and time only: no count or percentage is kept or shown.
    expect(Object.keys(d.gate!.approved[0]).sort()).toEqual(["at", "bullets", "id"]);
    // ε 1.0 for the run that said yes. "No" answers cost nothing extra; a question checked after the
    // approval starts a new run (another 1.0), depending on the random order.
    const base = CONFIG.epsilon.joined + CONFIG.epsilon.gateDecision;
    expect([base, base + CONFIG.epsilon.gateDecision].some((x) => Math.abs(d.budget.spent - x) < 1e-9)).toBe(true);
    // Both questions and all their votes are gone.
    expect((await store.keys(`s:${doc.id}:gate:votes:`)).length).toBe(0);
    expect(d.gate!.open).toHaveLength(0); // the vote ended for all three
  });

  it("a failing question can't be pushed through by checking: 1000 looks, one decision, one run's ε", async () => {
    let queries = 0;
    const eps = CONFIG.epsilon.gateDecision;
    setGateNoise((scale) => {
      if (Math.abs(scale - 4 / eps) < 1e-9) queries++;
      return 0;
    });
    const { doc, tokens, t0 } = await gateSession(10, Date.now());
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Bad idea ${i}`));
    let d = await act(doc.id, "start-vote", t0 + 1);
    const target = d.gate!.open[0];
    for (let i = 0; i < 10; i++) await vote(store, d, tokens[i], target.id, "d", t0 + 2);
    let t = t0 + 1;
    for (let c = 0; c < 1000; c++) {
      t += 60_000;
      d = await load(doc.id, t);
    }
    // One noisy check per question (3 questions), never again however often the server looks.
    expect(queries).toBe(3);
    expect(d.gate!.approved).toHaveLength(0);
    // All three "no" answers belong to one Sparse Vector run: one run's ε, nothing else was spent.
    expect(d.budget.spent).toBeCloseTo(CONFIG.epsilon.joined + eps);
  }, 60_000);

  it("stops at the session limit: 3 approvals (ε 1.0 each), whatever the class size", async () => {
    setGateNoise(() => 0);
    for (const [devices, expected] of [
      [12, 3],
      [70, 3],
    ]) {
      store = new MemoryStore();
      setStore(store);
      const t0 = Date.now() - 600_000; // joined windows already released, so the class size is known
      const { doc, tokens } = await gateSession(devices, t0);
      let d = await load(doc.id, Date.now());
      let t = Date.now();
      for (let round = 0; round < 8; round++) {
        if (d.gate.limitReached) break;
        for (let i = 0; i < 3; i++) await ask(store, d, tokens[(round * 3 + i) % devices], q(`Round ${round} question ${i}`));
        t += 1;
        d = await act(doc.id, "start-vote", t);
        for (const item of d.gate!.open) for (const tk of tokens.slice(0, 6)) await vote(store, d, tk, item.id, "a", t);
        t += 1;
        d = await act(doc.id, "end-vote", t);
      }
      expect(d.gate!.approved).toHaveLength(expected);
      expect(d.gate!.limitReached).toBe(true);
      expect(d.budget.spent).toBeLessThanOrEqual(d.budget.cap + 1e-9);
    }
  }, 60_000);
});

describe("SP15 Class Gate: what each side sees and keeps", () => {
  async function routeSetup() {
    const create = await createPOST(req("/api/sessions", { method: "POST", body: { ...(await solved("create")), settings: { mode: "live", gate: true } } }));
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
    const start = await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "start-vote" } }), ctx(id));
    expect(start.status).toBe(200);
    expect(JSON.stringify(await start.json())).not.toMatch(/UNAPPROVED/i);
    const views = await Promise.all(phones.map(async (h) => (await (await studentGET(req(`/api/sessions/${id}/student`, { headers: h }), ctx(id))).json()).gate.open));
    // The author's list is the same as everyone else's.
    for (const v of views) expect(v).toEqual(views[0]);
    expect(JSON.stringify(views[0])).toMatch(/UNAPPROVED/i);
    const host = await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json();
    expect(JSON.stringify(host)).not.toMatch(/UNAPPROVED/i);
    // Never a count of waiting or open questions: only the round and its phase (every phone shows those anyway).
    expect(Object.keys(host.gate).sort()).toEqual(["agreeShare", "approved", "askClosed", "ended", "limitReached", "maxApprovals", "phase", "round", "voteEndsAt", "voteSec"]);
    expect(host.gate.phase).toBe("vote");

    // Votes: every request has the same size, whatever the choice or the item.
    const sizes = new Set<number>();
    for (const itemId of [views[0][0].id, views[0].at(-1).id]) for (const v of ["a", "d", "s"]) sizes.add(JSON.stringify({ action: "vote", item: itemId, v }).length);
    expect(sizes.size).toBe(1);
  });

  it("after the vote, a question and its votes are gone from the store", async () => {
    // Fixed noise: with real noise a question can (rarely) pass even with few voters, as ε-DP requires.
    setGateNoise(() => 0);
    const { doc, tokens, t0 } = await gateSession(5);
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`GONE${i} question`));
    let d = await act(doc.id, "start-vote", t0 + 1);
    for (const item of d.gate!.open) await vote(store, d, tokens[4], item.id, "d", t0 + 2);
    expect(store.dumpAll()).toMatch(/GONE/);
    d = await load(doc.id, t0 + 1 + VOTE);
    expect(store.dumpAll()).not.toMatch(/GONE/);
    expect((await store.keys(`s:${doc.id}:gate:votes:`)).length).toBe(0);
  });
});

describe("Class Gate: after the screen is full, and the host's threshold", () => {
  it("once the limit is reached, nothing new is asked, started or kept", async () => {
    const { doc, tokens, t0 } = await gateSession(10);
    for (let i = 0; i < 4; i++) await ask(store, doc, tokens[i], q(`Q${i}`));
    let d = await act(doc.id, "start-vote", t0 + 1);
    for (const item of d.gate.open) await vote(store, d, tokens[6], item.id, "a", t0 + 2);
    await ask(store, d, tokens[7], q("WAITING question"));
    // Simulate a full screen during the vote.
    const raw = JSON.parse((await store.get(`s:${doc.id}`))!) as SessionDoc;
    raw.gate.limitReached = true;
    await store.set(`s:${doc.id}`, JSON.stringify(raw), Math.floor(raw.expiresAt / 1000));
    d = await act(doc.id, "end-vote", t0 + 3);
    expect(d.gate.open).toEqual([]);
    expect(d.gate.approved).toEqual([]);
    expect(d.gate.pooled).toBe(0);
    expect(await store.keys(`s:${doc.id}:gate:votes:`)).toEqual([]);
    expect(store.dumpAll()).not.toMatch(/WAITING/);
    await expect(ask(store, d, tokens[5], q("Too late"))).rejects.toThrow(/full/);
    await expect(act(doc.id, "start-vote", t0 + 4)).rejects.toThrow(/full/);
  });

  it("the host's 'about a third' setting is the τ of every released question", async () => {
    const { doc } = await createSession({ agreeShare: 0.3 }, Date.now(), store);
    expect(doc.settings.agreeShare).toBe(0.3);
    const t0 = doc.createdAt;
    const tokens: string[] = [];
    for (let i = 0; i < 3; i++) tokens.push(tokenHash(await joinSession(doc, t0, store)));
    for (let i = 0; i < 3; i++) await ask(store, doc, tokens[i], q(`Q${i}`));
    const d = await act(doc.id, "start-vote", t0 + 1);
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
