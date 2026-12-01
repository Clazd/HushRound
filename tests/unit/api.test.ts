import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createPOST } from "@/app/api/sessions/route";
import { DELETE as sessionDELETE } from "@/app/api/sessions/[id]/route";
import { GET as hostGET, POST as hostPOST } from "@/app/api/sessions/[id]/host/route";
import { GET as joinGET, POST as joinPOST } from "@/app/api/join/route";
import { GET as studentGET } from "@/app/api/sessions/[id]/student/route";
import { POST as gatePOST } from "@/app/api/sessions/[id]/gate/route";
import { POST as generalizePOST } from "@/app/api/sessions/[id]/generalize/route";
import { CONFIG } from "@/lib/config";
import { isReleased } from "@/lib/privacy/release";
import { setPoolKeep } from "@/lib/session/gate";
import { setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";
import { ctx, req, solved } from "./helpers";

let store: MemoryStore;
let logs: string[];

beforeEach(() => {
  store = new MemoryStore();
  setStore(store);
  setPoolKeep(0); // the whole pool goes out, so the vote's size is known
  logs = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logs.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  setPoolKeep(null);
});

async function setup(k = 3) {
  const create = await createPOST(req("/api/sessions", { method: "POST", body: { ...(await solved("create")), settings: { k } } }));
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

async function later<T>(ms: number, fn: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + ms);
  try {
    return await fn();
  } finally {
    vi.useRealTimers();
  }
}

const VOTE = CONFIG.gate.voteWindowSec * 1000;

/** The professor taps Start vote. */
async function startVote(id: string, auth: Record<string, string>) {
  const res = await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "start-vote" } }), ctx(id));
  expect(res.status).toBe(200);
  return res.json();
}

describe("API: one question through the route handlers", () => {
  it("never stores or logs the original text, and only releases through the pipeline", async () => {
    const { id, auth, code } = await setup(3);
    expect((await (await joinGET(req(`/api/join?code=${code}`))).json()).valid).toBe(true);
    expect((await (await joinGET(req(`/api/join?code=ZZZZZZ`))).json()).valid).toBe(false);

    const ORIGINALS = [
      "honestly the proof on slide 12 made zero sense, can u redo it Xq7",
      "I was sick last week so can you explain the DP part again Xq8",
      "why does the card shuffle demo need a random key?? Xq9",
    ];
    const students = await Promise.all(ORIGINALS.map(() => joinWith(code)));
    for (let i = 0; i < students.length; i++) {
      const h = { "x-device-token": students[i].token };
      const r = await gatePOST(req(`/api/sessions/${id}/gate`, { method: "POST", headers: h, body: { action: "check", text: ORIGINALS[i] } }), ctx(id));
      expect(r.status).toBe(200);
      let out = await r.json();
      const quasi = out.preview.flags.findIndex((f: { kind: string }) => f.kind === "quasi");
      if (quasi >= 0) {
        const g = await generalizePOST(
          req(`/api/sessions/${id}/generalize`, { method: "POST", headers: h, body: { preview: out.preview, previewSig: out.previewSig, flagIndex: quasi } }),
          ctx(id),
        );
        expect(g.status).toBe(200);
        out = await g.json();
      }
      const sent = await gatePOST(
        req(`/api/sessions/${id}/gate`, { method: "POST", headers: h, body: { action: "ask", item: { bullets: out.preview.bullets, tag: out.preview.tag }, sig: out.itemSig } }),
        ctx(id),
      );
      expect(sent.status).toBe(200);
      expect(await sent.json()).toEqual({ ok: true });
    }

    // Unsigned or tampered text never enters the pool.
    const forged = await gatePOST(
      req(`/api/sessions/${id}/gate`, { method: "POST", headers: { "x-device-token": students[0].token }, body: { action: "ask", item: { bullets: ["Forged?"], tag: "question" }, sig: "0".repeat(64) } }),
      ctx(id),
    );
    expect(forged.status).toBe(409);

    // Originals are nowhere: not in the store, not in logs.
    const dump = store.dumpAll();
    for (const o of ORIGINALS) {
      expect(dump).not.toContain(o);
      expect(dump).not.toMatch(/Xq[789]\b.*zero sense|sick last week/i);
      for (const l of logs) expect(l).not.toContain(o.slice(0, 20));
    }
    // Device tokens are not stored in the clear.
    for (const s of students) expect(dump).not.toContain(s.token);

    // After Start vote the class sees the batch; the professor still sees nothing.
    assertNoRawCounts(await startVote(id, auth));
    const [sv, view] = await later(1000, async () => [
      await (await studentGET(req(`/api/sessions/${id}/student`, { headers: { "x-device-token": students[0].token } }), ctx(id))).json(),
      await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json(),
    ]);
    expect(sv.gate.open).toHaveLength(3);
    expect(JSON.stringify(sv)).not.toMatch(/sick last week/i);
    expect(view.gate.approved).toEqual([]);
    expect(view.gate).not.toHaveProperty("open");
    expect(view.joined === null || isReleased(view.joined)).toBe(true);
    assertNoRawCounts(view);
    assertNoRawCounts(sv);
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
 * Released value. Timestamps, settings and ε are not counts.
 */
function assertNoRawCounts(obj: unknown, path = ""): void {
  const ALLOWED_NUMBERS = /(^|\.)(now|joinCodeRotatesAt|expiresAt|endsAt|voteEndsAt|voteSec|round|at|spent|approvals|agreeShare|perRound)$/;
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

describe("a 30-student session end to end", () => {
  it("30 devices: every vote request is the same size, and only approved questions reach the host", async () => {
    const { id, auth, code } = await setup(5);
    const devices: { sessionId: string; token: string }[] = [];
    for (let i = 0; i < 30; i++) devices.push(await joinWith(code));
    for (let i = 0; i < 4; i++) {
      const h = { "x-device-token": devices[i].token };
      const out = await (await gatePOST(req(`/api/sessions/${id}/gate`, { method: "POST", headers: h, body: { action: "check", text: `Can you go over part ${i + 1} again?` } }), ctx(id))).json();
      const sent = await gatePOST(
        req(`/api/sessions/${id}/gate`, { method: "POST", headers: h, body: { action: "ask", item: { bullets: out.preview.bullets, tag: out.preview.tag }, sig: out.itemSig } }),
        ctx(id),
      );
      expect(sent.status).toBe(200);
    }
    await startVote(id, auth);
    const open = (await (await studentGET(req(`/api/sessions/${id}/student`, { headers: { "x-device-token": devices[0].token } }), ctx(id))).json()).gate.open;
    expect(open).toHaveLength(4); // the whole pool, in one batch
    const sizes = new Set<number>();
    await later(1000, async () => {
      for (const [i, d] of devices.entries()) {
        for (const q of open) {
          const body = JSON.stringify({ action: "vote", item: q.id, v: i % 5 === 0 ? "s" : i % 4 === 0 ? "d" : "a" });
          sizes.add(body.length);
          const r = await gatePOST(new Request(`http://localhost/api/sessions/${id}/gate`, { method: "POST", headers: { "x-device-token": d.token }, body }), ctx(id));
          expect(r.status).toBe(200);
        }
      }
    });
    expect(sizes.size).toBe(1);
    const view = await later(VOTE + 1000, async () => (await (await hostGET(req(`/api/sessions/${id}/host`, { headers: auth }), ctx(id))).json()));
    for (const a of view.gate.approved) {
      expect(Object.keys(a).sort()).toEqual(["at", "bullets", "id"]);
    }
    assertNoRawCounts(view);
    const end = await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "end" } }), ctx(id));
    expect(end.status).toBe(200);
    expect((await end.json()).gate.ended).toBe(true);
    const bad = await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "next" } }), ctx(id));
    expect(bad.status).toBe(400);
  });
});

