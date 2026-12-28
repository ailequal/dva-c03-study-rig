import { expect, test } from "@playwright/test";

import { open, selectOptions } from "./helpers";

test("Study now runs today's plan of cards and questions and ends on a result", async ({
  page,
}) => {
  await open(page, "/");
  const plan = page.getByTestId("study-plan");
  await expect(plan).toHaveText(/^About \d+ minutes?: \d+ cards? and \d+ questions?\.$/);
  const [, cards, questions] = (await plan.textContent())?.match(
    /: (\d+) cards? and (\d+) questions?/,
  ) ?? ["", "0", "0"];
  const total = Number(cards) + Number(questions);

  await page.getByTestId("study-now").click();
  await expect(page.getByText("Study now", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Today's study");
  await expect(page).toHaveTitle("Study now - study-rig");
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByTestId("recap-position")).toHaveText(
    new RegExp(`^(Card|Question) 1 of ${total}$`),
  );

  // Cards first: reveal and answer "knew it".
  while ((await page.getByTestId("recap-position").textContent())?.startsWith("Card")) {
    const position = await page.getByTestId("recap-position").textContent();
    await page.getByRole("button", { name: "Show answer", exact: true }).click();
    await page.getByRole("button", { name: "Knew it", exact: true }).click();
    await expect(page.getByTestId("recap-position")).not.toHaveText(position ?? "");
  }
  // Then the questions.
  while ((await page.getByTestId("recap-position").textContent())?.startsWith("Question")) {
    await selectOptions(page);
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByTestId("verdict")).toBeVisible();
    const position = await page.getByTestId("recap-position").textContent();
    await page.getByRole("button", { name: /^(Next|Finish)$/ }).click();
    await expect(page.getByTestId("recap-position")).not.toHaveText(position ?? "");
  }
  await expect(page.getByTestId("recap-position")).toHaveText("All done");

  await page.getByRole("button", { name: "See the result", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Study result");
  await expect(page.getByRole("button", { name: "Study more" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home", exact: true }).last()).toBeVisible();
});
