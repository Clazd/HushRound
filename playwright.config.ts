import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1600, height: 900 },
      },
    },
  ],
  webServer: [
    {
      command: `npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        HUSHROUND_AI_PROVIDER: "local",
        HUSHROUND_SECRET: "e2e-secret-e2e-secret-e2e-secret",
        HUSHROUND_POW_BITS_CREATE: "6",
        HUSHROUND_POW_BITS_JOIN: "6",
        // Shorter windows so the tests do not wait a full minute (server-side only).
        HUSHROUND_GRACE_SEC: "8",
        HUSHROUND_COSIGN_SEC: "10",
        HUSHROUND_LIVE_INTERVAL_SEC: "8",
        HUSHROUND_GATE_VOTE_SEC: "14",
        // The presenter flow uses a handful of phones; real sessions need 10 raters for an average.
        HUSHROUND_MIN_RATERS: "3",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
