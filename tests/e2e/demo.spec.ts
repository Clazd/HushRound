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

test("Team walkthrough: chapters jump, the voice-over loads from our origin, subtitles follow it", async ({ page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  await page.goto("/how/team");
  await expect(page.getByTestId("team-demo")).toBeVisible();
  await expect(page.getByTestId("team-chapter-intro")).toHaveAttribute("aria-current", "step");

  await page.getByTestId("team-chapter-merge").click();
  await expect(page.getByTestId("team-chapter-merge")).toHaveAttribute("aria-current", "step");
  await expect(page.getByTestId("team-subtitle")).toBeVisible();
  await expect.poll(() => urls.some((u) => u.endsWith("/audio/team/merge.mp3"))).toBe(true);

  await page.getByTestId("team-chapter-decide").click();
  await expect(page.getByTestId("course-tag")).toContainText("Sparse Vector");

  expect(thirdParty(urls, baseURL!)).toEqual([]);
  expect(errors).toEqual([]);
});

test("Home demo voice: muted by default, the speaker button turns it on", async ({ page, context, baseURL }) => {
  const urls: string[] = [];
  recordRequests(context, urls);
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  // Every voice tag that is actually playing one of our mp3 files.
  const voices = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("audio")]
        .filter((a) => a.currentSrc.includes("/audio/home/") && !a.paused)
        .map((a) => ({ src: a.currentSrc.split("/").pop(), muted: a.muted || a.volume === 0, t: a.currentTime })),
    );

  await page.goto("/how");
  await expect(page.getByTestId("demo")).toContainText("sound off");
  await page.getByTestId("chapter-mix").click();
  await expect(page.getByRole("button", { name: "Unmute sound" })).toBeAttached();
  await page.waitForTimeout(1500);
  for (const v of await voices()) expect(v.muted).toBe(true); // playing, but silent

  await page.getByRole("button", { name: "Unmute sound" }).click({ force: true });
  await expect(page.getByRole("button", { name: "Mute sound" })).toBeAttached();
  await expect.poll(() => urls.some((u) => u.includes("/audio/home/"))).toBe(true);
  await expect.poll(async () => (await voices()).some((v) => !v.muted), { timeout: 15_000 }).toBe(true);
  // One track for the whole demo, in step with the picture: "Mixed" runs from 23 s to 38 s.
  const [voice] = (await voices()).filter((v) => !v.muted);
  expect(voice.src).toBe("demo.mp3");
  expect(voice.t).toBeGreaterThan(23);
  expect(voice.t).toBeLessThan(38);

  expect(thirdParty(urls, baseURL!)).toEqual([]);
  expect(errors).toEqual([]);
});
