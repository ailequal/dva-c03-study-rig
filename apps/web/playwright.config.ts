import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against an application that is already started.
 * `just test-e2e` starts the production image with empty progress and points this at it.
 */
const baseURL = process.env["E2E_BASE_URL"] ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results",
  // The tests share one progress store, so they run one after the other.
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: "phone.spec.ts",
    },
    {
      // A phone-sized screen with touch, in Chromium. It runs after the desktop
      // tests, because all tests share one progress store.
      name: "phone",
      use: { ...devices["Pixel 7"] },
      testMatch: "phone.spec.ts",
      dependencies: ["chromium"],
    },
  ],
});
