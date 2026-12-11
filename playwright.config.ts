import { defineConfig, devices } from "@playwright/test";

import { assertLocalTargets, WEB_URL } from "./e2e/support/env";

// Full-stack browser e2e against a LOCAL stack only (local Postgres, local API,
// `pnpm build && pnpm start -p 3101`). It never starts servers itself and
// refuses to run unless every target is localhost. See e2e/README.md.
assertLocalTargets();

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  outputDir: "./e2e/artifacts/test-results",
  // Specs share one local database and the seeded owner/manager accounts.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { outputFolder: "./e2e/artifacts/report", open: "never" }]],
  use: {
    baseURL: WEB_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
