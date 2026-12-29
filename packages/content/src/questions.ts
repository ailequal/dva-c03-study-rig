/**
 * Question banks. The format is documented in docs/content-formats.md.
 *
 * Every question is a level-2 heading with its ID, a stem, a lettered option
 * list, and a `<details>` block that holds the answer and its metadata as a
 * `- **Field:** value` list.
 */
import { posix } from "node:path";

import type { BankDefinition } from "./certification.ts";
import { isTheoryFile, topicLinkPrefix } from "./layout.ts";
import { NO_OBJECTIVE, isWithin } from "./outline.ts";
import type { OutlineIndex } from "./outline.ts";
import type { Problem } from "./problem.ts";
import { problem } from "./problem.ts";

export const REQUIRED_FIELDS = ["Answer", "Explanation", "Outline", "Topic"] as const;

export const FIELD_ORDER = [
  "Answer",
  "Explanation",
  "Outline",
  "Topic",
  "Reference",
  "Status",
  "Note",
] as const;

export const STATUSES = ["verified", "corrected", "updated", "legacy", "new"] as const;
export type Status = (typeof STATUSES)[number];

/** The status of a question that has no Status field. */
export const DEFAULT_STATUS: Status = "new";

const NOTE_REQUIRED: ReadonlySet<string> = new Set(["corrected", "updated", "legacy"]);
const SELECT_MARKERS: ReadonlyMap<number, string> = new Map([
  [2, "(Select TWO.)"],
  [3, "(Select THREE.)"],
]);
const LETTERS = "ABCDEF";

const HEADING = /^## (\S+)\s*$/;
const OPTION = /^- ([A-F])\. (.+)$/;
const FIELD = /^- \*\*([A-Za-z]+):\*\* (.*)$/;
const LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;
const SELECT_MARKER = /\(Select [A-Z]+\.\)/g;

export interface QuestionLink {
  readonly title: string;
}

export interface Question {
  readonly id: string;
  /** Line of the heading in the bank file. */
  readonly line: number;
  readonly stem: string;
  /** Option letter to option text, in order. */
  readonly options: Readonly<Record<string, string>>;
  /** Correct letters, sorted. */
  readonly answer: ReadonlyArray<string>;
  readonly type: "multiple-choice" | "multiple-response";
  readonly explanation: string;
  /** The ID of an objective of the outline, or `none` for background knowledge. */
  readonly objective: string;
  readonly status: string;
  readonly note: string | null;
  /** The theory file that covers the answer. `path` is relative to the repository root. */
  readonly topic: (QuestionLink & { readonly path: string }) | null;
  /** The documentation page that supports the answer. */
  readonly reference: (QuestionLink & { readonly url: string }) | null;
  /** The prefix of the bank the question is in. */
  readonly bank: string;
}

/** A raw question block: the heading ID, its line number, and the lines below it. */
export interface QuestionBlock {
  readonly id: string;
  readonly line: number;
  readonly lines: ReadonlyArray<string>;
}

/** Splits a bank into one block per level-2 heading outside fenced code blocks. */
export const splitBlocks = (text: string): ReadonlyArray<QuestionBlock> => {
  const blocks: Array<{ id: string; line: number; lines: Array<string> }> = [];
  let inFence = false;
  text.split("\n").forEach((line, index) => {
    if (line.startsWith("```")) {
      inFence = !inFence;
    }
    const heading = inFence ? null : HEADING.exec(line);
    if (heading !== null) {
      blocks.push({ id: heading[1] ?? "", line: index + 1, lines: [] });
    } else {
      blocks.at(-1)?.lines.push(line);
    }
  });
  return blocks;
};

