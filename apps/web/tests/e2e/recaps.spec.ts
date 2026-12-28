import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { open } from "./helpers";

/** Reads the correct letters of a question from its own page, in a second tab. */
async function correctLetters(page: Page, questionId: string): Promise<ReadonlyArray<string>> {
  const other = await page.context().newPage();
  await other.goto(`/questions/${questionId}`);
  const correct = other.locator('[data-testid^="option-"]').filter({ hasText: ", correct" });
  const ids = await correct.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-testid") ?? ""),
  );
  await other.close();
  return ids.map((id) => id.replace("option-", ""));
}

test("a recap of the next topic on a path makes the topic done", async ({ page }) => {
  await open(page, "/paths/outline");
  await expect(page.getByRole("heading", { level: 1, name: "Outline order" })).toBeVisible();
  await page
    .getByRole("button", { name: "Follow this path on the home page", exact: true })
    .click();
  await expect(page.getByText("Active path")).toBeVisible();
  const first = await page.getByTestId("path-next").textContent();
  expect(first).toBe("Next: The three areas");

  await page.getByRole("button", { name: "Recap the next topic", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The three areas");
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
  const total = Number((await page.getByTestId("recap-position").textContent())?.split(" of ")[1]);

  // Cards: reveal and answer "knew it".
  while ((await page.getByTestId("recap-position").textContent())?.startsWith("Card")) {
    const position = await page.getByTestId("recap-position").textContent();
    await page.getByRole("button", { name: "Show answer", exact: true }).click();
    await page.getByRole("button", { name: "Knew it", exact: true }).click();
    await expect(page.getByTestId("recap-position")).not.toHaveText(position ?? "");
  }

  // Questions: answer each correctly.
  while ((await page.getByTestId("recap-position").textContent())?.startsWith("Question")) {
    const id = (await page.locator("[data-slot=badge]").first().textContent()) ?? "";
    for (const letter of await correctLetters(page, id)) {
      await page.getByTestId(`option-${letter}`).click();
    }
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByTestId("verdict")).toHaveText("Correct");
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(page.getByTestId("recap-position")).toHaveText("All done");
  expect(total).toBeGreaterThan(0);

  await page.getByRole("button", { name: "See the recap result", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recap result: The three areas");
  await expect(page.getByTestId("recap-score")).toHaveText("100%");
  await expect(page.getByTestId("topic-done")).toBeVisible();

  await open(page, "/paths/outline");
  await expect(page.getByTestId("path-progress")).toHaveText(/^1 of \d+ topics done$/);
  await expect(page.getByTestId("path-next")).not.toHaveText(first ?? "");

  await open(page, "/");
  await expect(page.locator('[data-testid^="tile-"]:not([data-testid="tile-level"])')).toHaveCount(
    6,
  );
  await expect(page.getByTestId("home-next-topic")).not.toHaveText(first ?? "");
  await expect(page.getByTestId("daily-goal")).toBeVisible();
});

test("the recap chooser lists topics, tasks, and paths, and a task recap starts", async ({
  page,
}) => {
  await open(page, "/recaps");
  await expect(page.getByRole("heading", { level: 1, name: "Recaps" })).toBeVisible();
  await expect(page.getByTestId("topic-basics/three-areas")).toContainText(/Last recap: (?!never)/);
  await expect(page.getByRole("link", { name: "Outline order" })).toBeVisible();

  await page
    .getByRole("listitem")
    .filter({ hasText: /^2\.2 / })
    .getByRole("button", { name: "Recap", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Task 2\.2: /);

  // Ended at once: nothing reached, so nothing is listed as a mistake.
  await page.getByRole("button", { name: "End the recap now", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Recap result: /);
  await expect(page.getByTestId("not-reached")).toContainText("You ended the session before");
  await expect(page.getByText("To review", { exact: true })).toHaveCount(0);
});

test("a skill row starts a practice quiz on that skill", async ({ page }) => {
  await open(page, "/");
  await page
    .getByTestId("tile-1.2")
    .getByText(/^\d+ skills$/)
    .click();
  await page.getByTestId("tile-1.2").getByRole("link", { name: "Practice" }).first().click();
  await expect(page).toHaveURL(/objective=1\.2\.\d/);
  await expect(page.getByTestId("objective-filter")).toContainText("Only questions of skill 1.2.");
  await expect(page.getByTestId("matching")).toContainText(/^\d+ matching/);
});

test("the stats page shows the streak and the milestones", async ({ page }) => {
  await open(page, "/stats");
  await expect(page.getByTestId("streaks")).toContainText("Current streak:");
  await expect(page.getByTestId("milestones")).toContainText(/First quiz session finished, /);
});
