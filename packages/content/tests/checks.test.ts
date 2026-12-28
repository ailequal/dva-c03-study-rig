import { describe, expect, it } from "vitest";

import { checkMarkdownFile, checkTheoryFile } from "../src/checks.ts";
import { CERTIFICATION, OUTLINE } from "./helpers.ts";
import { THEORY_PATH, theoryText } from "./theory.test.ts";

const EM_DASH = "\u2014";
const EN_DASH = "\u2013";

const markdownProblems = (text: string, existing: ReadonlyArray<string> = []) =>
  checkMarkdownFile("content/study/notes.md", text, (path) => existing.includes(path)).map(
    (found) => found.message,
  );

describe("checkMarkdownFile", () => {
  it("accepts a clean file", () => {
    expect(
      markdownProblems("# Title\n\nSee [notes](other.md).\n\n```bash\nls\n```\n", [
        "content/study/other.md",
      ]),
    ).toEqual([]);
  });

  const dashes = `# T\n\nA ${EM_DASH} B and 1${EN_DASH}2.\n\n\`\`\`text\n${EM_DASH}\n\`\`\`\n`;

  it("reports em and en dashes in prose but not in code", () => {
    expect(markdownProblems(dashes)).toEqual(["1 em dash", "1 en dash"]);
  });

  it("accepts dashes when the certification allows them", () => {
    expect(
      checkMarkdownFile("content/study/notes.md", dashes, () => true, { forbidDashes: false }),
    ).toEqual([]);
  });

  it("reports unbalanced fences and fences without a language", () => {
    expect(markdownProblems("# T\n\n```bash\nls\n")).toContain("unbalanced code fences");
    expect(markdownProblems("# T\n\n```\nls\n```\n")).toContain("fenced block without a language");
  });

  it("reports a missing or a second H1", () => {
    expect(markdownProblems("Text only.\n")).toContain("0 H1 headings");
    expect(markdownProblems("# One\n\n# Two\n")).toContain("2 H1 headings");
  });

  it("reports a broken relative link and resolves it from the file's folder", () => {
    expect(markdownProblems("# T\n\n[gone](missing.md)\n")).toContain("broken link missing.md");
    expect(
      markdownProblems("# T\n\n[up](../exam/outline.md#scope)\n", ["content/exam/outline.md"]),
    ).toEqual([]);
  });

  it("ignores external links, anchors, and links in code", () => {
    expect(markdownProblems("# T\n\n[a](https://x.y) [b](#top) `[c](nope.md)`\n")).toEqual([]);
  });
});

const context = { certification: CERTIFICATION, outline: OUTLINE };

const theoryProblems = (text: string, path = THEORY_PATH, certification = CERTIFICATION) => {
  const covered = new Set<string>();
  const problems = checkTheoryFile(path, text, { certification, outline: OUTLINE }, covered).map(
    (found) => found.message,
  );
  return { problems, covered };
};

const withDate = (date: string, extra = "") =>
  theoryText().replace("last_verified: 2026-11-25", `last_verified: ${date}${extra}`);

/** The theory check on 2026-12-09. */
const checkOnDay = (text: string) =>
  checkTheoryFile(THEORY_PATH, text, context, new Set(), "2026-12-09").map(
    (found) => found.message,
  );

const versioned = (versions: string) =>
  theoryText().replace("priority: high", `exam_versions: ${versions}\npriority: high`);

