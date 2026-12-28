import { describe, expect, it } from "vitest";

import { FIXED_SECTIONS, parseCertification, splitByWeight } from "../src/certification.ts";
import { CERTIFICATION, CERTIFICATION_TEXT, layout } from "./helpers.ts";

const read = (text: string) => parseCertification(text, { questionsDir: layout.questions });

/** The fixture with one line replaced, or with lines added at the end. */
const withLine = (from: string, to: string): string => {
  if (!CERTIFICATION_TEXT.includes(from)) {
    throw new Error(`the fixture has no line ${from}`);
  }
  return CERTIFICATION_TEXT.replace(from, to);
};
const plus = (...lines: ReadonlyArray<string>): string =>
  `${CERTIFICATION_TEXT}${lines.join("\n")}\n`;

describe("parseCertification", () => {
  it("fills in every default", () => {
    expect(read(CERTIFICATION_TEXT).problems).toEqual([]);
    expect(CERTIFICATION).toMatchObject({
      id: "sample-exam",
      name: "Sample Exam",
      code: "SE-01",
      vendor: null,
      appTitle: "study-rig",
      contentVersion: null,
      levels: [
        { label: "Domain", plural: "Domains" },
        { label: "Task", plural: "Tasks" },
        { label: "Skill", plural: "Skills" },
      ],
      tileLevel: 2,
      exam: { simulation: true, questions: 20, minutes: 30, passPercent: 70, distribution: null },
      banks: [
        {
          prefix: "Q",
          file: `${layout.questions}/questions.md`,
          title: "Main bank",
          required: true,
        },
      ],
      sections: ["Core concepts", "Details", ...FIXED_SECTIONS],
      versions: [],
      recheckDays: 90,
      exercises: { ordering: true, findTheBug: true, matching: true, quickPick: true },
      quickPickTitle: "Quick pick",
      forbidDashes: true,
      linkRewrites: [],
    });
  });

  it("reads every optional key", () => {
    const { certification, problems } = read(
      [
        "id: sample-exam",
        "name: Sample Exam",
        "vendor: Example Org",
        "app_title: Sample study",
        "content_version: 1.2.0",
        "outline:",
        "  levels:",
        "    - Area",
        "    - { label: Competency, plural: Competencies }",
        "  tile_level: 2",
        "exam:",
        "  simulation: false",
        "  questions: 10",
        "  minutes: 15",
        "  pass_percent: 66.5",
        "  distribution: { '1': 6, '2': 4 }",
        "banks:",
        "  - { prefix: MAIN, file: main.md, title: Main bank }",
        "  - { prefix: OLD2, file: old.md, title: Older bank, required: false }",
        "theory:",
        "  categories:",
        "    - { id: basics, title: Basics }",
        "  sections: [Overview]",
        "  versions: [V1, V2]",
        "  recheck_days: 30",
        "  primary_source: the Git documentation",
        "exercises:",
        "  find_the_bug: false",
        "  quick_pick_title: Which command?",
        "checks:",
        "  forbid_dashes: false",
        "  link_rewrites:",
        "    - { from: '^(https://example\\.org/.+)\\.html$', to: '$1.md' }",
        "",
      ].join("\n"),
    );
    expect(problems).toEqual([]);
    expect(certification).toMatchObject({
      vendor: "Example Org",
      appTitle: "Sample study",
      contentVersion: "1.2.0",
      levels: [
        { label: "Area", plural: "Areas" },
        { label: "Competency", plural: "Competencies" },
      ],
      tileLevel: 2,
      exam: { simulation: false, passPercent: 66.5, distribution: { "1": 6, "2": 4 } },
      sections: ["Overview", ...FIXED_SECTIONS],
      versions: ["V1", "V2"],
      recheckDays: 30,
      primarySource: "the Git documentation",
      exercises: { ordering: true, findTheBug: false, matching: true, quickPick: true },
      quickPickTitle: "Which command?",
      forbidDashes: false,
    });
    expect(certification?.banks.map((bank) => bank.required)).toEqual([true, false]);
  });

  it("reports a key it does not know, at any depth, so a typing error is not ignored", () => {
    const text = withLine(
      "  levels: [Domain, Task, Skill]",
      "  levels: [Domain, Task, Skill]\n  tile_levl: 1",
    )
      .replace("title: Main bank }", "title: Main bank, requird: false }")
      .replace("{ id: basics, title: Basics }", "{ id: basics, title: Basics, colour: red }");
    expect(read(`${text}pass_mark: 70\n`).problems).toEqual([
      "unknown key 'outline.tile_levl': check its spelling, or remove it",
      "unknown key 'banks.requird': check its spelling, or remove it",
      "unknown key 'theory.categories.colour': check its spelling, or remove it",
      "unknown key 'pass_mark': check its spelling, or remove it",
    ]);
  });

  it("accepts any item ID in the distribution of the exam", () => {
    const text = withLine(
      "  pass_percent: 70",
      '  pass_percent: 70\n  distribution: { "1": 12, "2": 8 }',
    );
    expect(read(text).problems).toEqual([]);
  });

  it("puts the tiles on the first level of a short outline", () => {
    expect(
      read(withLine("levels: [Domain, Task, Skill]", "levels: [Topic]")).certification?.tileLevel,
    ).toBe(1);
    expect(
      read(withLine("levels: [Domain, Task, Skill]", "levels: [Domain, Objective]")).certification
        ?.tileLevel,
    ).toBe(1);
  });

  it("reports text that is not YAML or not a mapping", () => {
    expect(read("id: [unclosed").problems[0]).toContain("not valid YAML");
    expect(read("- a list").problems).toEqual(["the file is not a mapping of keys to values"]);
  });

  it("reports a missing key", () => {
    const { certification, problems } = read("id: sample-exam\nname: Sample Exam\n");
    expect(certification).toBeUndefined();
    expect(problems).toHaveLength(1);
  });

  const cases: ReadonlyArray<readonly [string, string, string]> = [
    [
      "an id that is not a slug",
      withLine("id: sample-exam", "id: Sample Exam"),
      "id 'Sample Exam' must be lower case",
    ],
    [
      "no outline level",
      withLine("levels: [Domain, Task, Skill]", "levels: []"),
      "has 0 levels, expected 1 to 4",
    ],
    [
      "five outline levels",
      withLine("levels: [Domain, Task, Skill]", "levels: [A, B, C, D, E]"),
      "has 5 levels, expected 1 to 4",
    ],
    [
      "a level named twice",
      withLine("levels: [Domain, Task, Skill]", "levels: [Domain, Domain]"),
      "outline level 'Domain' is named twice",
    ],
    [
      "a level name with a digit",
      withLine("levels: [Domain, Task, Skill]", "levels: [Domain 1, Task]"),
      "outline level 'Domain 1' must be letters and spaces",
    ],
    [
      "a tile level outside the outline",
      withLine("levels: [Domain, Task, Skill]", "levels: [Domain, Task, Skill]\n  tile_level: 4"),
      "outline.tile_level is 4, expected 1 to 3",
    ],
    [
      "an exam without questions",
      withLine("questions: 20", "questions: 0"),
      "exam.questions must be at least 1",
    ],
    [
      "an exam without time",
      withLine("minutes: 30", "minutes: 0"),
      "exam.minutes must be at least 1",
    ],
    [
      "a pass mark above 100",
      withLine("pass_percent: 70", "pass_percent: 170"),
      "exam.pass_percent must be from 1 to 100",
    ],
    [
      "no bank",
      withLine("banks:\n  - { prefix: Q, file: questions.md, title: Main bank }", "banks: []"),
      "banks needs at least one question bank",
    ],
    [
      "a bank prefix in lower case",
      withLine("prefix: Q,", "prefix: q,"),
      "bank prefix 'q' must be 1 to 8 capital letters or digits",
    ],
    [
      "a bank prefix of an exercise file",
      withLine("prefix: Q,", "prefix: ORD,"),
      "bank prefix 'ORD' is used by an exercise file",
    ],
    [
      "a bank file in a folder",
      withLine("file: questions.md", "file: banks/questions.md"),
      "bank file 'banks/questions.md' must be a Markdown file name",
    ],
    [
      "two banks with one prefix",
      withLine(
        "  - { prefix: Q, file: questions.md, title: Main bank }",
        "  - { prefix: Q, file: questions.md, title: Main bank }\n  - { prefix: Q, file: more.md, title: More }",
      ),
      "bank prefix 'Q' is used twice",
    ],
    [
      "only optional banks",
      withLine("title: Main bank }", "title: Main bank, required: false }"),
      "at least one bank must be required",
    ],
    [
      "a category that is not a slug",
      withLine("id: basics,", "id: The Basics,"),
      "category id 'The Basics' must be lower case",
    ],
    [
      "a category listed twice",
      withLine("id: branching,", "id: basics,"),
      "category 'basics' is listed twice",
    ],
    [
      "a fixed section in the section list",
      plus("  sections: [Overview, References]"),
      "theory section 'References' is added to every file already",
    ],
    [
      "a recheck period that is too short",
      plus("  recheck_days: 3"),
      "theory.recheck_days must be from 7 to 365",
    ],
    [
      "a link rewrite that is not a regular expression",
      plus("checks:", "  link_rewrites:", "    - { from: '(', to: x }"),
      "'(' is not a regular expression",
    ],
  ];

  it.each(cases)("reports %s", (_name, text, expected) => {
    expect(read(text).problems.some((message) => message.includes(expected))).toBe(true);
  });
});

const split = (weights: ReadonlyArray<number>, total: number) =>
  splitByWeight(
    weights.map((weight, index) => ({ id: String(index + 1), weight })),
    total,
  ).map(([, count]) => count);

describe("splitByWeight", () => {
  it("gives the questions left to the largest fractions", () => {
    expect(split([35, 25, 25, 15], 30)).toEqual([11, 8, 7, 4]);
    expect(split([60, 40], 20)).toEqual([12, 8]);
  });

  it("gives an earlier item the extra question on a tie", () => {
    expect(split([1, 1, 1], 10)).toEqual([4, 3, 3]);
    expect(split([50, 50], 5)).toEqual([3, 2]);
  });

  it("always adds up to the total", () => {
    for (const total of [1, 7, 40, 60, 120]) {
      expect(split([35, 25, 20, 12, 8], total).reduce((sum, count) => sum + count, 0)).toBe(total);
    }
  });

  it("returns nothing without items or weights", () => {
    expect(split([], 10)).toEqual([]);
    expect(split([0, 0], 10)).toEqual([]);
  });
});
