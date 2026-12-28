import { describe, expect, it } from "vitest";

import { parseMatchingSets } from "../src/matching.ts";
import { OUTLINE } from "./helpers.ts";

const PATH = "content/exercises/matching.md";
const existing = new Set(["content/theory/basics/commits.md"]);
const context = { path: PATH, outline: OUTLINE, fileExists: (path: string) => existing.has(path) };

const ROWS = [
  "| `--soft` | Keeps the index and the working tree |",
  "| `--mixed` | Resets the index only |",
  "| `--hard` | Resets the index and the working tree |",
  "| `--keep` | Stops when a changed file would be lost |",
];

const set = (options: { readonly id?: string; readonly rows?: ReadonlyArray<string> } = {}) =>
  [
    `## ${options.id ?? "MAT-001"}`,
    "",
    "Match each mode of `git reset` to what it changes.",
    "",
    "| Mode | Effect |",
    "| --- | --- |",
    ...(options.rows ?? ROWS),
    "",
    "<details>",
    "<summary>Answer</summary>",
    "",
    "- **Explanation:** Each mode resets one more area than the one before.",
    "- **Outline:** 1.1.1",
    "- **Topic:** [Commits](../theory/basics/commits.md)",
    "- **Reference:** [git reset](https://git-scm.com/docs/git-reset)",
    "",
    "</details>",
    "",
  ].join("\n");

const file = (...blocks: ReadonlyArray<string>) =>
  ["# Matching", "", "Intro.", "", ...blocks].join("\n");

const messages = (text: string) =>
  parseMatchingSets(text, context).problems.map((entry) => entry.message);

describe("parseMatchingSets", () => {
  it("reads the prompt, the column headings, and the pairs in order", () => {
    const result = parseMatchingSets(file(set()), context);
    expect(result.problems).toEqual([]);
    expect(result.sets[0]).toMatchObject({
      id: "MAT-001",
      prompt: "Match each mode of `git reset` to what it changes.",
      columns: ["Mode", "Effect"],
      pairs: [
        { left: "`--soft`", right: "Keeps the index and the working tree" },
        { left: "`--mixed`", right: "Resets the index only" },
        { left: "`--hard`", right: "Resets the index and the working tree" },
        { left: "`--keep`", right: "Stops when a changed file would be lost" },
      ],
      objective: "1.1.1",
    });
  });

  it("requires 4 to 6 pairs with different cells of at most 90 characters", () => {
    expect(messages(file(set({ rows: ROWS.slice(0, 3) })))).toContain("3 pairs, expected 4 to 6");
    expect(messages(file(set({ rows: [...ROWS.slice(0, 3), "| `--soft` | Other |"] })))).toContain(
      "two left cells have the same text",
    );
    expect(
      messages(file(set({ rows: [...ROWS.slice(0, 3), "| Other | Resets the index only |"] }))),
    ).toContain("two right cells have the same text");
    expect(
      messages(file(set({ rows: [...ROWS.slice(0, 3), `| X | ${"y".repeat(91)} |`] }))),
    ).toContain("a cell has 91 characters, at most 90");
  });

  it("requires a two-column table", () => {
    const three = file(set()).replace("| Mode | Effect |", "| A | B | C |");
    expect(messages(three)).toContain("no two-column table with a heading row");
  });
});

describe("the table of a matching set", () => {
  it("keeps a pipe in inline code, or after a backslash, inside its cell", () => {
    const rows = [
      "| `git log | head` | Shows the newest commits |",
      "| `a \\| b` | An escaped pipe |",
      ...ROWS.slice(0, 2),
    ];
    const parsed = parseMatchingSets(file(set({ rows })), context);
    expect(parsed.problems).toEqual([]);
    expect(parsed.sets[0]?.pairs[0]?.left).toBe("`git log | head`");
  });

  it("reports text after the table once", () => {
    expect(messages(file(set({ rows: [...ROWS, "", "A note."] })))).toEqual([
      "text after the table",
    ]);
  });
});
