import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { open } from "./helpers";

/** The defective line of a snippet and its code lines, read from the sample certification. */
const answerOf = (bugId: string): { defect: number; code: ReadonlyArray<string> } => {
  const text = readFileSync(
    new URL("../../../../examples/sample/content/exercises/find-the-bug.md", import.meta.url),
    "utf8",
  );
  const block = text.split(/^## /m).find((part) => part.startsWith(`${bugId}\n`)) ?? "";
  const code = /```[a-z]*\n([\s\S]*?)```/.exec(block)?.[1]?.split("\n").slice(0, -1) ?? [];
  return { defect: Number(/\*\*Line:\*\* (\d+)/.exec(block)?.[1]), code };
};

test("the exercises hub leads to a snippet, which is solved with the keyboard only", async ({
  page,
}) => {
  await open(page, "/exercises");
  await expect(page.getByRole("heading", { level: 1, name: "Exercises" })).toBeVisible();
  await expect(page.getByTestId("exercise-puzzles")).toContainText("Ordering puzzles");
  await page.getByRole("link", { name: "Open Find the bug" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Find the bug" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Exercises" }),
  ).toHaveAttribute("aria-current", "page");

  const { defect, code } = answerOf("BUG-001");
  await open(page, "/bugs/BUG-001");
  await expect(page.getByTestId("bug-line")).toHaveCount(code.length);
  await expect(page.getByTestId("bug-tries")).toHaveText("2 tries left");

  // From the first line that can be picked, walk down to the defect with the arrow keys.
  const pickable = code.flatMap((line, index) => (line.trim() === "" ? [] : [index + 1]));
  await page.getByRole("button", { name: `Line ${pickable[0]}`, exact: true }).focus();
  for (let step = 0; step < pickable.indexOf(defect); step += 1) {
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: `Check line ${defect}` })).toBeEnabled();
  await page.getByRole("button", { name: `Check line ${defect}` }).press("Enter");

  await expect(page.getByTestId("bug-result")).toHaveText("Found it");
  await expect(page.getByTestId("bug-fix")).not.toBeEmpty();
  await expect(page.getByRole("link", { name: "Next snippet" })).toBeVisible();

  await open(page, "/bugs");
  await expect(page.getByTestId("bug-BUG-001")).toContainText("Solved");
});

test("two wrong lines show the answer, and the snippet stays unsolved", async ({ page }) => {
  const { defect, code } = answerOf("BUG-002");
  const wrong = code.flatMap((line, index) =>
    line.trim() === "" || index + 1 === defect ? [] : [index + 1],
  );
  await open(page, "/bugs/BUG-002");

  await page.getByRole("button", { name: `Line ${wrong[0]}`, exact: true }).click();
  await page.getByRole("button", { name: `Check line ${wrong[0]}` }).click();
  await expect(page.getByTestId("bug-feedback")).toContainText(
    `Line ${wrong[0]} is not the defect`,
  );
  await expect(page.getByTestId("bug-tries")).toHaveText("1 try left");
  await expect(
    page.getByRole("button", { name: `Line ${wrong[0]}, not the defect` }),
  ).toBeDisabled();

  await page.getByRole("button", { name: `Line ${wrong[1]}`, exact: true }).click();
  await page.getByRole("button", { name: `Check line ${wrong[1]}` }).click();
  await expect(page.getByTestId("bug-result")).toHaveText(`The defect is line ${defect}`);
  await expect(page.getByRole("button", { name: `Line ${defect}, the defect` })).toBeVisible();

  await page.reload();
  await expect(page.getByText("Answer shown", { exact: true })).toBeVisible();
});
