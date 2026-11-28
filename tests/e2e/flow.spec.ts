import { type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
import { recordRequests, scanQr, thirdParty } from "./util";

test("end to end: create, scan, end the session, close & delete", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);

  // ---- Home → QR in ≤ 3 taps.
  let taps = 0;
  await page.goto("/");
  await expect(page.getByTestId("step")).toHaveCount(4);
  await page.getByTestId("start-round").click();
  taps++;
  await expect(page.getByTestId("mode-name")).toHaveText("Live questions");
  await page.getByTestId("start").click();
  taps++;
  await expect(page.getByTestId("qr-panel")).toBeVisible();
  await expect(page.getByTestId("gate-empty")).toBeVisible();
  expect(taps).toBeLessThanOrEqual(3);
  const sessionId = page.url().split("/p/")[1];

  // ---- The host key never appears in the projector's DOM.
  const hostKey = await page.evaluate((id) => localStorage.getItem(`hr:host:${id}`), sessionId);
  expect(hostKey).toBeTruthy();
  expect(await page.content()).not.toContain(hostKey!);

  // ---- Students join by scanning the QR.
  const joinUrl = await scanQr(page);
  expect(joinUrl).toMatch(new RegExp(`^${baseURL}/j/[A-Z2-9]{6}$`));
  const students: { ctx: BrowserContext; page: Page }[] = [];
  for (let i = 0; i < 2; i++) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    recordRequests(ctx, urls);
    const p = await ctx.newPage();
    await p.goto(joinUrl);
    await expect(p.getByTestId("youre-in")).toBeVisible();
    await expect(p.getByTestId("no-questions")).toBeVisible();
    students.push({ ctx, page: p });
  }

  // ---- One lone question: it waits for others, then goes out on its own (threshold-or-timeout mix).
  await students[0].page.getByRole("textbox").fill("Can you explain the last example again");
  await students[0].page.getByTestId("gate-check-privacy").click();
  await students[0].page.getByTestId("gate-send").click();
  await expect(students[0].page.getByTestId("gate-waiting")).toBeVisible();
  await expect(students[1].page.getByTestId("class-question")).toHaveCount(0);
  for (const s of students) await expect(s.page.getByTestId("class-question")).toHaveCount(1, { timeout: 45_000 });
  await expect(page.getByTestId("gate-status")).toHaveText("The class is voting on questions now.", { timeout: 10_000 });
  await expect(page.getByTestId("gate-board")).not.toContainText("last example");

  // ---- End the session: phones say so, the projector keeps only what was approved (nothing here).
  await page.getByTestId("end-early").click();
  await expect(page.getByTestId("gate-status")).toHaveText("Session ended.");
  await expect(page.getByTestId("end-early")).toHaveCount(0);
  for (const s of students) await expect(s.page.getByTestId("live-finished")).toBeVisible({ timeout: 10_000 });

  // ---- Close & delete.
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("host-close").click();
  await expect(page.getByText("Session closed and deleted")).toBeVisible();
  await expect(students[0].page.getByTestId("session-ended")).toBeVisible({ timeout: 10_000 });
  const gone = await page.request.get(`/api/sessions/${sessionId}/host`, { headers: { authorization: `Bearer ${hostKey}` } });
  expect(gone.status()).toBe(404);

  expect(thirdParty(urls, baseURL!)).toEqual([]);
  for (const s of students) await s.ctx.close();
});
