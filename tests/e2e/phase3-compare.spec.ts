import { expect, test } from "@playwright/test";
import { recordRequests, thirdParty } from "./util";

test("SP13: two professors learn only the topics both sections struggled with", async ({ browser, page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  const bodies: string[] = [];
  const watch = (ctx: typeof context) =>
    ctx.on("request", (r) => {
      if (r.url().includes("/api/compare") && r.method() === "POST") bodies.push(r.postData() ?? "");
    });
  watch(context);

  // Professor 1 creates the comparison.
  // Not linked from the home page (a demo for the report), but still there.
  await page.goto("/compare");
  await page.getByRole("button", { name: "Use Slide 1 – Slide 30" }).click();
  for (const t of ["Slide 3", "Slide 14", "Slide 22"]) await page.getByTestId("topic-picker").getByRole("button", { name: t, exact: true }).click();
  await page.getByTestId("create-compare").click();
  const link = await page.getByTestId("compare-link").textContent();
  expect(link).toContain("#j=");

  // Professor 2 opens the link in their own browser.
  const other = await browser.newContext();
  recordRequests(other, urls);
  watch(other);
  const p2 = await other.newPage();
  await p2.goto(link!);
  await expect(p2.getByTestId("compare-invite")).toContainText("picked 3 topics");
  for (const t of ["Slide 9", "Slide 14", "Slide 22", "Slide 30", "Slide 1"]) await p2.getByTestId("topic-picker").getByRole("button", { name: t, exact: true }).click();
  // The cap (§8.10): a sixth topic can't be picked.
  await expect(p2.getByTestId("topic-picker").getByRole("button", { name: "Slide 2", exact: true })).toBeDisabled();
  await p2.getByTestId("join-compare").click();

  await expect(page.getByTestId("compare-items")).toHaveText(/Slide 14\s*Slide 22/, { timeout: 20_000 });
  await expect(p2.getByTestId("compare-items")).toContainText("Slide 14", { timeout: 20_000 });
  await expect(p2.getByTestId("compare-items")).toContainText("Slide 22");
  await expect(p2.getByTestId("compare-items")).not.toContainText("Slide 9");

  // Nothing readable about the chosen topics was ever sent (only the shared list, at creation).
  for (const b of bodies.slice(1)) expect(b).not.toMatch(/Slide/);
  expect(thirdParty(urls, baseURL!)).toEqual([]);

  // Either professor can delete it at once.
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("compare-delete").click();
  await expect(page.getByTestId("compare-deleted")).toBeVisible();
  await other.close();
});

test("SP14: the Privacy Lab benchmark runs in the browser and sends nothing", async ({ page, context, baseURL }) => {
  test.setTimeout(120_000);
  const urls: string[] = [];
  recordRequests(context, urls);
  // Not linked from the home page any more (a tool for the report), but still there.
  await page.goto("/lab");
  const before = urls.length;
  await page.getByTestId("run-bench").click();
  await expect(page.getByTestId("bench-table")).toContainText("Section compare", { timeout: 90_000 });
  await expect(page.getByTestId("bench-table")).not.toContainText(/\bno\b/);
  expect(urls.slice(before).filter((u) => u.includes("/api/"))).toEqual([]);
  expect(thirdParty(urls, baseURL!)).toEqual([]);
});
