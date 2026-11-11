import { expect, test } from "@playwright/test";
import { recordRequests, thirdParty } from "./util";

test("styleguide renders every component in Night and Day", async ({ page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  await page.goto("/styleguide");
  const night = page.getByTestId("panel-night");
  const day = page.getByTestId("panel-day");
  await expect(night).toBeVisible();
  await expect(day).toBeVisible();
  expect(await night.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(11, 20, 48)");
  expect(await day.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(247, 248, 252)");
  for (const panel of [night, day]) {
    await expect(panel.getByTestId("im-done")).toBeVisible();
    await expect(panel.getByTestId("qr").locator("svg")).toBeVisible();
    await expect(panel.getByTestId("weather-hero")).toHaveCount(3);
    await expect(panel.getByTestId("below-k")).toBeVisible();
    await expect(panel.getByTestId("flag")).toHaveCount(2);
    for (const t of ["question", "confusion", "suggestion", "praise", "concern", "mixed"]) {
      await expect(panel.getByTestId(`tag-${t}`).first()).toBeVisible();
    }
  }
  // Self-hosted fonts actually load.
  await page.evaluate(() => Promise.all(["800 20px 'Atkinson Hyperlegible Next'", "400 16px 'Atkinson Hyperlegible Next'"].map((f) => document.fonts.load(f))));
  expect(await page.evaluate(() => document.fonts.check("800 20px 'Atkinson Hyperlegible Next'"))).toBe(true);
  expect(await page.evaluate(() => document.fonts.check("400 16px 'Atkinson Hyperlegible Next'"))).toBe(true);
  expect(thirdParty(urls, baseURL!)).toEqual([]);
});

test("no third-party requests on any static page", async ({ page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  for (const path of ["/", "/new", "/join", "/j/ZZZZZZ", "/styleguide", "/p/doesnotexist1", "/r/doesnotexist1", "/host/doesnotexist1", "/new?mode=sealed", "/sealed/doesnotexist1", "/rep/doesnotexist1", "/new?mode=gate"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(urls.length).toBeGreaterThan(10);
  expect(thirdParty(urls, baseURL!)).toEqual([]);
});

test("an expired or wrong code says so", async ({ page }) => {
  await page.goto("/j/ZZZZZZ");
  await expect(page.getByTestId("expired")).toBeVisible();
});
