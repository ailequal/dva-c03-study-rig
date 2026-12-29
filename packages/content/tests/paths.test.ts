import { describe, expect, it } from "vitest";

import { isPathFile, parsePathFile, pathTopics } from "../src/paths.ts";

const keys = new Set(["basics/commits", "branching/merge", "remotes/push"]);

const pathText = (
  body: string,
  frontmatter = "id: outline\ntitle: Outline order\ndescription: In the order of the outline.",
) => `---\n${frontmatter}\n---\n\n# Outline order\n\n${body}`;

const VALID = [
  "## Domain 1: Everyday work",
  "",
  "1. [Commits](../theory/basics/commits.md)",
  "2. [Merge](../theory/branching/merge.md)",
  "",
  "## Domain 2: Collaboration",
  "",
  "1. [Push](../theory/remotes/push.md)",
  "",
].join("\n");

describe("isPathFile", () => {
  it("accepts Markdown files directly in the paths folder, except a README", () => {
    expect(isPathFile("content/paths/outline.md")).toBe(true);
    expect(isPathFile("content/paths/README.md")).toBe(false);
    expect(isPathFile("content/paths/old/outline.md")).toBe(false);
    expect(isPathFile("content/theory/basics/commits.md")).toBe(false);
  });
});

describe("parsePathFile", () => {
  it("reads the stages and their topics in order", () => {
    const result = parsePathFile("content/paths/outline.md", pathText(VALID), keys);
    expect(result.problems).toEqual([]);
    expect(result.studyPath?.title).toBe("Outline order");
    expect(result.studyPath?.stages.map((stage) => stage.title)).toEqual([
      "Domain 1: Everyday work",
      "Domain 2: Collaboration",
    ]);
    expect(pathTopics(result.studyPath!).map((topic) => topic.key)).toEqual([
      "basics/commits",
      "branching/merge",
      "remotes/push",
    ]);
  });

  it("requires the id to equal the file name, and a title and a description", () => {
    const result = parsePathFile(
      "content/paths/outline.md",
      pathText(VALID, "id: other\ntitle: ''"),
      keys,
    );
    expect(result.studyPath).toBeUndefined();
    expect(result.problems.map((entry) => entry.message)).toEqual([
      'frontmatter: id must be "outline", the file name',
      "frontmatter: title missing",
      "frontmatter: description missing",
    ]);
  });

  it("reports items with no link, two links, an unknown topic, or a repeated topic, with lines", () => {
    const body = [
      "## Stage",
      "",
      "1. No link here",
      "2. [Commits](../theory/basics/commits.md) and [Merge](../theory/branching/merge.md)",
      "3. [Nothing](../theory/basics/nothing.md)",
      "4. [Commits](../theory/basics/commits.md)",
      "5. [Commits again](../theory/basics/commits.md)",
    ].join("\n");
    const result = parsePathFile("content/paths/outline.md", pathText(body), keys);
    expect(result.problems.map((entry) => [entry.line, entry.message])).toEqual([
      [11, "an item must hold exactly one link to a theory file"],
      [12, "an item must hold exactly one link to a theory file"],
      [13, "link to ../theory/basics/nothing.md is not a theory file"],
      [15, "topic basics/commits is already on this path, line 14"],
    ]);
  });

  it("reports an item before the first stage and a stage without topics", () => {
    const body = "1. [Commits](../theory/basics/commits.md)\n\n## Empty stage\n";
    const messages = parsePathFile("content/paths/outline.md", pathText(body), keys).problems.map(
      (entry) => entry.message,
    );
    expect(messages).toContain("list item before the first stage heading");
    expect(messages).toContain('stage "Empty stage" has no topic');
    expect(messages).toContain("no topic found");
  });

  it("reports a missing frontmatter", () => {
    expect(parsePathFile("content/paths/x.md", "# X\n", keys).problems[0]?.message).toBe(
      "frontmatter missing",
    );
  });
});

describe("the file name of a study path", () => {
  it("must be lower case, and the message says so when the id already matches it", () => {
    const result = parsePathFile(
      "content/paths/My_Path.md",
      pathText(VALID, "id: My_Path\ntitle: Mine\ndescription: My order."),
      keys,
    );
    expect(result.problems.map((entry) => entry.message)).toEqual([
      'the file name "My_Path" must be lower case letters, digits, and single hyphens',
    ]);
  });
});
