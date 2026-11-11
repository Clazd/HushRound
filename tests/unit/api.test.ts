import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createPOST } from "@/app/api/sessions/route";
import { DELETE as sessionDELETE } from "@/app/api/sessions/[id]/route";
import { GET as hostGET, POST as hostPOST } from "@/app/api/sessions/[id]/host/route";
import { GET as joinGET, POST as joinPOST } from "@/app/api/join/route";
import { GET as studentGET } from "@/app/api/sessions/[id]/student/route";
import { POST as rewritePOST } from "@/app/api/sessions/[id]/rewrite/route";
import { POST as generalizePOST } from "@/app/api/sessions/[id]/generalize/route";
import { POST as donePOST } from "@/app/api/sessions/[id]/done/route";
import { buildDoneBody } from "@/lib/mix/final-message";
import { isReleased } from "@/lib/privacy/release";
import { setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";
import { setClusterer } from "@/lib/voice";
import { ctx, req, solved } from "./helpers";

let store: MemoryStore;
let logs: string[];

beforeEach(() => {
  store = new MemoryStore();
  setStore(store);
  setClusterer({ name: "none", cluster: async () => [] });
  logs = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logs.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    });
  }
});
afterEach(() => vi.restoreAllMocks());

async function setup(k = 3) {
  const create = await createPOST(req("/api/sessions", { method: "POST", body: { ...(await solved("create")), settings: { k, timerSec: 60, individualComments: "always" } } }));
  expect(create.status).toBe(201);
  const { id, hostKey } = await create.json();
  const auth = { authorization: `Bearer ${hostKey}` };
  const host = await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json();
  return { id, hostKey, auth, code: host.joinCode as string };
}

async function joinWith(code: string) {
  const res = await joinPOST(req("/api/join", { method: "POST", body: { code, ...(await solved("join")) } }));
  expect(res.status).toBe(201);
  return (await res.json()) as { sessionId: string; token: string };
}

describe("API: end-to-end round through the route handlers", () => {
  it("never stores or logs the original text, and only releases through the pipeline", async () => {
    const { id, auth, code } = await setup(3);
    expect((await (await joinGET(req(`/api/join?code=${code}`))).json()).valid).toBe(true);
    expect((await (await joinGET(req(`/api/join?code=ZZZZZZ`))).json()).valid).toBe(false);

    const ORIGINALS = [
      "honestly the proof on slide 12 made zero sense to me Xq7",
      "I was sick last week so the DP part is lost on me Xq8",
      "loved the card shuffle demo, super clear Xq9",
    ];
    const students = await Promise.all(ORIGINALS.map(() => joinWith(code)));
    const bodies: string[] = [];
    for (let i = 0; i < students.length; i++) {
      const h = { "x-device-token": students[i].token };
      const r = await rewritePOST(req(`/api/sessions/${id}/rewrite`, { method: "POST", headers: h, body: { text: ORIGINALS[i] } }), ctx(id));
      expect(r.status).toBe(200);
      let out = await r.json();
      const quasi = out.preview.flags.findIndex((f: { kind: string }) => f.kind === "quasi");
      if (quasi >= 0) {
        const g = await generalizePOST(
          req(`/api/sessions/${id}/generalize`, { method: "POST", headers: h, body: { preview: out.preview, previewSig: out.previewSig, round: out.round, flagIndex: quasi } }),
          ctx(id),
        );
        expect(g.status).toBe(200);
        out = await g.json();
      }
      const body = buildDoneBody(out.round, {
        v: 1,
        kind: "real",
        item: { bullets: out.preview.bullets, tag: out.preview.tag },
        sig: out.itemSig,
      });
      bodies.push(body);
      const d = await donePOST(new Request(`http://localhost/api/sessions/${id}/done`, { method: "POST", headers: h, body }), ctx(id));
      expect(d.status).toBe(200);
      expect(await d.json()).toEqual({ ok: true });
    }
    // A non-writer: same body size, same response.
    const lurker = await joinWith(code);
    const dummyBody = buildDoneBody(1, { v: 1, kind: "dummy" });
    expect(dummyBody.length).toBe(bodies[0].length);
    const dd = await donePOST(
      new Request(`http://localhost/api/sessions/${id}/done`, { method: "POST", headers: { "x-device-token": lurker.token }, body: dummyBody }),
      ctx(id),
    );
    expect(await dd.json()).toEqual({ ok: true });

    // Originals are nowhere: not in the store, not in logs.
    const dump = store.dumpAll();
    for (const o of ORIGINALS) {
      expect(dump).not.toContain(o);
      expect(dump).not.toMatch(/Xq[789]\b.*zero sense|sick last week/i);
      for (const l of logs) expect(l).not.toContain(o.slice(0, 20));
    }
    // Device tokens are not stored in the clear.
    for (const s of students) expect(dump).not.toContain(s.token);

    // End the round early, let the grace pass, and read the results.
    await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "end" } }), ctx(id));
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 25_000);
    const view = await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json();
    vi.useRealTimers();
    expect(view.round.phase).toBe("released");
    expect(view.batch.items).toHaveLength(3);
    expect(JSON.stringify(view.batch)).not.toMatch(/sick last week/i);
    // Every count in the response is a Released value.
    for (const r of Object.values(view.batch.aggregates.tags)) expect(isReleased(r)).toBe(true);
    expect(view.joined === null || isReleased(view.joined)).toBe(true);
    assertNoRawCounts(view);

    const sv = await (await studentGET(req(`/api/sessions/${id}/student`, { headers: { "x-device-token": students[0].token } }), ctx(id))).json();
    assertNoRawCounts(sv);
    expect(sv.sentFinal).toBe(true);
  });

  it("rejects bad host keys, bad tokens and failed bot checks", async () => {
    const { id, code } = await setup();
    expect((await hostGET(req(`/api/sessions/${id}/host`, { headers: { authorization: "Bearer nope" } }), ctx(id))).status).toBe(403);
    expect((await studentGET(req(`/api/sessions/${id}/student`, { headers: { "x-device-token": "x".repeat(43) } }), ctx(id))).status).toBe(403);
    const bad = await joinPOST(req("/api/join", { method: "POST", body: { code, challenge: "a.join.4.9999999999.b", nonce: 1 } }));
    expect(bad.status).toBe(403);
    const badCreate = await createPOST(req("/api/sessions", { method: "POST", body: { challenge: "x", nonce: 0 } }));
    expect(badCreate.status).toBe(403);
  });

  it("Close & delete leaves nothing behind", async () => {
    const { id, auth, code } = await setup();
    await joinWith(code);
    expect((await store.keys(`s:${id}`)).length).toBeGreaterThan(0);
    const res = await sessionDELETE(req(`/api/sessions/${id}`, { method: "DELETE", headers: auth }), ctx(id));
    expect(res.status).toBe(200);
    expect(await store.keys(`s:${id}`)).toEqual([]);
    expect((await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).status).toBe(404);
  });
});

