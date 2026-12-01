import { defineConfig, devices } from "@playwright/test";

/** The same screenshots (shots.spec.ts), taken from the live site with its real AI rewording. */
export default defineConfig({
  testDir: ".",
  timeout: 300_000,
  workers: 1,
  reporter: [["list"]],
  // The live bot check is harder (18/16 bits), so creating and joining take longer.
  expect: { timeout: 60_000 },
  use: {
    baseURL: process.env.LIVE_URL ?? "https://hamsround.vercel.app",
    ...devices["Desktop Chrome"],
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
  },
});
