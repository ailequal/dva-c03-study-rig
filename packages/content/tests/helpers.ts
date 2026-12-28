/** Shared fixtures for the content tests. */
import { parseCertification } from "../src/certification.ts";
import type { Certification } from "../src/certification.ts";
import { layout, topicLinkPrefix } from "../src/layout.ts";
import { indexOutline, parseOutline } from "../src/outline.ts";
import { parseBlock, splitBlocks } from "../src/questions.ts";

export const CERTIFICATION_TEXT = [
  "id: sample-exam",
  "name: Sample Exam",
  "code: SE-01",
  "outline:",
  "  levels: [Domain, Task, Skill]",
  "exam:",
  "  questions: 20",
  "  minutes: 30",
  "  pass_percent: 70",
  "banks:",
  "  - { prefix: Q, file: questions.md, title: Main bank }",
  "theory:",
  "  categories:",
  "    - { id: basics, title: Basics }",
  "    - { id: branching, title: Branching }",
  "",
].join("\n");

/** Parses a certification file that the test expects to be valid. */
export const certificationOf = (text: string): Certification => {
  const parsed = parseCertification(text, { questionsDir: layout.questions });
  if (parsed.certification === undefined || parsed.problems.length > 0) {
    throw new Error(`the fixture is not a valid certification: ${parsed.problems.join("; ")}`);
  }
  return parsed.certification;
};

export const CERTIFICATION = certificationOf(CERTIFICATION_TEXT);

export const OUTLINE_TEXT = [
  "# Exam outline",
  "",
  "## Domain 1: Everyday work (60%)",
  "",
  "### Task 1.1: Record changes",
  "",
  "- **1.1.1** Stage and commit changes.",
  "- **1.1.2** **(new)** Restore files from the index.",
  "",
  "## Domain 2: Collaboration (40%)",
  "",
  "### Task 2.1: Share work",
  "",
  "- **2.1.1** Push and fetch branches.",
  "",
].join("\n");

export const OUTLINE = indexOutline(
  parseOutline(OUTLINE_TEXT, { levels: CERTIFICATION.levels, tileLevel: CERTIFICATION.tileLevel })
    .outline,
);

/** The only bank of the fixture certification. */
export const BANK = CERTIFICATION.banks[0]!;

export const TOPIC_LINK = `[Commits](${topicLinkPrefix}basics/commits.md)`;

export const REFERENCE_URL = "https://git-scm.com/docs/git-commit";

export interface QuestionParts {
  readonly id?: string;
  readonly stem?: string;
  readonly options?: ReadonlyArray<string>;
  /** Lines of the answer block, without the surrounding tags. */
  readonly fields?: ReadonlyArray<string>;
  readonly summary?: string;
  readonly after?: string;
}

export const VALID_FIELDS: ReadonlyArray<string> = [
  "- **Answer:** B",
  "- **Explanation:** Because the second option records the staged changes.",
  "- **Outline:** 1.1.1",
  `- **Topic:** ${TOPIC_LINK}`,
  `- **Reference:** [Page](${REFERENCE_URL})`,
  "- **Status:** new",
];

/** Text of one question block. Every part can be replaced. */
export const questionText = (parts: QuestionParts = {}): string =>
  [
    `## ${parts.id ?? "Q-001"}`,
    "",
    parts.stem ?? "A developer must record staged changes. Which command meets the requirement?",
    "",
    ...(parts.options ?? ["- A. First", "- B. Second", "- C. Third", "- D. Fourth"]),
    "",
    "<details>",
    parts.summary ?? "<summary>Answer</summary>",
    "",
    ...(parts.fields ?? VALID_FIELDS),
    "",
    "</details>",
    ...(parts.after === undefined ? [] : ["", parts.after]),
    "",
  ].join("\n");

/** Replaces one field line, or removes it when `value` is undefined. */
export const withField = (name: string, value: string | undefined): ReadonlyArray<string> =>
  VALID_FIELDS.flatMap((line) =>
    line.startsWith(`- **${name}:**`)
      ? value === undefined
        ? []
        : [`- **${name}:** ${value}`]
      : [line],
  );

export const parse = (
  parts: QuestionParts = {},
  fileExists: (path: string) => boolean = () => true,
) => {
  const block = splitBlocks(questionText(parts))[0];
  if (block === undefined) {
    throw new Error("the fixture has no question block");
  }
  return parseBlock(block, {
    bank: BANK.prefix,
    bankPath: BANK.file,
    outline: OUTLINE,
    fileExists,
  });
};

export { layout };
