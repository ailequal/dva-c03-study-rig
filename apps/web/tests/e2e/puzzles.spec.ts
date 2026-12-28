import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { open } from "./helpers";

/** The steps of a puzzle in the correct order, read from the sample certification, as plain text. */
const correctSteps = (puzzleId: string): ReadonlyArray<string> => {
  const text = readFileSync(
    new URL("../../../../examples/sample/content/exercises/ordering.md", import.meta.url),
    "utf8",
  );
  const block = text.split(/^## /m).find((part) => part.startsWith(`${puzzleId}\n`)) ?? "";
  return block
    .split("<details>")[0]!
    .split("\n")
    .filter((line) => /^\d+\. /.test(line))
    .map((line) =>
      line
        .replace(/^\d+\. /, "")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/[`*_]/g, "")
        .trim(),
    );
};

const stepTexts = async (page: Page): Promise<ReadonlyArray<string>> =>
  (await page.getByTestId("step-text").allTextContents()).map((text) => text.trim());

test("a puzzle is solved with the keyboard only", async ({ page }) => {
  const correct = correctSteps("ORD-001");
  expect(correct.length).toBeGreaterThanOrEqual(4);
  await open(page, "/puzzles/ORD-001");
  await expect(page.getByRole("heading", { level: 1, name: "ORD-001" })).toBeVisible();
  expect(await stepTexts(page)).not.toEqual(correct);

  // Selection sort with Alt+ArrowUp on the handle of each step.
  for (let target = 0; target < correct.length; target += 1) {
    const current = await stepTexts(page);
    const from = current.findIndex((text) => text === correct[target]);
    expect(from).toBeGreaterThanOrEqual(target);
    if (from > target) {
      await page
        .getByTestId("puzzle-step")
        .nth(from)
        .getByRole("button", { name: /^Step at position/ })
        .focus();
      for (let move = from; move > target; move -= 1) {
        await page.keyboard.press("Alt+ArrowUp");
      }
      await expect(page.getByTestId("step-text").nth(target)).toHaveText(correct[target] ?? "");
    }
  }
  expect(await stepTexts(page)).toEqual(correct);
  await page.getByRole("button", { name: "Check", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("puzzle-result")).toHaveText("Solved");
  await expect(page.getByTestId("puzzle-checks")).toHaveText("1 check");

  await open(page, "/puzzles");
  await expect(page.getByTestId("puzzle-ORD-001")).toContainText("Solved");
});

test("a wrong check marks the misplaced steps, and the solution appears after three checks", async ({
  page,
}) => {
  await open(page, "/puzzles/ORD-002");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByTestId("puzzle-feedback")).toContainText(
    /^\d+ of \d+ steps are in place\./,
  );
  await expect(page.locator('[data-state="misplaced"]').first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Show solution", exact: true })).toHaveCount(0);

  // Moving a step clears the marks until the next check.
  await page.getByRole("button", { name: "Move position 1 down", exact: true }).click();
  await expect(page.locator('[data-state="misplaced"]')).toHaveCount(0);

  for (let check = 2; check <= 3; check += 1) {
    const order = await stepTexts(page);
    if (order.join() === correctSteps("ORD-002").join()) {
      await page.getByRole("button", { name: "Move position 1 down", exact: true }).click();
    }
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("puzzle-checks")).toHaveText(`${check} checks`);
  }
  await page.getByRole("button", { name: "Show solution", exact: true }).click();
  await expect(page.getByTestId("puzzle-result")).toHaveText("Solution");
  expect(await stepTexts(page)).toEqual(correctSteps("ORD-002"));
});

test("a step can be moved with the mouse by drag and drop", async ({ page }) => {
  await open(page, "/puzzles/ORD-003");
  const before = await stepTexts(page);
  await page.getByTestId("puzzle-step").nth(0).dragTo(page.getByTestId("puzzle-step").nth(2));
  const after = await stepTexts(page);
  expect(after).not.toEqual(before);
  expect([...after].toSorted()).toEqual([...before].toSorted());
  expect(after[2]).toBe(before[0]);
});