describe("checkTheoryFile", () => {
  it("accepts a valid file and records the outline items it covers", () => {
    const { problems, covered } = theoryProblems(theoryText());
    expect(problems).toEqual([]);
    expect([...covered]).toEqual(["1.1.1", "1.1.2"]);
  });

  it("reports a last_verified that is not a calendar date or lies in the future", () => {
    expect(checkOnDay(withDate("2026-12-09"))).toEqual([]);
    expect(checkOnDay(withDate("2026-02-30"))).toEqual([
      "last_verified 2026-02-30 is not a calendar date",
    ]);
    // The day after the check day passes: it is today for an author east of UTC.
    expect(checkOnDay(withDate("2026-12-10"))).toEqual([]);
    expect(checkOnDay(withDate("2026-12-11"))).toEqual([
      "last_verified 2026-12-11 is in the future",
    ]);
    expect(checkOnDay(withDate("Dec 9, 2026"))[0]).toMatch(/^invalid frontmatter/);
    expect(checkOnDay(withDate("2026-12-01", "\nrecheck_days: 30"))).toEqual([]);
    expect(checkOnDay(withDate("2026-12-01", "\nrecheck_days: 3"))[0]).toMatch(
      /^invalid frontmatter/,
    );
  });

  it("accepts a file without the optional comparison section", () => {
    const sections = CERTIFICATION.sections.filter((section) => section !== "Compared with");
    expect(theoryProblems(theoryText({ sections })).problems).toEqual([]);
  });

  it("reports a missing frontmatter and invalid YAML", () => {
    expect(theoryProblems("# No frontmatter\n").problems).toEqual(["no frontmatter"]);
    expect(theoryProblems(theoryText({ frontmatter: "title: [unclosed" })).problems[0]).toMatch(
      /^frontmatter is not valid YAML/,
    );
  });

  it("reports missing keys, a category that differs from the folder, and invalid values", () => {
    const { problems } = theoryProblems(theoryText(), "content/theory/branching/commits.md");
    expect(problems).toContain("category 'basics' differs from folder 'branching'");
    const missing = theoryProblems(
      theoryText({ frontmatter: "title: X\ncategory: basics" }),
    ).problems;
    expect(missing).toContain("missing frontmatter key priority");
    const invalid = theoryProblems(
      theoryText().replace("priority: high", "priority: urgent"),
    ).problems;
    expect(invalid.some((message) => message.startsWith("invalid frontmatter"))).toBe(true);
  });

  it("reports a folder that is not a category of the certification", () => {
    const text = theoryText().replace("category: basics", "category: extras");
    expect(theoryProblems(text, "content/theory/extras/commits.md").problems).toEqual([
      "folder 'extras' is not a category of the certification file",
    ]);
  });

  it("reports sections that differ from the certification file", () => {
    const sections = ["Core concepts", "Extra notes", ...CERTIFICATION.sections.slice(2)];
    expect(theoryProblems(theoryText({ sections })).problems).toEqual([
      "sections differ from the certification file (missing: Details; extra: Extra notes)",
    ]);
  });

  it("reports sections in another order", () => {
    const sections = [
      CERTIFICATION.sections[1]!,
      CERTIFICATION.sections[0]!,
      ...CERTIFICATION.sections.slice(2),
    ];
    expect(theoryProblems(theoryText({ sections })).problems).toEqual([
      "sections differ from the certification file (missing: none; extra: none; the order differs)",
    ]);
  });

  it("follows the sections that the certification sets", () => {
    const certification = {
      ...CERTIFICATION,
      sections: ["Overview", ...CERTIFICATION.sections.slice(2)],
    };
    expect(
      theoryProblems(theoryText({ sections: certification.sections }), THEORY_PATH, certification)
        .problems,
    ).toEqual([]);
    expect(theoryProblems(theoryText(), THEORY_PATH, certification).problems).toHaveLength(1);
  });

  it("reports an outline ID that is not an item of the last level", () => {
    const unknown = theoryText().replace('["1.1.1", "1.1.2"]', '["1.1.1", "9.9.9"]');
    expect(theoryProblems(unknown).problems).toContain(
      "outline id 9.9.9 is not a Skill of the outline",
    );
    const above = theoryText().replace('["1.1.1", "1.1.2"]', '["1.1"]');
    expect(theoryProblems(above).problems).toContain(
      "outline id 1.1 is not a Skill of the outline",
    );
  });

  describe("with exam versions in the certification", () => {
    const certification = { ...CERTIFICATION, versions: ["V1", "V2"] };
    it("requires exam_versions and checks its values", () => {
      expect(theoryProblems(theoryText(), THEORY_PATH, certification).problems).toEqual([
        "missing frontmatter key exam_versions",
      ]);
      expect(theoryProblems(versioned("[V1, V2]"), THEORY_PATH, certification).problems).toEqual(
        [],
      );
      expect(theoryProblems(versioned("[V3]"), THEORY_PATH, certification).problems).toEqual([
        "exam version 'V3' is not one of V1, V2",
      ]);
    });

    it("reports exam_versions once when the certification lists no versions", () => {
      for (const versions of ["[V1]", "[V1, V2]", "[]"]) {
        expect(theoryProblems(versioned(versions)).problems).toEqual([
          "exam_versions is set, but the certification file lists no versions",
        ]);
      }
    });
  });
});
