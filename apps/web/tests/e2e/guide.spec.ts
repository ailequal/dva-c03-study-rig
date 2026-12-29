import { expect, test } from "@playwright/test";

import { open } from "./helpers";

test("the guide is reachable from the header and every option opens its page", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByTestId("more-practice")).toContainText("Find the bug");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Guide" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "How to study" })).toBeVisible();
  // Every option is on in the sample certification.
  await expect(page.getByTestId("guide-option")).toHaveCount(12);
  await expect(page.getByText("A suggested week")).toBeVisible();

  const links = page.getByTestId("guide-option").getByRole("link");
  const count = await links.count();
  for (let index = 0; index < count; index += 1) {
    const link = links.nth(index);
    const href = (await link.getAttribute("href")) ?? "";
    const response = await page.request.get(href);
    expect(response.status(), href).toBe(200);
  }
});
