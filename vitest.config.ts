import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    env: {
      HUSHROUND_AI_PROVIDER: "local",
      HUSHROUND_SECRET: "test-secret-test-secret-test-secret",
      HUSHROUND_POW_BITS_CREATE: "4",
      HUSHROUND_POW_BITS_JOIN: "4",
    },
  },
});
