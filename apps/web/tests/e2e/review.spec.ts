import { expect, test } from "@playwright/test";

import { open, selectOptions, startSession } from "./helpers";

test("an answered question gets a review day, and nothing answered today is due today", async ({
  page,
}) => {
  await startSession(page, "practice", 1);
  await selectOptions(page);
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByTestId("verdict")).toBeVisible();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("link", { name: /^Q-\d{3}$/ }).click();

  // A wrong answer comes back after 1 day, a correct one after 3.
  await expect(page.getByTestId("next-review")).toHaveText(
    /^Next review: \w{3} \d{1,2}, \d{4}, (1 day|3 days) after the last answer\./,
  );

  await open(page, "/quiz?mode=review");
  await expect(page.getByRole("radio", { name: /^Due questions/ })).toBeChecked();
  await expect(page.getByTestId("review-rule")).toBeVisible();
  await expect(page.getByTestId("matching")).toHaveText(/^0 due today/);
  await expect(page.getByTestId("review-empty")).toHaveText(
    /^Nothing is due today\. The next questions are due on /,
  );
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeDisabled();

  await open(page, "/");
  await expect(page.getByTestId("home-today")).toContainText("0 due questions");
  await expect(page.getByRole("link", { name: "Review questions" })).toHaveCount(0);
});
