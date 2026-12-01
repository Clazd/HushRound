import { type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
import { recordRequests, scanQr, thirdParty } from "./util";

test.setTimeout(180_000);

test("SP15 Class Gate: ask, insult rejected, Start vote, vote, End vote, only approved items on the projector", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  await page.goto("/new");
  await page.getByTestId("start").click();
  await expect(page.getByTestId("gate-board")).toBeVisible();
  await expect(page.getByTestId("stage-panel")).toHaveAttribute("data-stage", "ask");
  await expect(page.getByTestId("approved-item")).toHaveCount(0);

  const joinUrl = await scanQr(page);
  const phones: { ctx: BrowserContext; page: Page }[] = [];
  const voteBodies: number[] = [];
  for (let i = 0; i < 5; i++) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    recordRequests(ctx, urls);
    ctx.on("request", (r) => {
      const b = r.postData() ?? "";
      if (r.url().endsWith("/gate") && b.includes('"vote"')) voteBodies.push(b.length);
    });
    const p = await ctx.newPage();
    await p.goto(joinUrl);
    await expect(p.getByTestId("gate")).toBeVisible();
    phones.push({ ctx, page: p });
  }

  // An insult is rejected at the privacy check, on the author's phone only.
  await phones[4].page.getByRole("textbox").fill("the professor is a total idiot");
  await phones[4].page.getByTestId("gate-check-privacy").click();
  await expect(phones[4].page.getByTestId("gate-error")).toContainText("can't be posted");

  const asked = ["Can you go over the proof on slide twelve again", "What is the difference between k-anonymity and l-diversity", "Will the exam cover differential privacy"];
  for (let i = 0; i < 3; i++) {
    const p = phones[i].page;
    await p.getByRole("textbox").fill(asked[i]);
    await p.getByTestId("gate-check-privacy").click();
    await expect(p.getByTestId("gate-check")).toContainText("What the class will see");
    await p.getByTestId("gate-send").click();
    await expect(p.getByTestId("gate-waiting")).toBeVisible();
  }
  // Not on the projector, and not shown one by one: nothing goes out until the professor starts the vote.
  await page.waitForTimeout(3000);
  await expect(page.getByTestId("gate-board")).not.toContainText("slide twelve");
  for (const ph of phones) await expect(ph.page.getByTestId("class-question")).toHaveCount(0);
  await page.getByTestId("start-vote").click();
  await expect(page.getByTestId("gate-status")).toHaveText("The class is voting");
  await expect(page.getByTestId("step-vote")).toHaveAttribute("aria-current", "step");
  await expect(page.getByTestId("vote-ring")).toBeVisible();
  for (const ph of phones) await expect(ph.page.getByTestId("class-question")).toHaveCount(3, { timeout: 10_000 });
  await expect(phones[0].page.getByTestId("vote-clock")).toContainText("left");

  // What the class sees (the rewritten questions), the same on every phone.
  const shown = (await phones[0].page.getByTestId("class-question").allTextContents()).map((t) => t.split("Agree")[0].trim());
  for (const ph of phones.slice(1)) expect((await ph.page.getByTestId("class-question").allTextContents()).map((t) => t.split("Agree")[0].trim())).toEqual(shown);

  // Everyone (authors included) votes with the same buttons.
  for (const ph of phones) {
    await ph.page.getByTestId("class-question").first().getByTestId("vote-a").click();
    await ph.page.getByTestId("class-question").nth(1).getByTestId("vote-d").click();
  }
  expect(new Set(voteBodies).size).toBe(1); // every vote request has the same size

  // Before the decision the projector still shows nothing; after it, only approved items (if the noisy test passed).
  await expect(page.getByTestId("gate-board")).not.toContainText("k-anonymity");
  // Stop questions: phones lose the ask box, the projector says so.
  await page.getByTestId("toggle-ask").click();
  await expect(page.getByTestId("toggle-ask")).toHaveAttribute("aria-checked", "false");
  await expect(phones[3].page.getByTestId("gate-ask-closed")).toBeVisible({ timeout: 10_000 });
  await expect(phones[3].page.getByTestId("gate-check-privacy")).toHaveCount(0);
  await page.getByTestId("end-vote").click();
  // Step 3: the round's results, until the professor moves on.
  await expect(page.getByTestId("gate-status")).toHaveText("Round 1 results");
  await expect(page.getByTestId("step-results")).toHaveAttribute("aria-current", "step");
  if (await page.getByTestId("next-round").count()) {
    await page.getByTestId("next-round").click();
    await expect(page.getByTestId("gate-status")).toHaveText("New questions stopped");
    await expect(page.getByTestId("round")).toHaveText("Round 2");
  }
  await expect(phones[0].page.getByTestId("class-question")).toHaveCount(0, { timeout: 10_000 });
  const board = await page.getByTestId("gate-board").textContent();
  for (const item of await page.getByTestId("approved-item").allTextContents()) {
    expect(shown.some((q) => item.includes(q))).toBe(true);
    // Text only: no approval time (one less piece of timing metadata).
    expect(item).not.toMatch(/\b\d{1,2}:\d{2}\b/);
  }
  expect(board).not.toContain("idiot");
  expect(thirdParty(urls, baseURL!)).toEqual([]);
  for (const ph of phones) await ph.ctx.close();
});
