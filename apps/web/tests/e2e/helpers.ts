import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** Opens a page and waits until React has attached its event handlers. */
export async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "true");
}

/** Starts a session from the setup page with the given mode and, for practice, size. */
export async function startSession(
  page: Page,
  mode: "practice" | "exam" | "mistakes",
  count?: number,
): Promise<void> {
  await open(page, `/quiz?mode=${mode}`);
  if (count !== undefined) {
    await page.getByLabel("Number of questions").fill(String(count));
  }
  await expect(page.getByTestId("matching")).not.toHaveText("Counting questions...");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Question 1 of \d+$/ })).toBeVisible();
}

/** Selects as many options as the question asks for, starting from A. */
export async function selectOptions(page: Page): Promise<void> {
  const hint = page.getByText(/^Choose (\d)\.$/);
  const needed =
    (await hint.count()) === 0 ? 1 : Number((await hint.textContent())?.match(/\d/)?.[0]);
  for (const letter of ["A", "B", "C", "D", "E", "F"].slice(0, needed)) {
    await page.getByTestId(`option-${letter}`).click();
  }
}
