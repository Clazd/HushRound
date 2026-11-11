import { type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
import { recordRequests, scanQr, thirdParty } from "./util";

test.setTimeout(180_000);

async function liveSession(page: Page, tally: "two-server" | "alert") {
  await page.goto("/new?mode=signals");
  await page.getByText("More options").click();
  await page.getByTestId(`tally-${tally}`).click();
  await expect(page.getByTestId(`tally-${tally}`)).toContainText("(demo)");
  await page.getByTestId("start").click();
  await expect(page.getByTestId("live-board")).toBeVisible();
}

async function phones(browser: import("@playwright/test").Browser, joinUrl: string, n: number, urls: string[], bodies: string[]) {
  const out: { ctx: BrowserContext; page: Page }[] = [];
  for (let i = 0; i < n; i++) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    recordRequests(ctx, urls);
    ctx.on("request", (r) => {
      if (r.url().endsWith("/live") && r.method() === "POST") bodies.push(r.postData() ?? "");
    });
    const page = await ctx.newPage();
    await page.goto(joinUrl);
    await expect(page.getByTestId("two-server-note")).toBeVisible();
    out.push({ ctx, page });
  }
  return out;
}

test("SP11: two-server tally — phones send random shares, the board shows noisy counts", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  await liveSession(page, "two-server");
  const bodies: string[] = [];
  const students = await phones(browser, await scanQr(page), 4, urls, bodies);
  for (const s of students.slice(0, 3)) await s.page.getByTestId("tap-lost").click();
  await expect(page.getByTestId("live-board")).toContainText("neither saw a single tap", { timeout: 40_000 });
  await expect(page.getByTestId("gauge-lost")).toContainText(/~\d+|few/, { timeout: 40_000 });

  // Every phone reported, tapped or not, with the same shape: two random numbers and a blob for Server B.
  expect(bodies.length).toBeGreaterThanOrEqual(4);
  for (const b of bodies) {
    const parsed = JSON.parse(b) as { a: number[]; b: string };
    expect(parsed.a).toHaveLength(2);
    expect(parsed.a.some((v) => v > 1)).toBe(true); // shares, not 0/1 taps
  }
  expect(new Set(bodies.map((b) => JSON.parse(b).b.length)).size).toBe(1);
  // Phones only ever talk to Server A (B's share is relayed, encrypted to B).
  expect(thirdParty(urls, baseURL!)).toEqual([]);
  for (const s of students) await s.ctx.close();
});

test("SP12: the garbled-circuit alert shows only yes/no (demo)", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  await liveSession(page, "alert");
  const bodies: string[] = [];
  const students = await phones(browser, await scanQr(page), 4, urls, bodies);
  for (const s of students.slice(0, 3)) await s.page.getByTestId("tap-lost").click();
  await expect(page.getByTestId("alert-answer")).toHaveText(/^(Yes|No)$/, { timeout: 40_000 });
  await expect(page.getByTestId("alert-card")).toContainText("Demo");
  // No count is anywhere on the board.
  await expect(page.getByTestId("gauge-lost")).toHaveCount(0);
  expect(thirdParty(urls, baseURL!)).toEqual([]);
  for (const s of students) await s.ctx.close();
});
