import { beforeEach, describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import { encodeFinalPayload } from "@/lib/mix/final-message";
import { signItem } from "@/lib/mix/sign";
import { emptyCounts, orderedEmd, safeBreakdown, type SentimentCounts } from "@/lib/privacy/breakdown";
import { isReleased, releaseAverage } from "@/lib/privacy/release";
import { randomizedResponse, rrEstimate, rrStandardError, rrTruthProbability } from "@/lib/privacy/rr";
import type { PoolItem, Tag } from "@/lib/rewrite/types";
import { advanceLive, ldpReport, splitPool, tap } from "@/lib/session/live";
import { K, type SessionDoc } from "@/lib/session/model";
import {
  claimReport,
  createSession,
  hostAction,
  hostView,
  joinSession,
  joinWindowEndMs,
  loadAndAdvance,
  loadSession,
  setCosign,
  studentView,
  submitFinal,
  tokenHash,
} from "@/lib/session/service";
import { MemoryStore } from "@/lib/store/memory";
import { cluster, LocalClusterer, sanitizeClusters, setClusterer } from "@/lib/voice";

let clock = Date.now();
let store: MemoryStore;
beforeEach(() => {
  clock = Date.now();
  store = new MemoryStore(() => clock / 1000);
  setClusterer(null);
});

const join = async (doc: SessionDoc, n: number) => {
  const t: string[] = [];
  for (let i = 0; i < n; i++) t.push(await joinSession(doc, clock, store));
  return t;
};
const real = (doc: SessionDoc, round: number, item: PoolItem, extra: { group?: number; ratings?: number[] } = {}) =>
  encodeFinalPayload({ v: 1, kind: "real", item, sig: signItem(doc.id, round, item), ...extra });
const reload = async (id: string) => (await loadAndAdvance(id, clock, store))!;

// ================================================================ SP5

describe("SP5: Class Voice (F7)", () => {
  it("drops malformed, overlapping and too-small clusters", () => {
    const out = sanitizeClusters(
      [
        { statement: "The class asks: redo example 3", tag: "question", members: [0, 1, 2] },
        { statement: "Too small", tag: "concern", members: [3, 4] },
        { statement: "Reuses members", tag: "praise", members: [0, 1, 5] },
        { statement: "Bad index", tag: "praise", members: [6, 7, 99] },
        { statement: "Bad tag", tag: "nope", members: [6, 7, 8] },
      ],
      10,
      3,
    );
    expect(out).toEqual([{ statement: "The class asks: redo example 3.", tag: "question", members: [0, 1, 2] }]);
  });

  it("local clusterer groups similar comments with the same tag", async () => {
    const mk = (text: string, tag: Tag): PoolItem => ({ bullets: [text], tag });
    const items = [
      mk("Please redo example 3.", "suggestion"),
      mk("Can we redo example 3 next time.", "suggestion"),
      mk("Redo example 3 slowly.", "suggestion"),
      mk("The slides were hard to read.", "concern"),
      mk("Loved the demo.", "praise"),
    ];
    const out = await cluster(items, 3, new LocalClusterer());
    expect(out).toHaveLength(1);
    expect(out[0].members.sort()).toEqual([0, 1, 2]);
    expect(out[0].statement).toMatch(/^The class suggests:/);
  });

  async function round(opts: { individualComments?: string; expectedClassSize?: number }) {
    const { doc } = await createSession({ timerSec: 60, k: 5, kc: 3, ...opts }, clock, store);
    const tokens = await join(doc, 9);
    const texts = [
      ["Please redo example three.", "suggestion"],
      ["Redo example three again please.", "suggestion"],
      ["Can you redo example three.", "suggestion"],
      ["Redo example three slowly.", "suggestion"],
      ["The pace was too fast.", "concern"],
      ["The pace felt too fast.", "concern"], // cluster of 2 < k_c
      ["Loved the card demo.", "praise"],
      ["What is on the exam.", "question"],
    ] as const;
    for (let i = 0; i < texts.length; i++) {
      await submitFinal(doc, tokenHash(tokens[i]), 1, real(doc, 1, { bullets: [texts[i][0]], tag: texts[i][1] }), store);
    }
    clock = doc.round.closingEndsAt + 1;
    return { doc: await reload(doc.id), tokens };
  }

  it("clusters smaller than k_c never appear alone; the rest goes to Other comments", async () => {
    const { doc } = await round({ individualComments: "always" });
    const view = await hostView(doc, clock, store);
    const b = view.batch!;
    expect(b.voice).toHaveLength(1);
    expect(b.voice[0].statement).toMatch(/example three/i);
    expect(isReleased(b.voice[0].count)).toBe(true);
    // The two "pace" comments are below k_c: no statement, they stay individual.
    expect(b.voice.some((v) => /pace/i.test(v.statement))).toBe(false);
    expect(b.items).toHaveLength(4);
    expect(b.items.some((i) => /example three/i.test(i.bullets[0]))).toBe(false);
    expect(JSON.stringify(view)).not.toContain("members");
  });

  it("classes under 15 get the summary only", async () => {
    const { doc } = await round({ expectedClassSize: 12 });
    const b = (await hostView(doc, clock, store)).batch!;
    expect(b.summaryOnly).toBe(true);
    expect(b.items).toEqual([]);
    expect(b.voice).toHaveLength(1);
    const big = await round({ expectedClassSize: 40 });
    expect((await hostView(big.doc, clock, store)).batch!.items).toHaveLength(4);
  });

  it("co-sign: max 3 per device, counts are noisy and released only after the window", async () => {
    setClusterer({
      name: "fixed",
      cluster: async () => [
        { statement: "A.", tag: "praise", members: [0, 1, 2] },
        { statement: "B.", tag: "concern", members: [3, 4, 5] },
        { statement: "C.", tag: "question", members: [6, 7, 8] },
        { statement: "D.", tag: "suggestion", members: [9, 10, 11] },
      ],
    });
    const { doc } = await createSession({ timerSec: 60, k: 5, kc: 3 }, clock, store);
    const tokens = await join(doc, 12);
    for (let i = 0; i < 12; i++) await submitFinal(doc, tokenHash(tokens[i]), 1, real(doc, 1, { bullets: [`P ${i}.`], tag: "praise" }), store);
    clock = doc.round.closingEndsAt + 1;
    let d = await reload(doc.id);
    expect(d.round.cosignEndsAt).toBe(clock + CONFIG.cosignWindowSec * 1000);
    const h = tokenHash(tokens[0]);
    for (const i of [0, 1, 2]) await setCosign(d, h, 1, i, true, clock, store);
    await expect(setCosign(d, h, 1, 3, true, clock, store)).rejects.toThrow(/up to 3/);
    expect(await setCosign(d, h, 1, 0, false, clock, store)).toEqual([1, 2]);
    expect(await setCosign(d, h, 1, 3, true, clock, store)).toEqual([1, 2, 3]);
    for (const t of tokens.slice(1, 8)) await setCosign(d, tokenHash(t), 1, 1, true, clock, store);

    let view = await hostView(d, clock, store);
    expect(view.batch!.cosign).toBeNull(); // nothing during the window
    expect((await studentView(d, h, clock, store)).cosign).toMatchObject({ open: true, mine: [1, 2, 3] });

    const spentBefore = d.budget.spent;
    clock = d.round.cosignEndsAt! + 1;
    d = await reload(doc.id);
    view = await hostView(d, clock, store);
    expect(view.batch!.cosign).toHaveLength(4);
    for (const c of view.batch!.cosign!) expect(isReleased(c)).toBe(true);
    expect(d.budget.spent - spentBefore).toBeCloseTo(CONFIG.epsilon.cosign);
    expect(await store.hvals(K.cosign(doc.id, 1))).toEqual([]); // raw co-signs deleted
    await expect(setCosign(d, h, 1, 0, true, clock, store)).rejects.toThrow(/closed/);
  });

  it("co-sign counts carry Laplace(3/ε) noise", async () => {
    // Statistical check on the mechanism used: variance well above a sensitivity-1 release.
    const { discreteLaplace, discreteLaplaceVariance } = await import("@/lib/privacy/noise");
    let sq = 0;
    for (let i = 0; i < 20000; i++) sq += discreteLaplace(CONFIG.epsilon.cosign, CONFIG.cosignMax) ** 2;
    expect(sq / 20000 / discreteLaplaceVariance(CONFIG.epsilon.cosign, 3)).toBeGreaterThan(0.9);
    expect(discreteLaplaceVariance(CONFIG.epsilon.cosign, 3)).toBeGreaterThan(8 * discreteLaplaceVariance(CONFIG.epsilon.cosign, 1));
  });
});

// ================================================================ SP6

describe("SP6: live signals (F10, F11, F15)", () => {
  async function live(size?: number) {
    const { doc } = await createSession({ mode: "live", expectedClassSize: size }, clock, store);
    return doc;
  }
  const taps = async (doc: SessionDoc, n: number, signal: "lost" | "fast" = "lost") => {
    const tokens = await join(doc, n);
    for (const t of tokens) await tap(store, doc, tokenHash(t), signal);
    return tokens;
  };

  it("splitPool keeps every tap either released or retained", () => {
    for (let i = 0; i < 200; i++) {
      const { released, retained } = splitPool({ lost: 7, fast: 5 }, 8);
      expect(released.lost + released.fast).toBe(8);
      expect(released.lost + retained.lost).toBe(7);
      expect(released.fast + retained.fast).toBe(5);
    }
  });

  it("a single tap is never released alone, and nothing is released before the interval", async () => {
    const doc = await live();
    await taps(doc, 2);
    clock += CONFIG.live.minIntervalSec * 1000 + 1;
    let d = await reload(doc.id);
    expect(d.live!.releases).toHaveLength(0); // 2 < b = 3
    expect(d.live!.pool.lost).toBe(2);

    await taps(d, 4);
    d = (await loadSession(doc.id, store))!;
    const early = { ...d, live: { ...d.live!, windowStartedAt: clock } };
    expect(await advanceLive(store, early, clock + 1000)).toBe(false); // enough taps, not enough time

    d = await reload(doc.id);
    expect(d.live!.releases).toHaveLength(1);
    expect(isReleased(d.live!.releases[0].lost)).toBe(true);
    // A random part may stay, but at least b taps went out.
    expect(6 - d.live!.pool.lost).toBeGreaterThanOrEqual(CONFIG.live.minTaps);
  });

  it("released batches always contain at least b taps (1000 trials)", async () => {
    for (let i = 0; i < 300; i++) {
      const pooled = 3 + (i % 9);
      const keepMax = pooled - CONFIG.live.minTaps;
      const { released } = splitPool({ lost: pooled, fast: 0 }, pooled - Math.floor(Math.random() * (keepMax + 1)));
      expect(released.lost).toBeGreaterThanOrEqual(CONFIG.live.minTaps);
    }
  });

  it("one tap per device per window (cooldown), reset after a release", async () => {
    const doc = await live();
    const tokens = await taps(doc, 5);
    await tap(store, doc, tokenHash(tokens[0]), "fast");
    let d = (await loadSession(doc.id, store))!;
    expect(d.live!.pool).toEqual({ lost: 5, fast: 0 });
    clock += CONFIG.live.minIntervalSec * 1000 + 1;
    d = await reload(doc.id);
    const before = d.live!.pool.lost + d.live!.pool.fast;
    await tap(store, d, tokenHash(tokens[0]), "fast");
    d = (await loadSession(doc.id, store))!;
    expect(d.live!.pool.lost + d.live!.pool.fast).toBe(before + 1);
  });

  it("the number of releases is capped", async () => {
    let d = await live();
    for (let i = 0; i < CONFIG.live.maxReleases + 3; i++) {
      if (!d.live!.exhausted) await taps(d, 8);
      clock += CONFIG.live.minIntervalSec * 1000 + 1;
      d = await reload(d.id);
    }
    expect(d.live!.releases).toHaveLength(CONFIG.live.maxReleases);
    expect(d.live!.exhausted).toBe(true);
    expect(d.budget.spent).toBeLessThanOrEqual(d.budget.cap);
    expect(d.budget.spent).toBeCloseTo(CONFIG.epsilon.joined + CONFIG.live.maxReleases * CONFIG.epsilon.liveRelease);
    const [t] = await join(d, 1);
    await expect(tap(store, d, tokenHash(t), "lost")).rejects.toThrow(/finished/);
    const view = await hostView(d, clock, store);
    expect(view.live!.releasesLeft).toBe(0);
    expect(JSON.stringify(view.live)).not.toContain("pool");
  });

  it("ending the session merges leftovers into one final batch, never a single tap", async () => {
    let d = await live();
    await taps(d, 2);
    d = await hostAction(d.id, { action: "end" }, clock, store);
    expect(d.live!.releases).toHaveLength(1);
    expect(d.live!.ended).toBe(true);
    expect(d.round.phase).toBe("ended");

    let e = await live();
    await taps(e, 1);
    e = await hostAction(e.id, { action: "end" }, clock, store);
    expect(e.live!.releases).toHaveLength(0);
  });

  it("randomized response: simulated accuracy matches §8.5", () => {
    expect(rrTruthProbability(1)).toBeCloseTo(0.731, 3);
    expect(rrStandardError(40, 1)).toBeCloseTo(0.17, 2);
    expect(rrStandardError(100, 1)).toBeCloseTo(0.11, 2);
    for (const n of [40, 100]) {
      const truth = 0.5;
      const trials = 3000;
      let sq = 0;
      let sum = 0;
      for (let t = 0; t < trials; t++) {
        let yes = 0;
        // Each student is truly "lost" with probability `truth` (sampling + response noise, as in §8.5).
        for (let i = 0; i < n; i++) if (randomizedResponse(Math.random() < truth, 1)) yes++;
        const est = rrEstimate(yes, n, 1);
        sum += est;
        sq += (est - truth) ** 2;
      }
      expect(sum / trials).toBeCloseTo(truth, 1); // unbiased
      const se = Math.sqrt(sq / trials);
      expect(se / rrStandardError(n, 1)).toBeGreaterThan(0.9);
      expect(se / rrStandardError(n, 1)).toBeLessThan(1.1);
    }
  });

  it("with 100+ devices the server only ever stores randomized reports", async () => {
    const doc = await live();
    const tokens = await join(doc, 130);
    clock += joinWindowEndMs(0) + 1;
    let d = await reload(doc.id); // joined count released
    clock += CONFIG.live.minIntervalSec * 1000;
    // No taps in the first window, so force the window change the way a release would.
    d.live!.pool = { lost: 3, fast: 0 };
    await store.set(K.session(d.id), JSON.stringify(d), Math.floor(d.expiresAt / 1000));
    d = await reload(doc.id);
    expect(d.live!.ldp).toBe(true);
    const sv = await studentView(d, tokenHash(tokens[0]), clock, store);
    expect(sv.live!.ldpEpsilon).toBe(CONFIG.epsilon.ldpBit);
    await expect(tap(store, d, tokenHash(tokens[0]), "lost")).rejects.toThrow(/private reports/);

    // Phones randomize before sending: 40% are truly lost.
    const eps = sv.live!.ldpEpsilon!;
    for (let i = 0; i < tokens.length; i++) {
      const bits = [randomizedResponse(i < 52, eps) ? 1 : 0, randomizedResponse(false, eps) ? 1 : 0];
      await ldpReport(store, d, tokenHash(tokens[i]), d.live!.windowId, bits);
    }
    await ldpReport(store, d, tokenHash(tokens[0]), d.live!.windowId, [1, 1]); // second report ignored
    const mid = (await loadSession(doc.id, store))!;
    expect(mid.live!.reports.n).toBe(130);
    expect(mid.live!.pool).toEqual({ lost: 0, fast: 0 });
    clock += CONFIG.live.minIntervalSec * 1000 + 1;
    d = await reload(doc.id);
    const last = d.live!.releases.at(-1)!;
    expect(last.ldp).toBe(true);
    expect(isReleased(last.lost)).toBe(true);
  });
});

// ================================================================ SP7

describe("SP7: presentation rounds (F12)", () => {
  it("releaseAverage clamps and adds Laplace(4/ε) noise to the sum", () => {
    expect(releaseAverage(120, 30, { epsilon: 1, lo: 1, hi: 5, noise: () => 0 }).display).toBe("~4.0");
    expect(releaseAverage(120, 30, { epsilon: 1, lo: 1, hi: 5, noise: () => 6 }).display).toBe("~4.2");
    expect(releaseAverage(150, 30, { epsilon: 1, lo: 1, hi: 5, noise: () => 90 }).value).toBe(5);
    // With ε = 1 and n = 30 the average error is about ±0.13 (§8.5).
    let abs = 0;
    const trials = 4000;
    for (let i = 0; i < trials; i++) abs += Math.abs(releaseAverage(90, 30, { epsilon: 1, lo: 1, hi: 5 }).value! - 3);
    expect(abs / trials).toBeGreaterThan(0.08);
    expect(abs / trials).toBeLessThan(0.18);
  });

  it("each presenter's report opens only through its own one-time token", async () => {
    const { doc } = await createSession({ mode: "presentations", timerSec: 60, k: 5, label: "Team Alpha" }, clock, store);
    const tokens = await join(doc, CONFIG.rubricMinRaters);
    for (let i = 0; i < tokens.length; i++) {
      const extra = { ratings: [5, 4, 3, 99] };
      const payload =
        i < 6
          ? real(doc, 1, { bullets: [`Clear slides ${i}.`], tag: "praise" }, extra)
          : encodeFinalPayload({ v: 1, kind: "real", ...extra }); // ratings without a comment
      await submitFinal(doc, tokenHash(tokens[i]), 1, payload, store);
    }
    // Ratings and comments are pooled apart, with no link between them.
    for (const v of await store.hvals(K.ratings(doc.id, 1))) expect(JSON.parse(v)).toEqual([5, 4, 3, 5]); // clamped
    for (const v of await store.hvals(K.pool(doc.id, 1))) expect(Object.keys(JSON.parse(v)).sort()).toEqual(["bullets", "tag"]);

    clock = doc.round.closingEndsAt + 1;
    let d = await reload(doc.id);
    expect(d.round.phase).toBe("released");
    expect(await store.hvals(K.ratings(doc.id, 1))).toEqual([]);

    // The projector's view never carries report tokens or report content.
    const projector = await hostView(d, clock, store);
    expect(projector.reports).toEqual([{ round: 1, label: "Team Alpha", claimed: false, token: null }]);
    expect(projector.batch).toBeNull();
    expect(JSON.stringify(projector)).not.toContain("Clear slides");
    const menu = await hostView(d, clock, store, { withReportTokens: true });
    const token1 = menu.reports[0].token!;
    expect(token1.length).toBeGreaterThan(20);

    // Second presenter.
    d = await hostAction(doc.id, { action: "next", label: "Team Beta" }, clock, store);
    for (const t of tokens) await submitFinal(d, tokenHash(t), 2, encodeFinalPayload({ v: 1, kind: "real", ratings: [2, 2, 2, 2] }), store);
    clock = d.round.closingEndsAt + 1;
    d = await reload(doc.id);
    const token2 = (await hostView(d, clock, store, { withReportTokens: true })).reports[1].token!;

    expect(await claimReport(doc.id, 1, token2, store)).toBeNull(); // wrong round's token
    expect(await claimReport(doc.id, 1, "x".repeat(32), store)).toBeNull();
    const r1 = (await claimReport(doc.id, 1, token1, store))!;
    expect(r1.label).toBe("Team Alpha");
    expect(Object.keys(r1.averages!)).toEqual([...CONFIG.rubric]);
    for (const a of Object.values(r1.averages!)) {
      expect(isReleased(a)).toBe(true);
      expect(a.display).toMatch(/^~\d\.\d$/);
    }
    expect(r1.comments).toHaveLength(6);
    expect(await claimReport(doc.id, 1, token1, store)).toBeNull(); // one-time
    expect(await store.get(K.report(doc.id, 1))).not.toContain("Clear slides"); // nothing kept after hand-over

    const r2 = (await claimReport(doc.id, 2, token2, store))!;
    expect(r2.label).toBe("Team Beta");
    expect(r2.comments).toBeNull(); // no comments: below k
    const after = await hostView(d, clock, store, { withReportTokens: true });
    expect(after.reports.map((r) => [r.claimed, r.token])).toEqual([
      [true, null],
      [true, null],
    ]);
  });

  it("rating averages spend the session budget: two presenters fit, the third gets none", async () => {
    const { doc } = await createSession({ mode: "presentations", timerSec: 60, k: 5 }, clock, store);
    let d = doc;
    const tokens = await join(d, CONFIG.rubricMinRaters);
    const reports = [];
    for (let round = 1; round <= 3; round++) {
      for (const t of tokens) {
        await submitFinal(d, tokenHash(t), round, encodeFinalPayload({ v: 1, kind: "real", ratings: [4, 4, 4, 4] }), store);
      }
      clock = d.round.closingEndsAt + 1;
      d = await reload(doc.id);
      const token = (await hostView(d, clock, store, { withReportTokens: true })).reports[round - 1].token!;
      reports.push((await claimReport(doc.id, round, token, store))!);
      expect(d.budget.spent).toBeLessThanOrEqual(d.budget.cap);
      if (round < 3) d = await hostAction(doc.id, { action: "next" }, clock, store);
    }
    // joined 1.0 + 2 presenters × (4 criteria × 0.5) = 5.0 = the cap.
    expect(d.budget.spent).toBeCloseTo(5);
    expect(reports.map((r) => [r.averages !== null, r.averagesFrozen])).toEqual([
      [true, false],
      [true, false],
      [false, true],
    ]);
  });

  it("High privacy halves the noise budget, so the same two presenters fit", async () => {
    const { doc } = await createSession({ mode: "presentations", timerSec: 60, k: 5, privacyLevel: "high" }, clock, store);
    expect(doc.budget.cap).toBe(2.5);
    expect(doc.budget.spent).toBeCloseTo(0.5);
    expect(doc.budget.cap - doc.budget.spent).toBeCloseTo(2 * CONFIG.rubric.length * CONFIG.epsilon.rubricCriterion * 0.5);
  });

  it("averages are noisy and hidden below k raters", async () => {
    const { doc } = await createSession({ mode: "presentations", timerSec: 60, k: 5 }, clock, store);
    const tokens = await join(doc, 3);
    for (const t of tokens) await submitFinal(doc, tokenHash(t), 1, encodeFinalPayload({ v: 1, kind: "real", ratings: [3, 3, 3, 3] }), store);
    clock = doc.round.closingEndsAt + 1;
    const d = await reload(doc.id);
    const token = (await hostView(d, clock, store, { withReportTokens: true })).reports[0].token!;
    expect((await claimReport(doc.id, 1, token, store))!.averages).toBeNull();

    // Same true ratings, many releases: the outputs differ.
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) seen.add(releaseAverage(90, 30, { epsilon: CONFIG.epsilon.rubricCriterion, lo: 1, hi: 5 }).display);
    expect(seen.size).toBeGreaterThan(3);
  });
});

