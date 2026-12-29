import { describe, expect, it } from "vitest";

import { layout, topicLinkPrefix } from "../src/layout.ts";
import { matchesSelector, parseBank, splitBlocks } from "../src/questions.ts";
import {
  BANK,
  OUTLINE,
  REFERENCE_URL,
  VALID_FIELDS,
  parse,
  questionText,
  withField,
} from "./helpers.ts";

const problemsOf = (parts: Parameters<typeof parse>[0], fileExists?: (path: string) => boolean) =>
  parse(parts, fileExists).problems;

describe("splitBlocks", () => {
  it("starts a block at every level-2 heading with its line number", () => {
    const blocks = splitBlocks(`# Bank\n\n${questionText()}${questionText({ id: "Q-002" })}`);
    expect(blocks.map((block) => [block.id, block.line])).toEqual([
      ["Q-001", 3],
      ["Q-002", 23],
    ]);
  });

  it("ignores headings inside fenced code blocks", () => {
    const text = questionText({
      stem: "Read this:\n\n```markdown\n## Not a question\n```\n\nWhat is it?",
    });
    expect(splitBlocks(text).map((block) => block.id)).toEqual(["Q-001"]);
  });
});

describe("parseBlock", () => {
  it("parses a valid question without problems", () => {
    const { question, problems } = parse();
    expect(problems).toEqual([]);
    expect(question).toMatchObject({
      id: "Q-001",
      line: 1,
      options: { A: "First", B: "Second", C: "Third", D: "Fourth" },
      answer: ["B"],
      type: "multiple-choice",
      objective: "1.1.1",
      status: "new",
      note: null,
      topic: { title: "Commits", path: `${layout.theory}/basics/commits.md` },
      reference: { title: "Page", url: REFERENCE_URL },
      bank: "Q",
    });
  });

  it("parses a multiple-response question", () => {
    const { question, problems } = parse({
      stem: "Which two options apply? (Select TWO.)",
      options: ["- A. One", "- B. Two", "- C. Three", "- D. Four", "- E. Five"],
      fields: withField("Answer", "A, D"),
    });
    expect(problems).toEqual([]);
    expect(question?.answer).toEqual(["A", "D"]);
    expect(question?.type).toBe("multiple-response");
  });

  it("accepts background questions with the outline none", () => {
    const { question, problems } = parse({ fields: withField("Outline", "none") });
    expect(problems).toEqual([]);
    expect(question?.objective).toBe("none");
  });

  it("gives a question without a Status field the status new", () => {
    const { question, problems } = parse({ fields: withField("Status", undefined) });
    expect(problems).toEqual([]);
    expect(question?.status).toBe("new");
  });

  it("reports a missing answer block", () => {
    const text = "## Q-001\n\nStem?\n\n- A. One\n- B. Two\n";
    const result = parseBank(text, { bank: BANK, outline: OUTLINE, fileExists: () => true });
    expect(result.questions).toEqual([]);
    expect(result.problems.map((p) => p.message)).toEqual([
      "no <details> block",
      "no questions found",
    ]);
  });

  const cases: ReadonlyArray<readonly [string, Parameters<typeof parse>[0], string]> = [
    [
      "a wrong summary line",
      { summary: "<summary>Solution</summary>" },
      "the line after <details> is not <summary>Answer</summary>",
    ],
    ["text after the answer block", { after: "Stray text." }, "text after </details>"],
    ["an empty stem", { stem: "" }, "empty stem"],
    [
      "a single option",
      { options: ["- A. Only"], fields: withField("Answer", "A") },
      "fewer than two options",
    ],
    [
      "a gap in the option letters",
      { options: ["- A. One", "- B. Two", "- D. Four"] },
      "option letters are A, B, D, expected A onward without gaps",
    ],
    [
      "two options with the same text",
      { options: ["- A. Same", "- B. Same", "- C. Other"] },
      "two options have the same text",
    ],
    [
      "an unexpected line in the answer block",
      { fields: [...VALID_FIELDS, "Some prose."] },
      "unexpected line in the answer block: Some prose.",
    ],
    [
      "a field that appears twice",
      { fields: [...VALID_FIELDS, "- **Status:** new"] },
      "field Status appears twice",
    ],
    [
      "a missing required field",
      { fields: withField("Explanation", undefined) },
      "missing field Explanation",
    ],
    [
      "an empty required field",
      { fields: withField("Explanation", "") },
      "missing field Explanation",
    ],
    [
      "an unknown field",
      { fields: [...VALID_FIELDS, "- **Difficulty:** hard"] },
      "unknown field Difficulty",
    ],
    [
      "fields out of order",
      { fields: [VALID_FIELDS[1]!, VALID_FIELDS[0]!, ...VALID_FIELDS.slice(2)] },
      "fields are out of order",
    ],
    [
      "an answer that is not an option",
      { fields: withField("Answer", "F") },
      "names a letter that is not an option",
    ],
    [
      "unsorted answer letters",
      { stem: "Pick two. (Select TWO.)", fields: withField("Answer", "C, A") },
      "are not sorted and unique",
    ],
    [
      "every option correct",
      {
        stem: "Pick. (Select TWO.)",
        options: ["- A. One", "- B. Two"],
        fields: withField("Answer", "A, B"),
      },
      "every option is marked correct",
    ],
    [
      "more than three answers",
      {
        options: ["- A. 1", "- B. 2", "- C. 3", "- D. 4", "- E. 5"],
        fields: withField("Answer", "A, B, C, D"),
      },
      "more than three correct answers",
    ],
    [
      "a missing select marker",
      { fields: withField("Answer", "A, B") },
      "the answer needs (Select TWO.)",
    ],
    [
      "a select marker on a single answer",
      { stem: "Pick. (Select TWO.)" },
      "the answer needs none",
    ],
    [
      "an unknown outline item",
      { fields: withField("Outline", "9.9.9") },
      "Outline '9.9.9' is not the ID of a Skill of the outline, or 'none'",
    ],
    [
      "an outline item above the last level",
      { fields: withField("Outline", "1.1") },
      "Outline '1.1' is not the ID of a Skill of the outline, or 'none'",
    ],
    [
      "a missing outline item",
      { fields: withField("Outline", undefined) },
      "missing field Outline",
    ],
    ["an unknown status", { fields: withField("Status", "draft") }, "status 'draft' is not one of"],
    [
      "a status that needs a note",
      { fields: withField("Status", "corrected") },
      "status corrected needs a Note",
    ],
    [
      "a topic that is not a link",
      { fields: withField("Topic", "Commits") },
      "Topic is not 'none' or one Markdown link",
    ],
    [
      "a topic outside the theory folder",
      { fields: withField("Topic", "[README](../README.md)") },
      "Topic link does not point to a theory file: ../README.md",
    ],
    [
      "a reference that is not https",
      { fields: withField("Reference", "[Page](http://example.com)") },
      "Reference is not one Markdown link to an https URL",
    ],
  ];

  it.each(cases)("reports %s", (_name, parts, expected) => {
    expect(problemsOf(parts).some((message) => message.includes(expected))).toBe(true);
  });

  it("reports a topic link to a page of the theory folder that is not a theory file", () => {
    const fields = withField("Topic", `[Index](${topicLinkPrefix}README.md)`);
    expect(problemsOf({ fields }, () => true)).toContain(
      `Topic link does not point to a theory file: ${topicLinkPrefix}README.md`,
    );
  });

  it("reports a topic link to a file that does not exist", () => {
    expect(problemsOf({}, () => false)).toContain(
      `Topic link does not point to a theory file: ${topicLinkPrefix}basics/commits.md`,
    );
  });

  it("keeps a note of a corrected question", () => {
    const fields = [...withField("Status", "corrected"), "- **Note:** The key was wrong."];
    const { question, problems } = parse({ fields });
    expect(problems).toEqual([]);
    expect(question?.note).toBe("The key was wrong.");
  });
});

