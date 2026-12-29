import { describe, expect, it } from "vitest";

import { parseQuickPickItems } from "../src/quick-pick.ts";
import { OUTLINE } from "./helpers.ts";

const PATH = "content/exercises/quick-pick.md";
const existing = new Set(["content/theory/basics/commits.md"]);
const context = { path: PATH, outline: OUTLINE, fileExists: (path: string) => existing.has(path) };

const OPTIONS = ["- A. `git commit --amend`", "- B. `git revert`", "- C. `git reset --hard`"];

const item = (
  options: {
    readonly id?: string;
    readonly requirement?: string;
    readonly options?: ReadonlyArray<string>;
    readonly answer?: string;
  } = {},
) =>
  [
    `## ${options.id ?? "QP-001"}`,
    "",
    options.requirement ?? "Change the message of the last commit, which is not pushed yet.",
    "",
    ...(options.options ?? OPTIONS),
    "",
    "<details>",
    "<summary>Answer</summary>",
    "",
    `- **Answer:** ${options.answer ?? "A"}`,
    "- **Why:** Amending replaces the last commit.",
    "- **Outline:** 1.1.1",
    "- **Topic:** [Commits](../theory/basics/commits.md)",
    "- **Reference:** [git commit](https://git-scm.com/docs/git-commit)",
    "",
    "</details>",
    "",
  ].join("\n");

const file = (...blocks: ReadonlyArray<string>) =>
  ["# Quick pick", "", "Intro.", "", ...blocks].join("\n");

const messages = (text: string) =>
  parseQuickPickItems(text, context).problems.map((entry) => entry.message);

describe("parseQuickPickItems", () => {
  it("reads the requirement, the options, and the answer", () => {
    const result = parseQuickPickItems(file(item()), context);
    expect(result.problems).toEqual([]);
    expect(result.items[0]).toMatchObject({
      id: "QP-001",
      requirement: "Change the message of the last commit, which is not pushed yet.",
      options: [
        { letter: "A", text: "`git commit --amend`" },
        { letter: "B", text: "`git revert`" },
        { letter: "C", text: "`git reset --hard`" },
      ],
      answer: "A",
      why: "Amending replaces the last commit.",
      objective: "1.1.1",
    });
  });

  it("requires 3 or 4 different options in letter order, and an answer among them", () => {
    expect(messages(file(item({ options: OPTIONS.slice(0, 2) })))).toContain(
      "2 options, expected 3 or 4",
    );
    expect(messages(file(item({ options: [OPTIONS[0] ?? "", "- C. X", "- B. Y"] })))).toContain(
      "option C is out of order, expected B",
    );
    expect(messages(file(item({ options: ["- A. X", "- B. X", "- C. Y"] })))).toContain(
      "two options have the same text",
    );
    expect(messages(file(item({ answer: "D" })))).toContain(
      "Answer 'D' is not one of the option letters",
    );
  });

  it("keeps the requirement and the options short", () => {
    expect(messages(file(item({ requirement: "x".repeat(161) })))).toContain(
      "requirement has 161 characters, at most 160",
    );
    expect(
      messages(file(item({ options: [...OPTIONS.slice(0, 2), `- C. ${"y".repeat(81)}`] }))),
    ).toContain("option C has 81 characters, at most 80");
  });

  it("checks the IDs in order", () => {
    const result = parseQuickPickItems(
      file(item({ id: "QP-002" }), item({ id: "QP-001" }), item({ id: "QP-3" })),
      context,
    );
    expect(result.problems.map((entry) => `${entry.subject} ${entry.message}`)).toEqual([
      "QP-001 IDs are not in ascending order",
      "QP-3 ID does not match QP-NNN",
    ]);
  });
});
