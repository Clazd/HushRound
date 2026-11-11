import { beforeEach, describe, expect, it } from "vitest";
import { POST as createPOST } from "@/app/api/compare/route";
import { DELETE as cmpDELETE, GET as cmpGET, POST as cmpPOST } from "@/app/api/compare/[id]/route";
import { compareOutcome, type CompareLocal, guestAnswer, ownerFinish, prepareOwner } from "@/lib/client/compare";
import type { CompareView } from "@/lib/compare/service";
import { blindTopics, newPsiSecret, reblind } from "@/lib/crypto/psi";
import { secureShuffle } from "@/lib/privacy/shuffle";
import { setStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";
import { ctx, req, solved } from "./helpers";

const TOPICS = Array.from({ length: 30 }, (_, i) => `Slide ${i + 1}`);

let store: MemoryStore;
beforeEach(() => {
  store = new MemoryStore();
  setStore(store);
});

async function get(id: string, token: string) {
  const res = await cmpGET(req(`/api/compare/${id}`, { headers: { "x-compare-token": token } }), ctx(id));
  return { status: res.status, view: (await res.json()) as CompareView };
}

/** Both browsers, through the real route handlers. */
async function runCompare(mine: string[], theirs: string[], mode: "items" | "count") {
  const prep = prepareOwner(TOPICS, mine, mode);
  const create = await createPOST(req("/api/compare", { method: "POST", body: { ...(await solved("create")), ...prep.body } }));
  expect(create.status).toBe(201);
  const { id, ownerToken, joinToken } = await create.json();
  const owner: CompareLocal = { role: "owner", token: ownerToken, secret: prep.secret, chosen: mine };

  const invite = await get(id, joinToken);
  expect(invite.view.role).toBe("invitee");
  expect(invite.view.ownerSize).toBe(mine.length); // set sizes are visible by design
  const ans = guestAnswer(invite.view, theirs);
  const join = await cmpPOST(req(`/api/compare/${id}`, { method: "POST", headers: { "x-compare-token": joinToken }, body: { action: "join", b1: ans.b1, a2: ans.a2 } }), ctx(id));
  expect(join.status).toBe(200);
  const { guestToken } = await join.json();
  const guest: CompareLocal = { role: "guest", token: guestToken, secret: ans.secret, chosen: theirs };

  const ov = (await get(id, ownerToken)).view;
  const ownerResult = compareOutcome(ov, owner)!;
  const fin = await cmpPOST(req(`/api/compare/${id}`, { method: "POST", headers: { "x-compare-token": ownerToken }, body: { action: "finish", b2: ownerFinish(ov, owner) } }), ctx(id));
  expect(fin.status).toBe(200);
  const guestResult = compareOutcome((await get(id, guestToken)).view, guest)!;
  return { id, ownerToken, joinToken, guestToken, ownerResult, guestResult };
}

describe("SP13 Diffie–Hellman PSI (F20)", () => {
  it("only the intersection is revealed, verified against plaintext (100 random pairs of sets)", async () => {
    for (let t = 0; t < 100; t++) {
      const mine = secureShuffle(TOPICS).slice(0, 1 + (t % 5));
      const theirs = secureShuffle(TOPICS).slice(0, 1 + ((t * 7) % 5));
      const truth = mine.filter((x) => theirs.includes(x));
      const prep = prepareOwner(TOPICS, mine, "items");
      const b = newPsiSecret();
      // Owner's view of the result and guest's view, without the relay.
      const a2 = reblind(b, prep.body.a1)!;
      const b1 = blindTopics(prep.body.salt, b, theirs);
      const b2 = reblind(prep.secret, b1)!;
      const ownerSees = mine.filter((_, i) => new Set(b2).has(a2[i]));
      const guestSees = theirs.filter((_, i) => new Set(a2).has(b2[i]));
      expect(ownerSees.sort()).toEqual([...truth].sort());
      expect(guestSees.sort()).toEqual([...truth].sort());
    }
  });

  it("items mode through the relay: both sides learn exactly the shared topics", async () => {
    const r = await runCompare(["Slide 14", "Slide 22", "Slide 3"], ["Slide 22", "Slide 9", "Slide 14", "Slide 30"], "items");
    expect(r.ownerResult).toEqual({ count: 2, items: ["Slide 14", "Slide 22"] });
    expect(r.guestResult.count).toBe(2);
    expect([...r.guestResult.items!].sort()).toEqual(["Slide 14", "Slide 22"]);
  });

  it("count mode: both sides learn only how many topics are shared", async () => {
    for (let t = 0; t < 10; t++) {
      const mine = secureShuffle(TOPICS).slice(0, 5);
      const theirs = secureShuffle(TOPICS).slice(0, 4);
      const truth = mine.filter((x) => theirs.includes(x)).length;
      const r = await runCompare(mine, theirs, "count");
      expect(r.ownerResult).toEqual({ count: truth, items: null });
      expect(r.guestResult).toEqual({ count: truth, items: null });
    }
  });

  it("the relay stores only random-looking points: no chosen topic, no secret", async () => {
    const r = await runCompare(["Slide 14", "Slide 22"], ["Slide 22"], "items");
    const raw = (await store.get(`cmp:${r.id}`))!;
    const doc = JSON.parse(raw);
    for (const k of ["a1", "b1", "a2", "b2"]) for (const p of doc[k]) expect(p).toMatch(/^[0-9a-f]{64}$/);
    // The topic LIST is shared by design; which topics each side picked is not stored anywhere in clear.
    expect(JSON.stringify({ a1: doc.a1, b1: doc.b1, a2: doc.a2, b2: doc.b2 })).not.toMatch(/Slide/);
  });

  it("enforces the 5-item cap, one guest per link, and tokens", async () => {
    const tooMany = prepareOwner(TOPICS, TOPICS.slice(0, 6), "items");
    expect((await createPOST(req("/api/compare", { method: "POST", body: { ...(await solved("create")), ...tooMany.body } }))).status).toBe(400);

    const r = await runCompare(["Slide 1"], ["Slide 1"], "items");
    // The join link was spent.
    expect((await get(r.id, r.joinToken)).status).toBe(403);
    const again = await cmpPOST(req(`/api/compare/${r.id}`, { method: "POST", headers: { "x-compare-token": r.joinToken }, body: { action: "join", b1: [], a2: [] } }), ctx(r.id));
    expect(again.status).toBe(403);
    expect((await get(r.id, "x".repeat(32))).status).toBe(403);
    // Either side can delete it.
    expect((await cmpDELETE(req(`/api/compare/${r.id}`, { method: "DELETE", headers: { "x-compare-token": r.guestToken } }), ctx(r.id))).status).toBe(200);
    expect((await get(r.id, r.ownerToken)).status).toBe(404);
  });
});
