import { describe, expect, it } from "vitest";

import { parsePuzzles } from "../src/puzzles.ts";
import { OUTLINE } from "./helpers.ts";

const PATH = "content/exercises/ordering.md";
const existing = new Set(["content/theory/basics/commits.md"]);
const context = { path: PATH, outline: OUTLINE, fileExists: (path: string) => existing.has(path) };

const FIELDS = [
  "- **Explanation:** A change is edited, staged, committed, and then pushed.",
  "- **Outline:** 1.1.1",
  "- **Topic:** [Commits](../theory/basics/commits.md)",
  "- **Reference:** [git commit](https://git-scm.com/docs/git-commit)",
];

const puzzle = (
  options: {
    readonly id?: string;
    readonly steps?: ReadonlyArray<string>;
    readonly fields?: ReadonlyArray<string>;
  } = {},
) =>
  [
    `## ${options.id ?? "ORD-001"}`,
    "",
    "Put the steps that publish a change in order.",
    "",
    ...(options.steps ?? ["Edit the file", "`git add`", "`git commit`", "`git push`"]).map(
      (step, index) => `${index + 1}. ${step}`,
    ),
    "",
    "<details>",
    "<summary>Answer</summary>",
    "",
    ...(options.fields ?? FIELDS),
    "",
    "</details>",
    "",
  ].join("\n");

const file = (...blocks: ReadonlyArray<string>) =>
  ["# Ordering puzzles", "", "Intro.", "", ...blocks].join("\n");

describe("parsePuzzles", () => {
  it("reads the prompt, the steps in order, and the fields", () => {
    const result = parsePuzzles(file(puzzle()), context);
    expect(result.problems).toEqual([]);
    expect(result.puzzles).toHaveLength(1);
    expect(result.puzzles[0]).toMatchObject({
      id: "ORD-001",
      prompt: "Put the steps that publish a change in order.",
      steps: ["Edit the file", "`git add`", "`git commit`", "`git push`"],
      objective: "1.1.1",
      topic: { title: "Commits", path: "content/theory/basics/commits.md" },
    });
  });

  it("requires 4 to 8 different steps numbered in sequence", () => {
    const messages = (steps: ReadonlyArray<string>) =>
      parsePuzzles(file(puzzle({ steps })), context).problems.map((entry) => entry.message);
    expect(messages(["a", "b", "c"])).toContain("3 steps, expected 4 to 8");
    expect(messages(["a", "b", "c", "d", "e", "f", "g", "h", "i"])).toContain(
      "9 steps, expected 4 to 8",
    );
    expect(messages(["a", "b", "a", "d"])).toContain("two steps have the same text");
    const skipped = file(puzzle()).replace("2. `git add`", "3. `git add`");
    expect(parsePuzzles(skipped, context).problems[0]?.message).toBe(
      "step 3 is out of sequence, expected 2",
    );
  });

  it("checks the IDs, the field order, the outline item, and the links", () => {
    const result = parsePuzzles(
      file(
        puzzle({ id: "ORD-002" }),
        puzzle({ id: "ORD-001" }),
        puzzle({ id: "PUZ-3" }),
        puzzle({
          id: "ORD-004",
          fields: [
            FIELDS[0]!,
            "- **Outline:** 9.9.9",
            "- **Topic:** [Missing](../theory/basics/missing.md)",
            "- **Reference:** [Page](http://example.com)",
          ],
        }),
        puzzle({ id: "ORD-005", fields: [FIELDS[1]!, FIELDS[0]!, ...FIELDS.slice(2)] }),
      ),
      context,
    );
    expect(result.problems.map((entry) => [entry.subject, entry.message])).toEqual([
      ["ORD-001", "IDs are not in ascending order"],
      ["PUZ-3", "ID does not match ORD-NNN"],
      ["ORD-004", "Outline '9.9.9' is not the ID of a Skill of the outline"],
      ["ORD-004", "Topic is not one link to a theory file"],
      ["ORD-004", "Reference is not one Markdown link to an https URL"],
      ["ORD-005", "fields must be Explanation, Outline, Topic, Reference, in this order"],
    ]);
  });

  it("rejects an exercise outside the outline", () => {
    const fields = FIELDS.map((line) =>
      line.startsWith("- **Outline:**") ? "- **Outline:** none" : line,
    );
    expect(parsePuzzles(file(puzzle({ fields })), context).problems[0]?.message).toBe(
      "Outline 'none' is not the ID of a Skill of the outline",
    );
  });
});