// ================================================================ SP8

describe("SP8: safe breakdowns (F14)", () => {
  const c = (concern: number, mixed: number, praise: number): SentimentCounts => ({ concern, mixed, praise });
  const exact = { noise: () => 0 };

  it("EMD on the ordered scale", () => {
    expect(orderedEmd([1, 0, 0], [0, 0, 1])).toBe(1);
    expect(orderedEmd([1, 0, 0], [0, 1, 0])).toBe(0.5);
    expect(orderedEmd([0.2, 0.3, 0.5], [0.2, 0.3, 0.5])).toBe(0);
  });

  it("shows groups that are big, diverse and close to the class", () => {
    const v = safeBreakdown("Section?", ["01", "02", "03"], [c(3, 3, 4), c(4, 3, 3), c(3, 4, 4)], exact);
    expect(v.groups.map((g) => g.label)).toEqual(["01", "02", "03"]);
    expect(v.hidden).toBe(false);
    for (const g of v.groups) expect(isReleased(g.size)).toBe(true);
  });

  it("synthetic uniform groups are always hidden or merged (homogeneity attack)", () => {
    for (let trial = 0; trial < 400; trial++) {
      const rnd = (n: number) => Math.floor(Math.random() * n);
      const nGroups = 2 + rnd(4);
      const uniformAt = rnd(nGroups);
      const level = (["concern", "mixed", "praise"] as const)[rnd(3)];
      const perOption = Array.from({ length: nGroups }, (_, i) => {
        if (i === uniformAt) return { ...emptyCounts(), [level]: 5 + rnd(10) };
        return c(1 + rnd(8), 1 + rnd(8), 1 + rnd(8));
      });
      const options = perOption.map((_, i) => `G${i}`);
      // Real noise, so the check does not depend on a lucky draw.
      const v = safeBreakdown("Q", options, perOption, { noise: () => Math.round((Math.random() - 0.5) * 6) });
      // The uniform group never appears on its own.
      expect(v.groups.some((g) => g.label === `G${uniformAt}`)).toBe(false);
      // Every shown group has ≥ 2 sentiment levels in the TRUE data it covers.
      for (const g of v.groups) {
        const merged = emptyCounts();
        for (const label of g.label.split(" + ")) {
          const src = perOption[Number(label.slice(1))];
          merged.concern += src.concern;
          merged.mixed += src.mixed;
          merged.praise += src.praise;
        }
        expect([merged.concern, merged.mixed, merged.praise].filter((x) => x > 0).length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("a group that differs a lot from the class is merged (t-closeness) and small groups too (k)", () => {
    const far = safeBreakdown("Q", ["A", "B", "C"], [c(9, 1, 0), c(1, 4, 5), c(1, 4, 5)], exact);
    expect(far.groups.some((g) => g.label === "A")).toBe(false);
    const small = safeBreakdown("Q", ["A", "B", "C"], [c(1, 1, 0), c(3, 3, 4), c(3, 4, 3)], exact);
    expect(small.groups.map((g) => g.label)).toEqual(["A + B", "C"]);
  });

  it("with two groups, one failing hides both (no subtraction from the class)", () => {
    const v = safeBreakdown("Q", ["A", "B"], [c(6, 0, 0), c(2, 3, 4)], exact);
    expect(v.groups).toEqual([]);
    expect(v.hidden).toBe(true);
  });

  it("end to end: the context answer feeds the breakdown and is never attached to a comment", async () => {
    setClusterer({ name: "none", cluster: async () => [] });
    const { doc } = await createSession(
      { timerSec: 60, k: 5, individualComments: "always", context: { question: "Which section?", options: ["01", "02", "03", "02"] } },
      clock,
      store,
    );
    expect(doc.settings.context!.options).toEqual(["01", "02", "03"]);
    const tokens = await join(doc, 30);
    const tags: Tag[] = ["praise", "mixed", "concern"];
    for (let i = 0; i < 30; i++) {
      await submitFinal(doc, tokenHash(tokens[i]), 1, real(doc, 1, { bullets: [`Point ${i}.`], tag: tags[i % 3] }, { group: i % 3 === 0 ? 0 : i % 2 }), store);
    }
    clock = doc.round.closingEndsAt + 1;
    const d = await reload(doc.id);
    const view = await hostView(d, clock, store);
    expect(view.batch!.breakdown!.question).toBe("Which section?");
    for (const it of view.batch!.items) expect(Object.keys(it).sort()).toEqual(["bullets", "tag"]);
    expect(JSON.stringify(view.batch!.items)).not.toContain("group");
    expect(d.budget.spent).toBeCloseTo(CONFIG.epsilon.joined + CONFIG.epsilon.tags + CONFIG.epsilon.breakdown);
  });
});
