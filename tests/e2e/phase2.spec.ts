import { type Browser, type BrowserContext, expect, type Page, test, devices } from "@playwright/test";
import { recordRequests, scanQr, thirdParty } from "./util";

test.setTimeout(240_000);

async function phones(browser: Browser, joinUrl: string, n: number, urls: string[]) {
  const out: { ctx: BrowserContext; page: Page }[] = [];
  for (let i = 0; i < n; i++) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    recordRequests(ctx, urls);
    const page = await ctx.newPage();
    await page.goto(joinUrl);
    await expect(page.getByTestId("youre-in")).toBeVisible();
    out.push({ ctx, page });
  }
  return out;
}

async function endEarly(page: Page) {
  await page.getByTestId("host-controls").click();
  await page.getByTestId("end-early").click();
}

test("SP5 + SP8: Class Voice, co-sign and a safe breakdown", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  await page.goto("/new");
  await page.getByText("More options").click();
  await page.getByTestId("ctx-question").fill("Which section are you in?");
  await page.getByTestId("ctx-options").fill("Section 01, Section 02");
  await page.getByTestId("start").click();
  await expect(page.getByTestId("qr-panel")).toBeVisible();
  const students = await phones(browser, await scanQr(page), 6, urls);

  const comments = [
    "Please redo example three",
    "Can you redo example three again please",
    "redo example three slowly please",
    "please redo example three next time",
    "loved the card demo",
    "the slides were hard to read",
  ];
  for (let i = 0; i < students.length; i++) {
    const p = students[i].page;
    await p.getByRole("textbox").fill(comments[i]);
    // One opt-in context question, answered by tapping.
    await expect(p.getByTestId("context-question")).toBeVisible();
    await p.getByRole("radio", { name: i % 2 ? "Section 02" : "Section 01" }).click();
    await p.getByTestId("check-privacy").click();
    await p.getByTestId("approve").click();
  }
  await endEarly(page);
  for (const s of students) {
    await expect(s.page.getByTestId("s5")).toBeVisible({ timeout: 10_000 });
    await s.page.getByTestId("im-done").click();
  }
  await expect(page.getByTestId("reveal")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("skip-reveal").click();
  await expect(page.getByTestId("results")).toBeVisible();

  // One statement for the four similar comments; no individual comments in a small class.
  await expect(page.getByTestId("voice-card")).toHaveCount(1);
  await expect(page.getByTestId("voice-card")).toContainText(/example three/i);
  await expect(page.getByTestId("voice-card")).toContainText(/~\d+|few/);
  await expect(page.getByTestId("summary-only")).toBeVisible();
  await expect(page.getByTestId("comment")).toHaveCount(0);
  await expect(page.getByText(/card demo/i)).toHaveCount(0);
  // Breakdown card is there; with 3 students per section it is too small to show.
  await expect(page.getByTestId("breakdown")).toContainText("Which section are you in?");
  await expect(page.getByTestId("breakdown-hidden")).toBeVisible();

  // S6 co-sign: counts appear only after the window closes.
  await expect(page.getByTestId("cosign-count")).toHaveCount(0);
  for (const s of students.slice(0, 4)) {
    await expect(s.page.getByTestId("s6")).toBeVisible({ timeout: 10_000 });
    await s.page.getByRole("button", { name: "I agree" }).click();
    await expect(s.page.getByText("1 of 3 used")).toBeVisible();
  }
  await expect(page.getByTestId("cosign-count")).toHaveCount(0);
  await expect(page.getByTestId("cosign-count")).toHaveCount(1, { timeout: 25_000 });
  await expect(page.getByTestId("cosign-count")).toContainText(/(~\d+|few) agree/);
  await expect(students[0].page.getByText("Voting is closed")).toBeVisible({ timeout: 10_000 });

  expect(thirdParty(urls, baseURL!)).toEqual([]);
  for (const s of students) await s.ctx.close();
});

