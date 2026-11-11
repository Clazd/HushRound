import { describe, expect, it } from "vitest";
import { CONFIG } from "@/lib/config";
import { encodeFinalPayload } from "@/lib/mix/final-message";
import { weatherFromNoisy } from "@/lib/privacy/weather";
import { claimReport, createSession, hostAction, hostView, joinSession, loadSession, submitFinal, tokenHash } from "@/lib/session/service";
import { MemoryStore } from "@/lib/store/memory";

describe("results only say what the data supports", () => {
  it("no weather (class mood) when there are too few praise/concern comments", () => {
    expect(weatherFromNoisy({ praise: 1, mixed: 0, concern: 1 }, 5).mood).toBe(false);
    expect(weatherFromNoisy({ praise: 1, mixed: 0, concern: 1 }, 5).headline).not.toMatch(/not much/);
    const stormy = weatherFromNoisy({ praise: 1, mixed: 1, concern: 8 }, 5);
    expect(stormy).toMatchObject({ mood: true, weather: "stormy" });
  });

  it(`presenter averages need ${CONFIG.rubricMinRaters} raters; below that none is shown and no ε is spent`, async () => {
    const store = new MemoryStore();
    let clock = Date.now();
    const created = (await createSession({ mode: "presentations", timerSec: 60, k: 5 }, clock, store)).doc;
    const tokens: string[] = [];
    for (let i = 0; i < CONFIG.rubricMinRaters - 1; i++) tokens.push(await joinSession(created, clock, store));
    const doc = await hostAction(created.id, { action: "start" }, clock, store);
    for (const t of tokens) await submitFinal(doc, tokenHash(t), 1, encodeFinalPayload({ v: 1, kind: "real", ratings: [4] }), store);
    clock = doc.round.closingEndsAt + 1;
    const view = await hostView((await loadSession(doc.id, store))!, clock, store, { withReportTokens: true });
    const { loadAndAdvance } = await import("@/lib/session/service");
    const d = (await loadAndAdvance(doc.id, clock, store))!;
    const token = (await hostView(d, clock, store, { withReportTokens: true })).reports[0].token!;
    const report = (await claimReport(doc.id, 1, token, store))!;
    expect(view).toBeTruthy();
    expect(report.averages).toBeNull();
    expect(report.averagesFrozen).toBe(false);
    expect(report.minRaters).toBe(CONFIG.rubricMinRaters);
    expect(d.budget.spent).toBeCloseTo(CONFIG.epsilon.joined);
  });
});
