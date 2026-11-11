import { type BrowserContext, expect, type Page, test, devices } from "@playwright/test";
import { recordRequests, scanQr, thirdParty } from "./util";

test.setTimeout(240_000);

const COMMENTS = [
  "i didnt understand part 3 at all, the proof went way over my head",
  "I was sick last week so I'm lost on the DP part",
  "loved the card shuffle demo, super helpful",
  "too much content, too little time. maybe slow down?",
  "Can you redo example 3 next time?",
];

test("Phase 1 end to end: create, scan, write, mix, reveal, results, PDF, below-k, close", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);

  // ---- SP1: home → QR in ≤ 3 taps.
  let taps = 0;
  await page.goto("/");
  await page.getByTestId("start-round").click();
  taps++;
  // (Optional settings, not part of the tap count: list every comment even in a small class.)
  await page.getByText("More options").click();
  await page.getByTestId("always-individual").check();
  await page.getByTestId("start").click();
  taps++;
  await expect(page.getByTestId("qr-panel")).toBeVisible();
  expect(taps).toBeLessThanOrEqual(3);
  const sessionId = page.url().split("/p/")[1];

  // ---- The host key never appears in the projector's DOM.
  const hostKey = await page.evaluate((id) => localStorage.getItem(`hr:host:${id}`), sessionId);
  expect(hostKey).toBeTruthy();
  expect(await page.content()).not.toContain(hostKey!);

  // ---- A student joins by scanning the QR.
  const joinUrl = await scanQr(page);
  expect(joinUrl).toMatch(new RegExp(`^${baseURL}/j/[A-Z2-9]{6}$`));

  const students: { ctx: BrowserContext; page: Page; doneBodies: string[] }[] = [];
  for (let i = 0; i < COMMENTS.length + 1; i++) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    recordRequests(ctx, urls);
    const p = await ctx.newPage();
    const doneBodies: string[] = [];
    p.on("request", (r) => {
      if (r.url().endsWith("/done")) doneBodies.push(r.postData() ?? "");
    });
    await p.goto(joinUrl);
    await expect(p.getByTestId("youre-in")).toBeVisible();
    students.push({ ctx, page: p, doneBodies });
  }

  // ---- SP2: write and check privacy. The last student writes nothing.
  for (let i = 0; i < COMMENTS.length; i++) {
    const p = students[i].page;
    await p.getByRole("textbox").fill(COMMENTS[i]);
    await p.getByTestId("check-privacy").click();
    await expect(p.getByTestId("s3")).toBeVisible();
    await expect(p.getByTestId("preview-bullets")).toBeVisible();
    if (i === 1) {
      // Flagged quasi-identifier → use the generic version.
      await expect(p.getByText("This might point to you")).toBeVisible();
      await p.getByRole("button", { name: "Use generic version" }).click();
      await expect(p.getByTestId("preview-bullets")).toContainText("personal reasons");
      await expect(p.getByTestId("preview-bullets")).not.toContainText(/sick/i);
    }
    await p.getByTestId("approve").click();
    await expect(p.getByText("Your comment is in the mix.")).toBeVisible();
  }
  // Nothing was sent yet: approved comments stay on the phone until "I'm done".
  for (const s of students) expect(s.doneBodies).toEqual([]);

  // ---- SP3: host ends early; everyone taps the same "I'm done".
  await page.getByTestId("host-controls").click();
  await page.getByTestId("end-early").click();
  await expect(page.getByTestId("closing")).toBeVisible();
  for (const s of students) {
    await expect(s.page.getByTestId("s5")).toBeVisible({ timeout: 10_000 });
    await s.page.getByTestId("im-done").click();
    await expect(s.page.getByText("Thanks. You're done.")).toBeVisible();
  }
  // Writers and non-writers produced identical-size requests to the same endpoint.
  const sizes = students.map((s) => s.doneBodies.map((b) => b.length));
  for (const s of sizes) expect(s).toHaveLength(1);
  expect(new Set(sizes.flat()).size).toBe(1);

  // ---- SP4: the reveal plays (~6 s), then results.
  const reveal = page.getByTestId("reveal");
  await expect(reveal).toBeVisible({ timeout: 40_000 });
  const t0 = Date.now();
  await expect(page.getByTestId("results")).toBeVisible({ timeout: 15_000 });
  const revealMs = Date.now() - t0;
  expect(revealMs).toBeGreaterThan(4500);
  expect(revealMs).toBeLessThan(8000);

  await expect(page.getByTestId("comment")).toHaveCount(COMMENTS.length);
  // The weather appears only when the noisy counts support a class mood; it never claims a mood from too few comments.
  await expect(page.getByTestId("results")).not.toContainText("Quiet skies");
  await expect(page.getByTestId("results")).not.toContainText("· few");
  // Every number that IS shown is "~N", never raw.
  const chipTexts = await page.locator('[data-testid="tag-counts"] [data-testid^="tag-"]').allInnerTexts();
  for (const t of chipTexts) expect(t).toMatch(/· ~\d+$/);
  expect(await page.content()).not.toContain(hostKey!);
  // The original (pre-rewrite) text never reaches the projector.
  await expect(page.getByText(/sick last week/i)).toHaveCount(0);

  // ---- PDF downloads with no server request.
  const during: string[] = [];
  const onReq = (r: { url: () => string }) => during.push(r.url());
  page.on("request", onReq);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-pdf").click()]);
  await page.waitForTimeout(500);
  page.off("request", onReq);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  expect(during.filter((u) => !u.startsWith("blob:"))).toEqual([]);

  // ---- Below k: next round with only 2 writers reveals nothing.
  await page.getByTestId("next-round").click();
  await expect(page.getByTestId("qr-panel")).toBeVisible();
  for (let i = 0; i < 2; i++) {
    const p = students[i].page;
    await expect(p.getByTestId("s2")).toBeVisible({ timeout: 10_000 });
    await p.getByRole("textbox").fill("Round two comment that should never be shown");
    await p.getByTestId("check-privacy").click();
    await p.getByTestId("approve").click();
  }
  await page.getByTestId("host-controls").click();
  await page.getByTestId("end-early").click();
  for (const s of students) {
    await expect(s.page.getByTestId("s5")).toBeVisible({ timeout: 10_000 });
    await s.page.getByTestId("im-done").click();
  }
  await expect(page.getByTestId("below-k")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText("Round two comment")).toHaveCount(0);
  await expect(students[0].page.getByTestId("below-k")).toBeVisible({ timeout: 10_000 });

  // ---- Close & delete.
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("host-controls").click();
  await page.getByRole("menuitem", { name: /Close & delete now/ }).click();
  await expect(page.getByText("Session closed and deleted.")).toBeVisible();
  await expect(students[0].page.getByTestId("session-ended")).toBeVisible({ timeout: 10_000 });
  const gone = await page.request.get(`/api/sessions/${sessionId}/host`, { headers: { authorization: `Bearer ${hostKey}` } });
  expect(gone.status()).toBe(404);

  expect(thirdParty(urls, baseURL!)).toEqual([]);
  for (const s of students) await s.ctx.close();
});

test("the reveal can be skipped and has a reduced-motion version", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/styleguide");
  await page.getByTestId("play-reveal").click();
  await expect(page.getByTestId("reveal")).toBeVisible();
  // Reduced motion: no shuffle stage, ends in about 2 s.
  await expect(page.getByTestId("reveal")).toHaveAttribute("data-stage", "sky", { timeout: 2000 });
  await expect(page.getByTestId("reveal")).toBeHidden({ timeout: 4000 });
  await ctx.close();

  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto("/styleguide");
  await p2.getByTestId("play-reveal").click();
  await expect(p2.getByTestId("reveal")).toBeVisible();
  await p2.getByTestId("skip-reveal").click();
  await expect(p2.getByTestId("reveal")).toBeHidden();
  await ctx2.close();
});
