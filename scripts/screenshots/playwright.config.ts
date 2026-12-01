import { defineConfig, devices } from "@playwright/test";

const PORT = 3101;

/** Screenshots for the slides (see shots.spec.ts). Needs `npm run build` first. */
export default defineConfig({
  testDir: ".",
  timeout: 240_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, ...devices["Desktop Chrome"], viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/`,
    cwd: "../..",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      HUSHROUND_AI_PROVIDER: "local",
      HUSHROUND_SECRET: "screenshots-secret-screenshots-secret",
      HUSHROUND_POW_BITS_CREATE: "6",
      HUSHROUND_POW_BITS_JOIN: "6",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