describe("closing joining", () => {
  it("removes the code from the projector and refuses new phones; reopening gives a fresh code", async () => {
    const { id, auth, code } = await setup();
    await joinWith(code);
    const closed = await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "close-join" } }), ctx(id));
    const view = await closed.json();
    expect(view.joinOpen).toBe(false);
    expect(view.joinCode).toBeNull();
    expect(await (await joinGET(req(`/api/join?code=${code}`))).json()).toEqual({ valid: false, closed: true });
    const refused = await joinPOST(req("/api/join", { method: "POST", body: { code, ...(await solved("join")) } }));
    expect(refused.status).toBe(403);
    const reopened = await (await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "open-join" } }), ctx(id))).json();
    expect(reopened.joinOpen).toBe(true);
    expect(typeof reopened.joinCode).toBe("string");
  });

  it("Stop questions refuses the privacy check too (no AI call), and both views say so", async () => {
    const { id, auth, code } = await setup();
    const phone = { "x-device-token": (await joinWith(code)).token };
    const host = await (await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "close-ask" } }), ctx(id))).json();
    expect(host.gate.askClosed).toBe(true);
    const chk = await gatePOST(req(`/api/sessions/${id}/gate`, { method: "POST", headers: phone, body: { action: "check", text: "Can you go over part 2 again?" } }), ctx(id));
    expect(chk.status).toBe(409);
    const sv = await (await studentGET(req(`/api/sessions/${id}/student`, { headers: phone }), ctx(id))).json();
    expect(sv.gate.askClosed).toBe(true);
  });

  it("Start vote with fewer than 3 waiting is refused and does not say how many", async () => {
    const { id, auth } = await setup();
    const res = await hostPOST(req(`/api/sessions/${id}/host`, { method: "POST", headers: auth, body: { action: "start-vote" } }), ctx(id));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Not enough questions yet/);
  });
});
