/**
 * Quick pick items: a one-line requirement and 3 or 4 similar options, for the
 * timed rounds, with the answer metadata of the other exercises.
 */
import { META_FIELDS, idChecker, readAnswer, readMeta } from "./exercise.ts";
import type { ExerciseContext, ExerciseMeta } from "./exercise.ts";
import { problem } from "./problem.ts";
import type { Problem } from "./problem.ts";
import { splitBlocks } from "./questions.ts";

export const QUICK_PICK_FIELDS = ["Answer", "Why", ...META_FIELDS] as const;
export const MAX_REQUIREMENT = 160;
export const MAX_OPTION = 80;

const OPTION = /^- ([A-D])\. (.+)$/;
const LETTERS = ["A", "B", "C", "D"] as const;

export interface QuickPickItem extends ExerciseMeta {
  readonly id: string;
  readonly line: number;
  /** Inline Markdown, one sentence. */
  readonly requirement: string;
  /** Inline Markdown, in letter order. */
  readonly options: ReadonlyArray<{ readonly letter: string; readonly text: string }>;
  readonly answer: string;
  /** Markdown, one or two sentences. */
  readonly why: string;
}

/** Parses the quick pick file and checks every rule. */
export const parseQuickPickItems = (
  text: string,
  context: ExerciseContext,
): { readonly items: ReadonlyArray<QuickPickItem>; readonly problems: ReadonlyArray<Problem> } => {
  const items: Array<QuickPickItem> = [];
  const problems: Array<Problem> = [];
  const checkId = idChecker(/^QP-(\d{3})$/, "QP-NNN");

  for (const block of splitBlocks(text)) {
    const report = (message: string): void => {
      problems.push(problem(context.path, message, { line: block.line, subject: block.id }));
    };
    if (!checkId(block.id, report)) {
      continue;
    }
    const answerBlock = readAnswer(block.lines, QUICK_PICK_FIELDS, report);
    if (answerBlock === undefined) {
      continue;
    }
    const { head, values } = answerBlock;
    const firstOption = head.findIndex((line) => OPTION.test(line));
    const requirement = (firstOption === -1 ? head : head.slice(0, firstOption))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (requirement === "") {
      report("empty requirement");
    } else if (requirement.length > MAX_REQUIREMENT) {
      report(`requirement has ${requirement.length} characters, at most ${MAX_REQUIREMENT}`);
    }

    const options: Array<{ letter: string; text: string }> = [];
    for (const line of firstOption === -1 ? [] : head.slice(firstOption)) {
      if (line.trim() === "") {
        continue;
      }
      const option = OPTION.exec(line);
      if (option === null) {
        report(`unexpected line after the options: ${line.slice(0, 60)}`);
        continue;
      }
      const letter = option[1] ?? "";
      const optionText = (option[2] ?? "").trim();
      if (letter !== LETTERS[options.length]) {
        report(`option ${letter} is out of order, expected ${LETTERS[options.length] ?? "none"}`);
      }
      if (optionText.length > MAX_OPTION) {
        report(`option ${letter} has ${optionText.length} characters, at most ${MAX_OPTION}`);
      }
      options.push({ letter, text: optionText });
    }
    if (options.length < 3 || options.length > 4) {
      report(`${options.length} options, expected 3 or 4`);
    }
    if (new Set(options.map((option) => option.text)).size !== options.length) {
      report("two options have the same text");
    }

    const answer = values.get("Answer") ?? "";
    if (!options.some((option) => option.letter === answer)) {
      report(`Answer '${answer}' is not one of the option letters`);
    }
    const why = values.get("Why") ?? "";
    if (why === "") {
      report("missing field Why");
    }

    const meta = readMeta(values, context, report);
    if (meta !== undefined) {
      items.push({ id: block.id, line: block.line, requirement, options, answer, why, ...meta });
    }
  }
  return { items, problems };
};