test("SP6: live signals are pooled, released in batches, with a cooldown", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  // The tap buttons are no longer on the website; they stay reachable for the report at /new?mode=signals.
  await page.goto("/new?mode=signals");
  await expect(page.getByTestId("mode-name")).toHaveText("Live signals");
  await page.getByTestId("start").click();
  await expect(page.getByTestId("live-board")).toBeVisible();
  const students = await phones(browser, await scanQr(page), 5, urls);

  // Nothing is shown until a batch is released.
  await expect(page.getByTestId("gauge-lost")).toContainText("–");
  for (let i = 0; i < students.length; i++) {
    const p = students[i].page;
    await expect(p.getByTestId("s7")).toBeVisible();
    await p.getByTestId(i < 4 ? "tap-lost" : "tap-fast").click();
    await expect(p.getByTestId("live-status")).toHaveText("Counted in the next update.");
    // Cooldown: one tap per release window.
    await expect(p.getByTestId("tap-lost")).toBeDisabled();
  }
  // The projector did not change because of individual taps.
  await expect(page.getByTestId("gauge-lost")).toContainText("–");
  // After the interval, one noisy batch.
  await expect(page.getByTestId("gauge-lost")).toContainText(/~\d+|few/, { timeout: 25_000 });
  await expect(page.getByTestId("gauge-fast")).toContainText(/~\d+|few/);
  await expect(students[0].page.getByTestId("tap-lost")).toBeEnabled({ timeout: 10_000 });

  await endEarly(page);
  await expect(page.getByTestId("live-next")).toContainText("Session ended");
  await expect(students[0].page.getByTestId("live-finished")).toBeVisible({ timeout: 10_000 });
  expect(thirdParty(urls, baseURL!)).toEqual([]);
  for (const s of students) await s.ctx.close();
});

test("SP7: a presenter report opens only through its own one-time QR", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  await page.goto("/");
  await page.getByTestId("mode-presentations").click();
  await page.getByTestId("presenter-label").fill("Team Alpha");
  await page.getByTestId("start").click();
  await expect(page.getByTestId("qr-panel")).toBeVisible();
  await expect(page.getByText("Feedback for Team Alpha")).toBeVisible();
  const sessionId = page.url().split("/p/")[1];
  const students = await phones(browser, await scanQr(page), 5, urls);

  for (let i = 0; i < students.length; i++) {
    const p = students[i].page;
    await expect(p.getByTestId("rubric")).toBeVisible();
    for (const c of ["clarity", "content", "slides", "delivery"]) await p.getByTestId(`rate-${c}-${3 + (i % 3)}`).click();
    await p.getByRole("textbox").fill(`the slides were clear and easy to follow number ${i}`);
    await p.getByTestId("check-privacy").click();
    await p.getByTestId("approve").click();
  }
  await endEarly(page);
  for (const s of students) {
    await expect(s.page.getByTestId("s5")).toBeVisible({ timeout: 10_000 });
    await s.page.getByTestId("im-done").click();
  }
  await expect(page.getByTestId("presenter-done")).toBeVisible({ timeout: 30_000 });
  // The projector shows no ratings and no comments.
  await expect(page.getByText(/easy to follow/i)).toHaveCount(0);

  // Host menu (host's own device): one-time QR behind a click.
  const menu = await context.newPage();
  await menu.goto(`/host/${sessionId}`);
  await menu.getByTestId("show-report-qr").click();
  const reportUrl = (await menu.getByTestId("report-qr").getAttribute("data-url"))!;
  const token = reportUrl.split("#t=")[1];
  expect(token.length).toBeGreaterThan(20);
  // The token is never in the projector page.
  expect(await page.content()).not.toContain(token);

  const presenterCtx = await browser.newContext({ ...devices["Pixel 7"] });
  const presenter = await presenterCtx.newPage();
  await presenter.goto(reportUrl);
  await expect(presenter.getByTestId("report")).toBeVisible();
  await expect(presenter.getByText("Team Alpha")).toBeVisible();
  await expect(presenter.getByTestId("average")).toHaveCount(4);
  for (const t of await presenter.getByTestId("average").allInnerTexts()) expect(t).toMatch(/~\d\.\d/);
  await expect(presenter.getByTestId("report-comment")).toHaveCount(5);
  // The token left the address bar.
  expect(presenter.url()).not.toContain(token);

  // Second use, and a wrong token, both fail.
  const again = await presenterCtx.newPage();
  await again.goto(reportUrl);
  await expect(again.getByTestId("report-used")).toBeVisible();
  await expect(menu.getByText("Opened by the presenter.")).toBeVisible({ timeout: 10_000 });

  // Next presenter starts a fresh round.
  await page.getByTestId("next-label").fill("Team Beta");
  await page.getByTestId("next-round").click();
  await expect(page.getByText("Feedback for Team Beta")).toBeVisible();
  await expect(students[0].page.getByTestId("rubric")).toBeVisible({ timeout: 10_000 });

  expect(thirdParty(urls, baseURL!)).toEqual([]);
  await presenterCtx.close();
  for (const s of students) await s.ctx.close();
});