const bank = (text: string) =>
  parseBank(text, { bank: BANK, outline: OUTLINE, fileExists: () => true });
const messages = (text: string) => bank(text).problems.map((p) => p.message);

describe("parseBank", () => {
  it("parses every question of a valid bank", () => {
    const result = bank(questionText() + questionText({ id: "Q-002" }));
    expect(result.problems).toEqual([]);
    expect(result.questions.map((question) => question.id)).toEqual(["Q-001", "Q-002"]);
  });

  it("reports an ID with the wrong prefix or width", () => {
    expect(messages(questionText({ id: "X-001" }))).toContain("ID does not match Q-NNN");
    expect(messages(questionText({ id: "Q-1" }))).toContain("ID does not match Q-NNN");
  });

  it("reports duplicate and unordered IDs", () => {
    expect(messages(questionText() + questionText())).toEqual(
      expect.arrayContaining(["duplicate ID", "IDs are not in ascending order"]),
    );
    expect(messages(questionText({ id: "Q-005" }) + questionText({ id: "Q-002" }))).toContain(
      "IDs are not in ascending order",
    );
  });

  it("reports a bank without questions", () => {
    expect(messages("# Empty bank\n")).toEqual(["no questions found"]);
  });

  it("locates a problem by file, line, and question ID", () => {
    const [found] = bank(questionText({ stem: "" })).problems;
    expect(found).toMatchObject({
      file: BANK.file,
      line: 1,
      subject: "Q-001",
      message: "empty stem",
    });
  });
});

describe("matchesSelector", () => {
  const { question } = parse();
  const q = question!;
  it.each([
    ["1", true],
    ["1.1", true],
    ["1.1.1", true],
    ["1.1.10", false],
    ["2", false],
    ["none", false],
  ])("selector %s matches objective 1.1.1: %s", (selector, expected) => {
    expect(matchesSelector(q, selector)).toBe(expected);
  });

  it("matches background questions only with none", () => {
    const background = { ...q, objective: "none" };
    expect(matchesSelector(background, "none")).toBe(true);
    expect(matchesSelector(background, "1")).toBe(false);
  });
});
