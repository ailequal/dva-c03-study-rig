import { expect, test } from "@playwright/test";

import { open } from "./helpers";

test("a bookmark and a note persist on a question", async ({ page }) => {
  await open(page, "/questions/Q-001");

  await expect(page.getByRole("heading", { level: 1, name: "Q-001" })).toBeVisible();
  await expect(page.getByText("Sample bank")).toBeVisible();
  await page.getByRole("button", { name: "Bookmark", exact: true }).click();
  await expect(page.getByRole("button", { name: "Bookmarked", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByLabel("Your note").fill("The index holds the next commit.");
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  await expect(page.getByText("Saved")).toBeVisible();

  await page.reload();

  await expect(page.getByRole("button", { name: "Bookmarked", exact: true })).toBeVisible();
  await expect(page.getByLabel("Your note")).toHaveValue("The index holds the next commit.");
});

test("the theory link opens the rendered theory page", async ({ page }) => {
  await open(page, "/questions/Q-001");
  await page.getByRole("link", { name: "Theory: The three areas" }).click();

  await expect(page).toHaveURL(/\/theory\/basics\/three-areas$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("an unknown question shows the not found page", async ({ page }) => {
  await page.goto("/questions/Q-999");

  await expect(page.getByRole("heading", { level: 1, name: "Not found" })).toBeVisible();
});

test("the theme setting applies and persists", async ({ page }) => {
  await open(page, "/settings");
  await page.getByLabel("Dark").check();
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.getByLabel("Follow the system").check();
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
});
