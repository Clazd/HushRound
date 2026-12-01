import { expect, test } from "@playwright/test";
import { recordRequests, thirdParty } from "./util";

test("How-it-works demo: chapters jump and light up, course labels only on ?course=1, nothing leaves our origin", async ({ page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  await page.goto("/how?course=1");
  await expect(page.getByTestId("demo")).toBeVisible();
  await expect(page.getByTestId("chapter-join")).toHaveAttribute("aria-current", "step");

  await page.getByTestId("chapter-decide").click();
  await expect(page.getByTestId("chapter-decide")).toHaveAttribute("aria-current", "step");
  await expect(page.getByTestId("course-tag")).toContainText("Sparse Vector");

  await page.goto("/how");
  await page.getByTestId("chapter-mix").click();
  await expect(page.getByTestId("chapter-mix")).toHaveAttribute("aria-current", "step");
  await expect(page.getByTestId("headline")).toContainText("Mixed with the others");
  await expect(page.getByTestId("course-tag")).toHaveCount(0);

  // The home page: the step cards drive the same demo.
  await page.goto("/");
  await expect(page.getByTestId("demo")).toBeVisible(); // loaded after the page, like a visitor scrolling down
  const steps = page.getByTestId("step");
  await expect(steps).toHaveCount(4);
  await steps.nth(2).click();
  await expect(steps.nth(2)).toHaveAttribute("aria-current", "step");

  expect(thirdParty(urls, baseURL!)).toEqual([]);
  // A CSP violation (for example Remotion's silent warm-up audio) shows up as a console error.
  expect(errors).toEqual([]);
});
