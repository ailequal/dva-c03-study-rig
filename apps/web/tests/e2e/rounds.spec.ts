import { expect, test } from "@playwright/test";

import { open } from "./helpers";

test("an untimed round is answered with the keyboard and ended early", async ({ page }) => {
  await open(page, "/rounds");
  await expect(page.getByRole("heading", { level: 1, name: "Which command?" })).toBeVisible();
  await expect(page.getByTestId("rounds-counts")).toContainText("never answered");
  await page.getByRole("switch").first().click();
  await expect(page.getByText(/^10 items, about \d+ minutes/)).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Item 1 of 10" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByTestId("round-timer")).toHaveCount(0);
  await expect(page.getByTestId("round-option").first()).toBeVisible();

  await page.keyboard.press("1");
  await expect(page.getByTestId("round-feedback")).toBeVisible();
  await expect(page.getByTestId("round-option").first()).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Item 2 of 10" })).toBeVisible();

  await page.getByTestId("round-option").nth(1).click();
  await expect(page.getByTestId("round-feedback")).toBeVisible();
  await page.getByRole("button", { name: "End the round now" }).click();
  await expect(page.getByTestId("round-score")).toHaveText(/^\d of 2 right$/);

  await open(page, "/rounds");
  await expect(page.getByTestId("rounds-recent")).toContainText("of 2 right");
});

test("in a timed round, an item counts as missed when the time runs out", async ({ page }) => {
  await page.clock.install();
  await open(page, "/rounds");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Item 1 of 10" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByTestId("round-timer")).toHaveText("15 s");

  await page.clock.runFor(16_000);
  await expect(page.getByTestId("round-feedback")).toContainText("Time is up.");
  await expect(page.getByTestId("round-timer")).toHaveCount(0);

  await page.getByRole("button", { name: "Next item" }).click();
  await expect(page.getByTestId("round-timer")).toHaveText("15 s");
});
