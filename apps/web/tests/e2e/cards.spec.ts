import { expect, test } from "@playwright/test";

import { open } from "./helpers";

test("a day of card reviews: reveal, answer, repeat, and keep the schedule", async ({ page }) => {
  await open(page, "/cards");

  await expect(page.getByRole("heading", { level: 1, name: "Today's cards" })).toBeVisible();
  await expect(page.getByText(/^0 due cards and 15 new cards today\./)).toBeVisible();
  await expect(page.getByTestId("card-position")).toHaveText("Card 1 of 15");
  await expect(page.getByTestId("card-back")).toHaveCount(0);

  // Not known: the card comes back once more at the end of the session.
  await page.keyboard.press("Space");
  await expect(page.getByTestId("card-back")).toBeVisible();
  await page.keyboard.press("1");
  await expect(page.getByTestId("card-position")).toHaveText("Card 2 of 16");

  // Known, with the buttons.
  await page.getByRole("button", { name: "Show answer", exact: true }).click();
  await page.getByRole("button", { name: "Knew it", exact: true }).click();
  await expect(page.getByTestId("card-position")).toHaveText("Card 3 of 16");

  for (let card = 3; card <= 15; card += 1) {
    // Wait for the next card before the next key, as a learner would.
    await expect(page.getByTestId("card-position")).toHaveText(`Card ${card} of 16`);
    await page.keyboard.press("Space");
    await expect(page.getByTestId("card-back")).toBeVisible();
    await page.keyboard.press("2");
  }

  // The card that was not known comes back once, as practice.
  await expect(page.getByTestId("card-position")).toHaveText("Card 16 of 16");
  await expect(page.getByText("Once more")).toBeVisible();
  await page.keyboard.press("Space");
  await page.keyboard.press("2");
  await expect(page.getByTestId("cards-done")).toContainText("Done for today.");
  await expect(page.getByTestId("cards-done")).toContainText("You reviewed 15 cards today.");

  // The reviews are stored: the queue stays empty after a reload.
  await open(page, "/cards");
  await expect(page.getByText(/^0 due cards and 0 new cards today\./)).toBeVisible();
  await expect(page.getByTestId("cards-done")).toContainText("You reviewed 15 cards today.");
});

test("the daily goal in the header follows the reviews without a reload", async ({ page }) => {
  await open(page, "/settings");
  await page.getByLabel("New cards per day").fill("20");
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await open(page, "/cards");
  const before = await page.getByTestId("daily-goal").getAttribute("title");
  await page.keyboard.press("Space");
  await expect(page.getByTestId("card-back")).toBeVisible();
  await page.keyboard.press("2");
  await expect(page.getByTestId("card-position")).toHaveText(/^Card 2 of /);
  // On the same page, without a navigation.
  await expect(page.getByTestId("daily-goal")).toHaveAttribute("title", /16 of \d+ cards/);
  await expect(page.getByTestId("card-position")).toHaveText(/^Card 2 of /);

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stats" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Stats" })).toBeVisible();
  await expect(page.getByTestId("daily-goal")).not.toHaveAttribute("title", before ?? "");
  await expect(page.getByTestId("daily-goal")).toHaveAttribute("title", /16 of \d+ cards/);
});

test("the deck browser filters by state, topic, and type", async ({ page }) => {
  await open(page, "/cards/browse?state=learning");

  await expect(page.getByRole("heading", { level: 1, name: "Deck" })).toBeVisible();
  await expect(page.getByTestId("browse-total")).toHaveText("16 cards");
  await expect(page.getByRole("button", { name: "Learning (16)", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("button", { name: /^All \(\d+\)$/ }).click();
  await page.getByLabel("Topic").selectOption({ label: "Commits and history" });
  await page.getByLabel("Card type").selectOption({ label: "Fact or number" });
  await expect(page).toHaveURL(/topic=basics%2Fcommits/);
  const fronts = page.locator("summary span.text-lg");
  await expect(fronts.first()).toHaveText(/^Commits and history: /);
  for (const text of await fronts.allTextContents()) {
    expect(text.startsWith("Commits and history: ")).toBe(true);
  }

  await page.locator("summary").first().click();
  await expect(page.getByTestId("card-back").first()).toBeVisible();
});
