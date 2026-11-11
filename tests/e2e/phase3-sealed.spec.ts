import { type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
import { recordRequests, scanQr, thirdParty } from "./util";

test.setTimeout(240_000);

const isoDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

test("SP9 + SP10: sealed course feedback, opened early by professor + class rep", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);

  // H2: sealed setup, grades published in 20 days.
  await page.goto("/");
  await page.getByTestId("mode-sealed").click();
  await expect(page.getByTestId("mode-name")).toHaveText("End of term");
  await page.getByTestId("unseal-date").fill(isoDay(Date.now() + 20 * 86400_000));
  await page.getByText("More options").click();
  await page.getByRole("spinbutton").first().fill("3");
  await page.getByTestId("start").click();
  await expect(page.getByTestId("sealed-rule")).toContainText("Can't be opened early without your class rep", { timeout: 30_000 });
  const projectorHtml = await page.content();
  const id = new URL(page.url()).pathname.split("/").pop()!;

  // H7 host menu on the host's own device: the class rep scans their one-time QR.
  const menu = await context.newPage();
  await menu.goto(`/host/${id}`);
  await menu.getByTestId("show-rep-qr").click();
  const repUrl = await menu.getByTestId("rep-qr").getAttribute("data-url");
  expect(repUrl).toContain("#s=hr1-");
  const repShare = new URLSearchParams(repUrl!.split("#")[1]).get("s")!;
  // The projector never shows a share.
  expect(projectorHtml).not.toContain(repShare);

  const repCtx = await browser.newContext({ ...devices["Pixel 7"] });
  const repUrls: string[] = [];
  recordRequests(repCtx, repUrls);
  const rep = await repCtx.newPage();
  await rep.goto(repUrl!);
  await expect(rep.getByTestId("rep-saved")).toBeVisible();
  await expect(rep.getByTestId("rep-share-code")).toContainText(repShare.slice(0, 5));
  // The share stays on the rep's phone: the page never sends it anywhere.
  expect(repUrls.filter((u) => u.includes(repShare))).toEqual([]);
  expect(rep.url()).not.toContain("#s=");
  await menu.getByTestId("rep-handed-over").click();
  await expect(menu.getByTestId("rep-share-gone")).toBeVisible();

  // Students: three write and rate, one only taps "I'm done".
  const joinUrl = await scanQr(page);
  const students: { ctx: BrowserContext; page: Page }[] = [];
  const bodies: number[] = [];
  const comments = ["Please post the lab solutions earlier", "The weekly quizzes really helped me", "Week 9 felt rushed", null];
  for (let i = 0; i < comments.length; i++) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    recordRequests(ctx, urls);
    ctx.on("request", (r) => {
      if (r.url().endsWith("/sealed") && r.method() === "POST") bodies.push((r.postData() ?? "").length);
    });
    const p = await ctx.newPage();
    await p.goto(joinUrl);
    await expect(p.getByTestId("sealed-rule")).toBeVisible();
    if (comments[i]) {
      for (const name of ["teaching", "materials", "pace", "overall"]) await p.getByTestId(`rate-${name}-${4 - (i % 2)}`).click();
      await p.getByRole("textbox").fill(comments[i]!);
      await p.getByTestId("check-privacy").click();
      await p.getByTestId("approve").click();
      await expect(p.getByTestId("s4")).toBeVisible();
    }
    await p.getByTestId("im-done").click();
    await expect(p.getByTestId("sealed-sent")).toBeVisible({ timeout: 30_000 });
    students.push({ ctx, page: p });
  }
  // Writers, raters and the silent student sent the same-size request.
  expect(new Set(bodies).size).toBe(1);

  // Stop collecting from the projector's corner menu.
  await page.getByTestId("host-controls").click();
  await page.getByTestId("end-early").click();
  await expect(page.getByTestId("sealed-closed")).toBeVisible();
  await page.getByTestId("open-results-link").click();

  // Before the date: the server's share is not released; one share can't open it.
  await expect(page.getByTestId("unseal")).toBeVisible();
  await expect(page.getByTestId("share-status")).toContainText("HushRound's key is ready on");
  await expect(page.getByTestId("unseal-button")).toBeDisabled();
  // Early path: professor + class rep.
  await page.getByTestId("paste-share").fill(repShare);
  await page.getByTestId("unseal-button").click();
  await expect(page.getByTestId("sealed-results")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("sealed-comment")).toHaveCount(3);
  await expect(page.getByTestId("sealed-results")).toContainText("lab solutions");
  // Three raters and a noisy count: averages, or (when the noisy count falls below k) the below-k note.
  await expect(page.getByTestId("avg-teaching").or(page.getByTestId("ratings-status"))).toBeVisible();
  if (await page.getByTestId("avg-teaching").isVisible()) {
    for (const name of ["teaching", "materials", "pace", "overall"]) await expect(page.getByTestId(`avg-${name}`)).toContainText(/~\d\.\d/);
  } else {
    await expect(page.getByTestId("ratings-status")).toContainText("Fewer than 3 ratings");
  }

  // No third-party request from any device.
  expect(thirdParty([...urls, ...repUrls], baseURL!)).toEqual([]);
  for (const s of students) await s.ctx.close();
  await repCtx.close();
});
