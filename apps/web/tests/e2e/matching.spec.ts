import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { open } from "./helpers";

/** A table cell without Markdown marks. */
const plain = (cell: string): string => cell.replace(/[`*_]/g, "").trim();

/** The pairs of a set as plain text, in table order, read from the sample certification. */
const pairsOf = (setId: string): ReadonlyArray<readonly [string, string]> => {
  const text = readFileSync(
    new URL("../../../../examples/sample/content/exercises/matching.md", import.meta.url),
    "utf8",
  );
  const block = text.split(/^## /m).find((part) => part.startsWith(`${setId}\n`)) ?? "";
  return block
    .split("<details>")[0]!
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) => {
      const [left = "", right = ""] = line.slice(1, -1).split("|");
      return [plain(left), plain(right)] as const;
    });
};

/**
 * Picks the left item at a position, counted from 0, then the right item with
 * this text. The left column keeps the order of the table, and its items may
 * start with the same words, so the position names one for sure.
 */
const pair = async (page: Page, left: number, right: string): Promise<void> => {
  await page.getByTestId("matching-left").nth(left).getByRole("button").click();
  await page
    .getByTestId("matching-right")
    .getByRole("button")
    .filter({ hasText: right })
    .first()
    .click();
};

test("a matching set is solved after a wrong check", async ({ page }) => {
  const pairs = pairsOf("MAT-001");
  expect(pairs.length).toBeGreaterThanOrEqual(4);
  await open(page, "/exercises");
  await page.getByRole("link", { name: "Open Matching pairs" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Matching pairs" })).toBeVisible();

  await open(page, "/matching/MAT-001");
  await expect(page.getByTestId("matching-left")).toHaveCount(pairs.length);
  await expect(page.getByRole("button", { name: "Check", exact: true })).toBeDisabled();

  // First swap the right items of the first two pairs.
  const [first, second] = pairs;
  await pair(page, 0, second![1]);
  await pair(page, 1, first![1]);
  for (const [index, [, right]] of pairs.entries()) {
    if (index > 1) {
      await pair(page, index, right);
    }
  }
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByTestId("matching-feedback")).toContainText(
    `${pairs.length - 2} of ${pairs.length} pairs are right`,
  );
  await expect(page.getByLabel("Wrong pair")).toHaveCount(2);

  // Picking a paired left item undoes its pair; then pair it right.
  await pair(page, 0, first![1]);
  await pair(page, 1, second![1]);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByTestId("matching-result")).toHaveText("Solved");
  await expect(page.getByTestId("matching-checks")).toHaveText("2 checks");

  await open(page, "/matching");
  await expect(page.getByTestId("matching-MAT-001")).toContainText("Solved");
});
