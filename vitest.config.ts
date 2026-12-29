import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Unit tests only. End-to-end tests run with Playwright from apps/web/tests/e2e.
    include: [
      "packages/*/tests/**/*.test.ts",
      "apps/*/src/**/*.test.{ts,tsx}",
      "scripts/**/*.test.ts",
    ],
    environment: "node",
    passWithNoTests: false,
  },
});
