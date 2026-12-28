import { expect, test } from "@playwright/test";

test("the home page loads and shows the version", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("study-rig");
  await expect(
    page.getByRole("heading", { level: 1, name: "Git Essentials (sample exam)" }),
  ).toBeVisible();
  await expect(page.getByTestId("app-version")).toHaveText(/^\d+\.\d+\.\d+$/);
});

test("the health endpoint reports ok", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ status: "ok" });
});

test("the main navigation is present", async ({ page }) => {
  await page.goto("/");

  const navigation = page.getByRole("navigation", { name: "Main" });
  await expect(navigation.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Quiz" })).toBeVisible();
  for (const name of ["Cards", "Paths & recaps", "Exercises", "Stats", "Tutor", "Guide"]) {
    await expect(navigation.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
});

test("the tutor page explains how to start the Claude Code skill", async ({ page }) => {
  await page.goto("/tutor");

  await expect(page.getByRole("heading", { level: 1, name: "Socratic tutor" })).toBeVisible();
  // The examples come from the content: its first topic and its first outline item.
  await expect(page.getByText("/tutor Commits and history")).toBeVisible();
  await expect(page.getByText("/tutor 1.1")).toBeVisible();
  await expect(page.getByText("Tutor sessions are not stored.")).toBeVisible();
});

test("a theory page says when it was checked against the primary source", async ({ page }) => {
  await page.goto("/theory/basics/commits");

  await expect(page.getByTestId("theory-checked")).toHaveText(
    // Due for a new check after 90 days: both wordings are fine.
    /^Checked against the Git documentation on \w{3} \d{1,2}, \d{4}(\.$|, and due for a new check since )/,
  );
});
