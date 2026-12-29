import { describe, expect, it } from "vitest";

import { compareTheoryFiles, parseTheoryFile, recheckOf } from "../src/theory.ts";
import type { TheoryMeta } from "../src/theory.ts";
import { CERTIFICATION } from "./helpers.ts";

export const THEORY_PATH = "content/theory/basics/commits.md";

export const theoryText = (
  options: { readonly frontmatter?: string; readonly sections?: ReadonlyArray<string> } = {},
): string =>
  [
    "---",
    options.frontmatter ??
      [
        "title: Commits",
        "category: basics",
        "subjects: [git commit, git add]",
        'outline: ["1.1.1", "1.1.2"]',
        "priority: high",
        "last_verified: 2026-11-25",
      ].join("\n"),
    "---",
    "",
    "# Commits",
    "",
    "Intro.",
    "",
    ...(options.sections ?? CERTIFICATION.sections).flatMap((section) => [
      `## ${section}`,
      "",
      `Text of ${section}.`,
      "",
    ]),
  ].join("\n");

describe("parseTheoryFile", () => {
  it("parses the frontmatter and the sections", () => {
    const file = parseTheoryFile(THEORY_PATH, theoryText());
    expect(file).toMatchObject({
      key: "basics/commits",
      category: "basics",
      name: "commits.md",
      meta: {
        title: "Commits",
        subjects: ["git commit", "git add"],
        priority: "high",
        outline: ["1.1.1", "1.1.2"],
        last_verified: "2026-11-25",
      },
    });
    expect(file?.sections.get("Facts and numbers")).toBe("Text of Facts and numbers.");
  });

  it("reads a list that the formatter wrapped over several lines", () => {
    const frontmatter = [
      "title: Commits",
      "category: basics",
      "subjects: [git commit]",
      "outline:",
      '  ["1.1.1",',
      '  "1.1.2"]',
      "priority: high",
      "last_verified: 2026-11-25",
    ].join("\n");
    expect(parseTheoryFile(THEORY_PATH, theoryText({ frontmatter }))?.meta.outline).toEqual([
      "1.1.1",
      "1.1.2",
    ]);
  });

  it("reads the exam versions when the file has them", () => {
    const text = theoryText().replace("priority: high", "exam_versions: [V1, V2]\npriority: high");
    expect(parseTheoryFile(THEORY_PATH, text)?.meta.exam_versions).toEqual(["V1", "V2"]);
  });

  it("returns undefined without frontmatter or with invalid frontmatter", () => {
    expect(parseTheoryFile("content/theory/basics/x.md", "# No frontmatter\n")).toBeUndefined();
    expect(
      parseTheoryFile(
        "content/theory/basics/x.md",
        theoryText({ frontmatter: "title: [unclosed" }),
      ),
    ).toBeUndefined();
    expect(
      parseTheoryFile(
        "content/theory/basics/x.md",
        theoryText({ frontmatter: "title: X\npriority: urgent" }),
      ),
    ).toBeUndefined();
  });
});

const makeTheoryFile = (path: string, title: string, priority: string) =>
  parseTheoryFile(
    path,
    theoryText({
      frontmatter: [
        `title: ${title}`,
        `category: ${path.split("/").at(-2)}`,
        "subjects: []",
        "outline: []",
        `priority: ${priority}`,
        "last_verified: 2026-11-25",
      ].join("\n"),
    }),
  )!;

const meta = (last_verified: string, recheck_days?: number): TheoryMeta => ({
  title: "Commits",
  category: "basics",
  subjects: [],
  outline: [],
  priority: "high",
  last_verified,
  ...(recheck_days === undefined ? {} : { recheck_days }),
});

describe("recheckOf", () => {
  it("is due after the default number of days, from the due day on", () => {
    expect(recheckOf(meta("2026-12-09"), "2027-03-08", 90)).toEqual({
      checkedOn: "2026-12-09",
      every: 90,
      dueOn: "2027-03-09",
      due: false,
    });
    expect(recheckOf(meta("2026-12-09"), "2027-03-09", 90).due).toBe(true);
    expect(recheckOf(meta("2026-12-09"), "2026-12-23", 14).due).toBe(true);
  });

  it("follows recheck_days of the file", () => {
    expect(recheckOf(meta("2026-12-09", 30), "2027-01-08", 90)).toMatchObject({
      dueOn: "2027-01-08",
      due: true,
    });
  });
});

describe("compareTheoryFiles", () => {
  it("sorts by the category order of the certification, then priority, then title", () => {
    const files = [
      makeTheoryFile("content/theory/branching/merge.md", "Merge", "high"),
      makeTheoryFile("content/theory/basics/staging.md", "Staging", "medium"),
      makeTheoryFile("content/theory/basics/commits.md", "Commits", "high"),
      makeTheoryFile("content/theory/basics/ignore.md", "Ignore rules", "medium"),
    ];
    expect(
      files.toSorted(compareTheoryFiles(CERTIFICATION.categories)).map((file) => file.meta.title),
    ).toEqual(["Commits", "Ignore rules", "Staging", "Merge"]);
  });

  it("puts a file of an unknown category last", () => {
    const files = [
      makeTheoryFile("content/theory/unknown/x.md", "Unknown", "high"),
      makeTheoryFile("content/theory/branching/merge.md", "Merge", "low"),
    ];
    expect(
      files.toSorted(compareTheoryFiles(CERTIFICATION.categories)).map((file) => file.meta.title),
    ).toEqual(["Merge", "Unknown"]);
  });
});
