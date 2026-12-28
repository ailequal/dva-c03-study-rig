import { expect, test } from "@playwright/test";

import { open, selectOptions, startSession } from "./helpers";

test("a practice session shows feedback and ends on the result page", async ({ page }) => {
  await startSession(page, "practice", 3);

  for (let index = 1; index <= 3; index += 1) {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Question ${index} of 3`);
    await expect(page.getByTestId("verdict")).toHaveCount(0);
    await selectOptions(page);
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByTestId("verdict")).toHaveText(/^(Correct|Wrong)$/);
    await expect(page.getByText(/^Task \d\.\d: /)).toBeVisible();
    await page.getByRole("button", { name: index < 3 ? "Next" : "Finish", exact: true }).click();
  }

  await expect(page.getByRole("heading", { level: 1, name: "Practice result" })).toBeVisible();
  await expect(page.getByTestId("score")).toHaveText(/^\d+%$/);
  await expect(page.getByRole("link", { name: /^Q-\d{3}$/ })).toHaveCount(3);
});

test("the keyboard selects, confirms, and moves on", async ({ page }) => {
  await startSession(page, "practice", 2);

  const hint = page.getByText(/^Choose (\d)\.$/);
  // The options may be shuffled: key 1 selects the first option on the screen.
  const firstShown = page.locator("[data-option]").first();
  if ((await hint.count()) === 0) {
    await page.keyboard.press("1");
    await expect(firstShown).toHaveAttribute("aria-pressed", "true");
  } else {
    await page.keyboard.press("a");
    await page.keyboard.press("b");
    await expect(page.getByTestId("option-A")).toHaveAttribute("aria-pressed", "true");
  }
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("verdict")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Question 2 of 2");
});

test("the back button of the browser returns to the session with its saved answers", async ({
  page,
}) => {
  await startSession(page, "practice", 2);
  await selectOptions(page);
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByTestId("verdict")).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stats" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Stats" })).toBeVisible();
  await page.goBack();

  // The first question is answered, so the session goes on with the second one.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Question 2 of 2");
});

test("answers count on the stats page", async ({ page }) => {
  await page.goto("/stats");

  await expect(page.getByRole("heading", { level: 1, name: "Stats" })).toBeVisible();
  await expect(
    page.getByText(/^\d+ answers? so far, to \d+ of the \d+ questions\./),
  ).not.toHaveText(/^0 answers/);
  await expect(page.getByTestId("readiness")).toBeVisible();
  await expect(page.getByTestId("last-answers")).toBeVisible();
  await expect(page.getByTestId("unseen")).toHaveText(
    /^Never answered: \d+ in domain 1, \d+ in domain 2, \d+ in domain 3\./,
  );
  for (const title of ["Readiness", "Coverage", "Accuracy per task", "Activity"]) {
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }
});

test("answer options are shuffled by default and in letter order with the setting off", async ({
  page,
}) => {
  const letters = async () =>
    page
      .locator("[data-option]")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-option") ?? ""),
      );

  await open(page, "/settings");
  const shuffle = page.getByRole("switch", { name: /Shuffle answer options/ });
  await expect(shuffle).toBeChecked();
  await shuffle.click();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await startSession(page, "practice", 1);
  const plain = await letters();
  expect(plain).toEqual(plain.toSorted());

  // A reload keeps the order of the session.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
  expect(await letters()).toEqual(plain);

  await open(page, "/settings");
  await page.getByRole("switch", { name: /Shuffle answer options/ }).click();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
});

test("a multiple response question confirms only with every choice made", async ({ page }) => {
  // Q-006 asks for two options. A bookmark puts it alone in the session.
  await open(page, "/questions/Q-006");
  await page.getByRole("button", { name: "Bookmark", exact: true }).click();
  await expect(page.getByRole("button", { name: "Bookmarked", exact: true })).toBeVisible();

  await open(page, "/quiz?mode=practice");
  await page.getByText("Bookmarked", { exact: true }).click();
  await expect(page.getByTestId("matching")).toHaveText(/^1 matching question/);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText("Choose 2.", { exact: true })).toBeVisible();

  await page.getByTestId("option-A").click();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Choose 2 options, then confirm.")).toBeVisible();
  await expect(page.getByTestId("verdict")).toHaveCount(0);

  await page.getByTestId("option-C").click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Correct");
});