const sameList = (left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean =>
  left.length === right.length && left.every((value, index) => value === right[index]);

const list = (values: ReadonlyArray<string>): string =>
  values.length === 0 ? "none" : values.join(", ");

/**
 * Parses one question block. Returns the question, or `null` when the block has
 * no answer block, and every rule the block breaks as a message.
 */
export const parseBlock = (
  block: QuestionBlock,
  context: {
    readonly bank: string;
    readonly bankPath: string;
    readonly outline: OutlineIndex;
    readonly fileExists: (path: string) => boolean;
  },
): { readonly question: Question | null; readonly problems: ReadonlyArray<string> } => {
  const problems: Array<string> = [];
  const { lines } = block;
  const openAt = lines.indexOf("<details>");
  const closeAt = lines.indexOf("</details>");
  if (openAt === -1 || closeAt === -1) {
    return { question: null, problems: ["no <details> block"] };
  }
  if (lines[openAt + 1] !== "<summary>Answer</summary>") {
    problems.push("the line after <details> is not <summary>Answer</summary>");
  }
  if (lines.slice(closeAt + 1).some((line) => line.trim() !== "")) {
    problems.push("text after </details>");
  }

  // Stem and options: the options are the last list before <details>.
  const head = lines.slice(0, openAt);
  while (head.length > 0 && (head.at(-1) ?? "").trim() === "") {
    head.pop();
  }
  let start = head.length;
  while (start > 0 && OPTION.test(head[start - 1] ?? "")) {
    start -= 1;
  }
  const optionPairs = head.slice(start).map((line) => {
    const rest = line.slice(2);
    const separator = rest.indexOf(". ");
    return [rest.slice(0, separator), rest.slice(separator + 2)] as const;
  });
  const stem = head.slice(0, start).join("\n").trim();
  const options: Record<string, string> = {};
  for (const [letter, text] of optionPairs) {
    options[letter] = text;
  }
  const letters = optionPairs.map(([letter]) => letter);
  if (stem === "") {
    problems.push("empty stem");
  }
  if (optionPairs.length < 2) {
    problems.push("fewer than two options");
  }
  if (!sameList(letters, LETTERS.slice(0, letters.length).split(""))) {
    problems.push(`option letters are ${list(letters)}, expected A onward without gaps`);
  }
  if (new Set(optionPairs.map(([, text]) => text)).size !== optionPairs.length) {
    problems.push("two options have the same text");
  }

  // Fields.
  const fields = new Map<string, string>();
  const seen: Array<string> = [];
  for (const line of lines.slice(openAt + 2, closeAt)) {
    if (line.trim() === "") {
      continue;
    }
    const field = FIELD.exec(line);
    if (field === null) {
      problems.push(`unexpected line in the answer block: ${line.slice(0, 60)}`);
      continue;
    }
    const name = field[1] ?? "";
    if (fields.has(name)) {
      problems.push(`field ${name} appears twice`);
    }
    fields.set(name, (field[2] ?? "").trim());
    seen.push(name);
  }
  for (const name of REQUIRED_FIELDS) {
    if (!fields.get(name)) {
      problems.push(`missing field ${name}`);
    }
  }
  const order: ReadonlyArray<string> = FIELD_ORDER;
  for (const name of seen) {
    if (!order.includes(name)) {
      problems.push(`unknown field ${name}`);
    }
  }
  const known = seen.filter((name) => order.includes(name));
  const sorted = known.toSorted((left, right) => order.indexOf(left) - order.indexOf(right));
  if (!sameList(known, sorted)) {
    problems.push(`fields are out of order: ${list(known)}`);
  }

  const answer = (fields.get("Answer") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
  if (answer.some((letter) => !Object.hasOwn(options, letter))) {
    problems.push(`answer ${list(answer)} names a letter that is not an option`);
  }
  if (!sameList(answer, [...new Set(answer)].toSorted())) {
    problems.push(`answer letters ${list(answer)} are not sorted and unique`);
  }
  if (answer.length > 0 && answer.length >= optionPairs.length) {
    problems.push("every option is marked correct");
  }
  const markers = stem.match(SELECT_MARKER) ?? [];
  const marker = SELECT_MARKERS.get(answer.length);
  const expected = marker === undefined ? [] : [marker];
  if (answer.length > 3) {
    problems.push("more than three correct answers");
  }
  if (!sameList(markers, expected)) {
    problems.push(`stem has ${list(markers)} select marker, the answer needs ${list(expected)}`);
  }

  const objective = fields.get("Outline") ?? "";
  if (
    objective !== "" &&
    objective !== NO_OBJECTIVE &&
    !context.outline.objectiveById.has(objective)
  ) {
    const label = context.outline.outline.levels.at(-1)?.label ?? "item";
    problems.push(
      `Outline '${objective}' is not the ID of a ${label} of the outline, or '${NO_OBJECTIVE}'`,
    );
  }
  const status = fields.get("Status") ?? DEFAULT_STATUS;
  const note = fields.has("Note") ? (fields.get("Note") ?? "") : null;
  if (!(STATUSES as ReadonlyArray<string>).includes(status)) {
    problems.push(`status '${status}' is not one of ${STATUSES.toSorted().join(", ")}`);
  }
  if (NOTE_REQUIRED.has(status) && !note) {
    problems.push(`status ${status} needs a Note`);
  }

  let topic: Question["topic"] = null;
  const topicField = fields.get("Topic") ?? "";
  if (topicField !== "" && topicField !== "none") {
    const link = LINK.exec(topicField);
    if (link === null) {
      problems.push("Topic is not 'none' or one Markdown link");
    } else {
      const target = link[2] ?? "";
      const path = posix.normalize(posix.join(posix.dirname(context.bankPath), target));
      topic = { title: link[1] ?? "", path };
      if (!target.startsWith(topicLinkPrefix) || !isTheoryFile(path) || !context.fileExists(path)) {
        problems.push(`Topic link does not point to a theory file: ${target}`);
      }
    }
  }
  let reference: Question["reference"] = null;
  if (fields.has("Reference")) {
    const link = LINK.exec(fields.get("Reference") ?? "");
    if (link === null || !(link[2] ?? "").startsWith("https://")) {
      problems.push("Reference is not one Markdown link to an https URL");
    } else {
      reference = { title: link[1] ?? "", url: link[2] ?? "" };
    }
  }

  return {
    question: {
      id: block.id,
      line: block.line,
      stem,
      options,
      answer,
      type: answer.length > 1 ? "multiple-response" : "multiple-choice",
      explanation: fields.get("Explanation") ?? "",
      objective,
      status,
      note,
      topic,
      reference,
      bank: context.bank,
    },
    problems,
  };
};

/** Parses a whole bank and checks the IDs. */
export const parseBank = (
  text: string,
  context: {
    readonly bank: BankDefinition;
    readonly outline: OutlineIndex;
    readonly fileExists: (path: string) => boolean;
    /** A bank without questions is not a problem. For a certification still in draft. */
    readonly allowEmpty?: boolean;
  },
): { readonly questions: ReadonlyArray<Question>; readonly problems: ReadonlyArray<Problem> } => {
  const { bank } = context;
  const idPattern = new RegExp(`^${bank.prefix}-(\\d{3})$`);
  const questions: Array<Question> = [];
  const problems: Array<Problem> = [];
  const seen = new Set<string>();
  let previous = 0;
  for (const block of splitBlocks(text)) {
    const report = (message: string): void => {
      problems.push(problem(bank.file, message, { line: block.line, subject: block.id }));
    };
    const id = idPattern.exec(block.id);
    if (id === null) {
      report(`ID does not match ${bank.prefix}-NNN`);
      continue;
    }
    const number = Number(id[1]);
    if (seen.has(block.id)) {
      report("duplicate ID");
    }
    if (number <= previous) {
      report("IDs are not in ascending order");
    }
    seen.add(block.id);
    previous = number;
    const parsed = parseBlock(block, {
      bank: bank.prefix,
      bankPath: bank.file,
      outline: context.outline,
      fileExists: context.fileExists,
    });
    parsed.problems.forEach(report);
    if (parsed.question !== null) {
      questions.push(parsed.question);
    }
  }
  if (questions.length === 0 && !(context.allowEmpty === true && problems.length === 0)) {
    problems.push(problem(bank.file, "no questions found"));
  }
  return { questions, problems };
};

/** True when a question belongs to an item of the outline at any level (`1`, `1.2`), or to `none`. */
export const matchesSelector = (question: Question, selector: string): boolean => {
  if (selector === NO_OBJECTIVE || question.objective === NO_OBJECTIVE) {
    return selector === question.objective;
  }
  return isWithin(question.objective, selector);
};