/**
 * Walk a response: any key that names a count about students must hold a
 * Released value. Timestamps, settings, ε and round numbers are not counts.
 */
function assertNoRawCounts(obj: unknown, path = ""): void {
  const ALLOWED_NUMBERS = /(^|\.)(now|n|writingEndsAt|closingEndsAt|pausedRemainingMs|joinCodeRotatesAt|expiresAt|releasedAt|round|k|kc|timerSec|expectedClassSize|spent|cap|remaining|cosignEndsAt|alertPercent|unsealAfter|closedAt|openedAt|percent|failedWindows)$/;
  if (typeof obj === "number") {
    expect(path, `raw number at ${path}`).toMatch(ALLOWED_NUMBERS);
    return;
  }
  if (Array.isArray(obj)) return obj.forEach((v, i) => assertNoRawCounts(v, `${path}[${i}]`));
  if (obj && typeof obj === "object") {
    if (isReleased(obj)) return;
    for (const [k, v] of Object.entries(obj)) assertNoRawCounts(v, path ? `${path}.${k}` : k);
  }
}

describe("Phase 1 done-when: a 30-student session end to end", () => {
  it("runs 30 devices through join → check → I'm done → release", async () => {
    const { id, auth, code } = await setup(5);
    const devices = [];
    for (let i = 0; i < 30; i++) devices.push(await joinWith(code));
    const sizes = new Set<number>();
    let writers = 0;
    for (let i = 0; i < devices.length; i++) {
      const h = { "x-device-token": devices[i].token };
      let body: string;
      if (i % 3 !== 2) {
        writers++;
        const r = await rewritePOST(
          req(`/api/sessions/${id}/rewrite`, { method: "POST", headers: h, body: { text: `comment ${i}: the pace in part ${i % 4} was too fast` } }),
          ctx(id),
        );
        const out = await r.json();
        body = buildDoneBody(out.round, { v: 1, kind: "real", item: { bullets: out.preview.bullets, tag: out.preview.tag }, sig: out.itemSig });
      } else {
        body = buildDoneBody(1, { v: 1, kind: "dummy" });
      }
      sizes.add(body.length);
      const d = await donePOST(new Request(`http://localhost/api/sessions/${id}/done`, { method: "POST", headers: h, body }), ctx(id));
      expect(d.status).toBe(200);
    }
    expect(sizes.size).toBe(1);
    await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "end" } }), ctx(id));
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 25_000);
    const view = await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json();
    vi.useRealTimers();
    expect(view.round.phase).toBe("released");
    expect(view.batch.items).toHaveLength(writers);
    // The batch order is not the submission order (with 20 items, identity order has probability 1/20!).
    const order = view.batch.items.map((it: { bullets: string[] }) => Number(it.bullets[0].match(/comment (\d+)/i)?.[1]));
    expect(order).not.toEqual([...order].sort((a: number, b: number) => a - b));
  });
});
