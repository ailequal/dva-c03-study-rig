import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { open, selectOptions, startSession } from "./helpers";

test("a URL that cannot name a page answers not found, not a server error", async ({ request }) => {
  for (const path of [
    "/questions/xyz",
    "/questions/q-001",
    "/puzzles/ord-001",
    "/theory/Basics/commits",
    "/paths/NOPE",
    `/quiz/${"a".repeat(70)}`,
    `/recaps/${"a".repeat(70)}/result`,
  ]) {
    const response = await request.get(path);
    expect({ path, status: response.status() }).toEqual({ path, status: 404 });
  }
});

test("invalid query parameters fall back to the defaults", async ({ page }) => {
  await open(page, "/cards/browse?state=bogus&page=abc&type=bogus");
  await expect(page.getByRole("heading", { level: 1, name: "Deck" })).toBeVisible();
  await expect(page.getByText(/^\d+ cards/)).toBeVisible();

  await open(page, "/quiz?mode=bogus&group=9.9");
  await expect(page.getByRole("heading", { level: 1, name: "New quiz" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Practice" })).toBeChecked();
  await expect(page.getByTestId("matching")).toHaveText(/\d+ matching questions/);
  await expect(page.getByText(/Expected/)).toHaveCount(0);
});

test("Enter on a clicked option confirms the answer instead of clearing it", async ({ page }) => {
  await startSession(page, "practice", 1);
  await selectOptions(page);
  await expect(page.locator(":focus")).toHaveAttribute("data-option", /^[A-F]$/);

  await page.keyboard.press("Enter");

  await expect(page.getByTestId("verdict")).toBeVisible();
  await expect(page.getByTestId("option-A")).toHaveAttribute("aria-pressed", "true");
});

test("settings out of range name the field and its range", async ({ page }) => {
  await open(page, "/settings");
  await page.getByLabel("Daily question goal").fill("0");
  await page.getByRole("button", { name: "Save settings" }).click();

  await expect(
    page.getByText("Daily question goal: enter a whole number from 1 to 100."),
  ).toBeVisible();
});

/** Errors thrown or logged in the page. React reports a hydration mismatch as one of them. */
const collectErrors = (page: Page): Array<string> => {
  const errors: Array<string> = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  return errors;
};

/** Opens the settings until they show the time zone that the browser sent. */
const waitForTimeZone = async (page: Page, timeZone: string): Promise<void> => {
  await open(page, "/settings");
  await expect(async () => {
    await open(page, "/settings");
    await expect(page.getByText(`Time zone: ${timeZone}.`)).toBeVisible({ timeout: 1000 });
  }).toPass();
};

test.describe("in a time zone other than the server's", () => {
  test.use({ timezoneId: "America/Sao_Paulo" });

  test("pages with dates hydrate without errors", async ({ page, browser }) => {
    const errors = collectErrors(page);
    // The first page stores the time zone of the browser in the settings.
    await waitForTimeZone(page, "America/Sao_Paulo");

    await startSession(page, "practice", 1);
    await selectOptions(page);
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Practice result" })).toBeVisible();
    const questionUrl = await page.getByRole("link", { name: /^Q-\d{3}$/ }).getAttribute("href");

    for (const url of [page.url(), questionUrl ?? "/", "/stats"]) {
      await open(page, url);
    }
    expect(errors).toEqual([]);

    // Back to the time zone of the other tests.
    const reset = await browser.newContext({ timezoneId: "UTC" });
    await waitForTimeZone(await reset.newPage(), "UTC");
    await reset.close();
  });
});
