import { describe, expect, it } from "vitest";

import { parseBugs } from "../src/bugs.ts";
import { OUTLINE } from "./helpers.ts";

const PATH = "content/exercises/find-the-bug.md";
const existing = new Set(["content/theory/basics/commits.md"]);
const context = { path: PATH, outline: OUTLINE, fileExists: (path: string) => existing.has(path) };

const CODE = [
  "import json",
  "",
  "",
  "def response(orders):",
  "    count = len(orders)",
  '    return {"count": count, "orders": orders}',
];

const bug = (
  options: {
    readonly id?: string;
    readonly language?: string;
    readonly code?: ReadonlyArray<string>;
    readonly line?: string;
    readonly fix?: string;
  } = {},
) =>
  [
    `## ${options.id ?? "BUG-001"}`,
    "",
    "The client cannot read the body of the response.",
    "",
    `\`\`\`${options.language ?? "python"}`,
    ...(options.code ?? CODE),
    "```",
    "",
    "<details>",
    "<summary>Answer</summary>",
    "",
    `- **Line:** ${options.line ?? "6"}`,
    `- **Fix:** ${options.fix ?? '`return {"count": count, "orders": json.dumps(orders)}`'}`,
    "- **Explanation:** The body must be a string.",
    "- **Outline:** 1.1.1",
    "- **Topic:** [Commits](../theory/basics/commits.md)",
    "- **Reference:** [JSON](https://docs.python.org/3/library/json.html)",
    "",
    "</details>",
    "",
  ].join("\n");

const file = (...blocks: ReadonlyArray<string>) =>
  ["# Find the bug", "", "Intro.", "", ...blocks].join("\n");

const messages = (text: string) => parseBugs(text, context).problems.map((entry) => entry.message);

describe("parseBugs", () => {
  it("reads the scenario, the code lines, the defect, and the fix", () => {
    const result = parseBugs(file(bug()), context);
    expect(result.problems).toEqual([]);
    expect(result.bugs[0]).toMatchObject({
      id: "BUG-001",
      prompt: "The client cannot read the body of the response.",
      language: "python",
      code: CODE,
      defect: 6,
      fix: 'return {"count": count, "orders": json.dumps(orders)}',
      objective: "1.1.1",
      topic: { title: "Commits", path: "content/theory/basics/commits.md" },
    });
  });

  it("keeps a heading line inside the code block as code", () => {
    const code = ["# Build", "## not a block", ...CODE];
    const result = parseBugs(file(bug({ code, line: "8" })), context);
    expect(result.problems).toEqual([]);
    expect(result.bugs[0]?.code).toHaveLength(8);
  });

  it("requires a line number inside the block that is not blank", () => {
    expect(messages(file(bug({ line: "9" })))).toContain("Line must be a number from 1 to 6");
    expect(messages(file(bug({ line: "two" })))).toContain("Line must be a number from 1 to 6");
    expect(messages(file(bug({ line: "2" })))).toContain("Line 2 is blank");
  });

  it("requires a fix that is one code span and differs from the line", () => {
    expect(messages(file(bug({ fix: "json.dumps(orders)" })))).toContain(
      "Fix is not one inline code span",
    );
    expect(messages(file(bug({ fix: '`return {"count": count, "orders": orders}`' })))).toContain(
      "Fix is the same as the defective line",
    );
  });

  it("requires 5 to 25 lines in a highlighted language", () => {
    expect(messages(file(bug({ code: CODE.slice(0, 4), line: "1" })))).toContain(
      "4 code lines, expected 5 to 25",
    );
    expect(messages(file(bug({ language: "cobol" })))).toContain(
      "code block language 'cobol' is not 'text' or one the renderer highlights",
    );
  });

  it("accepts a plain text block, for a faulty line that is not code", () => {
    const result = parseBugs(file(bug({ language: "text" })), context);
    expect(result.problems).toEqual([]);
    expect(result.bugs[0]?.language).toBe("text");
  });

  it("checks the IDs in order", () => {
    const result = parseBugs(
      file(bug({ id: "BUG-002" }), bug({ id: "BUG-001" }), bug({ id: "B-3" })),
      context,
    );
    expect(result.problems.map((entry) => `${entry.subject} ${entry.message}`)).toEqual([
      "BUG-001 IDs are not in ascending order",
      "B-3 ID does not match BUG-NNN",
    ]);
  });
});
