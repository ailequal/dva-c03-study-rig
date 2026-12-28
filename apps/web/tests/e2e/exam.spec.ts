import { expect, test } from "@playwright/test";

import { open, selectOptions, startSession } from "./helpers";

test("an exam simulation has a timer, a navigator, and submits at 0:00", async ({ page }) => {
  // The browser clock is controlled, so the 30 minutes of the sample exam pass in an instant.
  await page.clock.install();
  await startSession(page, "exam");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Question 1 of 20");
  await expect(page.getByTestId("timer")).toHaveText(/^(30:00|29:5\d)$/);
  const navigator = page.getByRole("navigation", { name: "Questions" });
  await expect(navigator.getByRole("button")).toHaveCount(20);

  await selectOptions(page);
  await expect(page.getByTestId("verdict")).toHaveCount(0);
  // As on the real exam, nothing names the category of the question.
  await expect(page.getByText(/^Task \d\.\d: /)).toHaveCount(0);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Mark for review", exact: true }).click();

  await expect(
    navigator.getByRole("button", { name: "Question 1, answered", exact: true }),
  ).toBeVisible();
  await expect(
    navigator.getByRole("button", {
      name: "Question 2, unanswered, marked for review",
      exact: true,
    }),
  ).toBeVisible();

  await page.clock.fastForward("30:05");

  await expect(
    page.getByRole("heading", { level: 1, name: "Exam simulation result" }),
  ).toBeVisible();
  await expect(page.getByTestId("score")).toHaveText(/^\d+%$/);
  await expect(page.getByText("Not answered")).toHaveCount(19);
});

test("an exam left for another page can be continued from the quiz page", async ({ page }) => {
  await startSession(page, "exam");
  const url = page.url();
  await selectOptions(page);

  await open(page, "/quiz");
  await expect(page.getByTestId("open-exam")).toContainText("An exam simulation is still running.");
  await page.getByRole("link", { name: "Continue the exam", exact: true }).click();
  await expect(page).toHaveURL(url);
  const navigator = page.getByRole("navigation", { name: "Questions" });
  await expect(
    navigator.getByRole("button", { name: "Question 1, answered", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Finish exam", exact: true }).click();
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Exam simulation result" }),
  ).toBeVisible();
  await open(page, "/quiz");
  await expect(page.getByTestId("open-exam")).toHaveCount(0);
});

test("an exam of unseen questions leaves out the questions already answered", async ({ page }) => {
  // Answer one practice question, then start an exam of unseen questions only.
  await startSession(page, "practice", 1);
  const answered = await page.getByTestId("question-id").textContent();
  await selectOptions(page);
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByTestId("verdict")).toBeVisible();

  await open(page, "/quiz?mode=exam");
  await page.getByRole("switch").click();
  await expect(page.getByTestId("matching")).toHaveText("20 questions");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Question 1 of 20");
  const navigator = page.getByRole("navigation", { name: "Questions" });
  await expect(navigator.getByRole("button")).toHaveCount(20);
  expect(answered).toMatch(/^Q-\d{3}$/);

  // The result lists every question of the exam: the answered one is not among them.
  await page.getByRole("button", { name: "Finish exam", exact: true }).click();
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Exam simulation result" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /^Q-\d{3}$/ })).toHaveCount(20);
  await expect(page.getByRole("link", { name: answered ?? "", exact: true })).toHaveCount(0);
});
