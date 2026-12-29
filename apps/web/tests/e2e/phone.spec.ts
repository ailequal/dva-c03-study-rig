import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { open, selectOptions, startSession } from "./helpers";

/**
 * The phone project (playwright.config.ts) runs this file on a phone-sized
 * screen. A page may scroll sideways only inside its own scrolling areas, such
 * as the section row of the header or a code block, never as a whole.
 */

/** Fails when the page is wider than the screen. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const widths = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    screen: window.innerWidth,
  }));
  expect(widths.page, "the page scrolls sideways").toBeLessThanOrEqual(widths.screen);
}

const pages = [
  { url: "/", heading: "Git Essentials (sample exam)" },
  { url: "/quiz", heading: "New quiz" },
  { url: "/cards", heading: "Today's cards" },
  { url: "/cards/browse", heading: "Deck" },
  { url: "/recaps", heading: "Recaps" },
  { url: "/puzzles", heading: "Ordering puzzles" },
  { url: "/exercises", heading: "Exercises" },
  { url: "/bugs", heading: "Find the bug" },
  { url: "/bugs/BUG-003", heading: "BUG-003" },
  { url: "/rounds", heading: "Which command?" },
  { url: "/matching", heading: "Matching pairs" },
  { url: "/guide", heading: "How to study" },
  { url: "/matching/MAT-003", heading: "MAT-003" },
  { url: "/paths/outline", heading: "Outline order" },
  { url: "/stats", heading: "Stats" },
  { url: "/tutor", heading: "Socratic tutor" },
  { url: "/settings", heading: "Settings" },
  { url: "/theory/basics/commits", heading: "Commits and history" },
  { url: "/questions/Q-040", heading: "Q-040" },
];

for (const { url, heading } of pages) {
  test(`${url} fits the screen`, async ({ page }) => {
    await open(page, url);
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(heading);
    await expectNoSidewaysScroll(page);
  });
}

test("every section of the header is in view on a phone", async ({ page }) => {
  await open(page, "/tutor");
  const navigation = page.getByRole("navigation", { name: "Main" });
  for (const name of [
    "Home",
    "Quiz",
    "Cards",
    "Paths & recaps",
    "Exercises",
    "Stats",
    "Tutor",
    "Guide",
  ]) {
    await expect(navigation.getByRole("link", { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByRole("link", { name: "Settings" })).toBeInViewport();
  await navigation.getByRole("link", { name: "Guide", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How to study");
});

test("a practice question is answered by touch", async ({ page }) => {
  await startSession(page, "practice", 2);
  await expectNoSidewaysScroll(page);
  await selectOptions(page);
  const confirm = page.getByRole("button", { name: "Confirm", exact: true });
  await confirm.scrollIntoViewIfNeeded();
  await confirm.tap();
  await expect(page.getByTestId("verdict")).toHaveText(/^(Correct|Wrong)$/);
  await expectNoSidewaysScroll(page);
});

test("a theory page shows its outline in a folded section", async ({ page }) => {
  await open(page, "/theory/basics/commits");
  const outline = page.getByText("On this page", { exact: true }).first();
  await expect(outline).toBeVisible();
  await outline.tap();
  await expect(page.locator("details[open]").getByRole("link").first()).toBeVisible();
  await expectNoSidewaysScroll(page);
});
