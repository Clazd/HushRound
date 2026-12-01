/**
 * Real screenshots of one live round, for the slides and the PDF's supporting
 * material. Not part of the test suite. Run:
 *   npm run build && npx playwright test --config scripts/screenshots/playwright.config.ts
 * Images land in docs/screenshots/. To take them from the live site (with
 * its AI rewording) instead of a local build:
 *   npx playwright test --config scripts/screenshots/live.config.ts
 */
import { type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
import { scanQr } from "../../tests/e2e/util";

const OUT = "docs/screenshots";
test.setTimeout(240_000);

test("one live round, captured", async ({ browser, page }) => {
  await page.goto("/new");
  await page.screenshot({ path: `${OUT}/1-setup.png` });
  await page.getByTestId("start").click();
  await expect(page.getByTestId("gate-board")).toBeVisible();

  const phones: { ctx: BrowserContext; page: Page }[] = [];
  for (let i = 0; i < 10; i++) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    const p = await ctx.newPage();
    // Scan again for each phone: the join code changes every 30 s.
    await p.goto(await scanQr(page));
    await expect(p.getByTestId("gate")).toBeVisible();
    phones.push({ ctx, page: p });
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/2-projector-ask.png` });

  // The privacy check on the author's phone: the original, and what the class will see.
  const ali = phones[0].page;
  await ali.getByRole("textbox").fill("i was sick last week so im lost lol can u go over the proof on slide 12 again??");
  await ali.getByTestId("gate-check-privacy").click();
  await expect(ali.getByTestId("gate-check")).toContainText("What the class will see");
  await ali.screenshot({ path: `${OUT}/3-phone-privacy-check.png`, fullPage: true });
  // As in the demo: one tap replaces the part that could point to him.
  // (With an AI provider the wording varies, so match loosely.)
  await ali.getByRole("button", { name: "Use generic version" }).click();
  await expect(ali.getByTestId("gate-check")).toContainText(/replaced with a generic version/i);
  await ali.screenshot({ path: `${OUT}/3b-phone-generic.png`, fullPage: true });
  await ali.getByTestId("gate-send").click();
  await expect(ali.getByTestId("gate-waiting")).toBeVisible();

  const asked = ["What is the difference between k-anonymity and l-diversity?", "Will the exam cover differential privacy?", "Could you give one more example of the Laplace mechanism?"];
  for (let i = 0; i < asked.length; i++) {
    const p = phones[i + 1].page;
    await p.getByRole("textbox").fill(asked[i]);
    await p.getByTestId("gate-check-privacy").click();
    await expect(p.getByTestId("gate-check")).toContainText("What the class will see");
    await p.getByTestId("gate-send").click();
    await expect(p.getByTestId("gate-waiting")).toBeVisible();
  }

  await page.getByTestId("start-vote").click();
  await expect(page.getByTestId("gate-status")).toHaveText("The class is voting");
  await expect(phones[5].page.getByTestId("class-question").first()).toBeVisible({ timeout: 10_000 });
  await page.screenshot({ path: `${OUT}/4-projector-vote.png` });
  await phones[5].page.screenshot({ path: `${OUT}/5-phone-vote.png`, fullPage: true });

  // The whole class agrees with every question in the vote.
  for (const ph of phones) {
    const items = ph.page.getByTestId("class-question");
    for (let i = 0; i < (await items.count()); i++) {
      // Wait for the server to take the vote (the button shows it at once; on the live site the request takes a moment).
      const saved = ph.page.waitForResponse((r) => r.url().endsWith("/gate") && (r.request().postData() ?? "").includes('"vote"'));
      await items.nth(i).getByTestId("vote-a").click();
      expect((await saved).ok()).toBe(true);
    }
  }
  await page.getByTestId("end-vote").click();
  await expect(page.getByTestId("gate-status")).toHaveText("Round 1 results");
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/6-projector-results.png` });

  // The host menu, with the privacy details open.
  const id = new URL(page.url()).pathname.split("/").pop();
  const menu = await page.context().newPage();
  await menu.setViewportSize({ width: 900, height: 1100 });
  await menu.goto(`/host/${id}`);
  await menu.getByTestId("privacy-details").locator("summary").click();
  await menu.screenshot({ path: `${OUT}/7-host-menu.png`, fullPage: true });

  for (const ph of phones) await ph.ctx.close();
});
