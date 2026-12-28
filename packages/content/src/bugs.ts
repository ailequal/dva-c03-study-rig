/**
 * Find the bug: a scenario and one code block with exactly one defective
 * line, with the answer metadata of the other exercises.
 */
import { META_FIELDS, idChecker, readAnswer, readMeta } from "./exercise.ts";
import type { ExerciseContext, ExerciseMeta } from "./exercise.ts";
import { HIGHLIGHT_LANGUAGES } from "./languages.ts";
import type { HighlightLanguage } from "./languages.ts";
import { problem } from "./problem.ts";
import type { Problem } from "./problem.ts";
import { splitBlocks } from "./questions.ts";

export const BUG_FIELDS = ["Line", "Fix", "Explanation", ...META_FIELDS] as const;
export const MIN_LINES = 5;
export const MAX_LINES = 25;

const FENCE = /^```([a-z]*)\s*$/;
const INLINE_CODE = /^`([^`]+)`$/;

export interface Bug extends ExerciseMeta {
  readonly id: string;
  readonly line: number;
  /** Markdown: the scenario. */
  readonly prompt: string;
  /** A language the renderer highlights, or `text` for a block that is not code. */
  readonly language: BugLanguage;
  /** The lines of the code block, without the fences. */
  readonly code: ReadonlyArray<string>;
  /** The defective line, counted from 1 within the code block. */
  readonly defect: number;
  /** The corrected line, as plain text. */
  readonly fix: string;
  readonly explanation: string;
}

/** The language of a block that is not code, such as the steps of a procedure. */
export const PLAIN_LANGUAGE = "text";
export type BugLanguage = HighlightLanguage | typeof PLAIN_LANGUAGE;

const isLanguage = (value: string): value is BugLanguage =>
  value === PLAIN_LANGUAGE || (HIGHLIGHT_LANGUAGES as ReadonlyArray<string>).includes(value);

/** Parses the find-the-bug file and checks every rule. */
export const parseBugs = (
  text: string,
  context: ExerciseContext,
): { readonly bugs: ReadonlyArray<Bug>; readonly problems: ReadonlyArray<Problem> } => {
  const bugs: Array<Bug> = [];
  const problems: Array<Problem> = [];
  const checkId = idChecker(/^BUG-(\d{3})$/, "BUG-NNN");

  for (const block of splitBlocks(text)) {
    const report = (message: string): void => {
      problems.push(problem(context.path, message, { line: block.line, subject: block.id }));
    };
    if (!checkId(block.id, report)) {
      continue;
    }
    const answer = readAnswer(block.lines, BUG_FIELDS, report);
    if (answer === undefined) {
      continue;
    }
    const { head, values } = answer;

    const fences = head.flatMap((line, index) => (line.startsWith("```") ? [index] : []));
    if (fences.length !== 2) {
      report(`${Math.ceil(fences.length / 2)} code blocks, expected exactly one`);
      continue;
    }
    const [open = 0, close = 0] = fences;
    const language = FENCE.exec(head[open] ?? "")?.[1] ?? "";
    if (!isLanguage(language)) {
      report(
        `code block language '${language}' is not '${PLAIN_LANGUAGE}' or one the renderer highlights`,
      );
      continue;
    }
    const prompt = head.slice(0, open).join("\n").trim();
    if (prompt === "") {
      report("empty scenario");
    }
    if (head.slice(close + 1).some((line) => line.trim() !== "")) {
      report("text after the code block");
    }
    const code = head.slice(open + 1, close);
    if (code.length < MIN_LINES || code.length > MAX_LINES) {
      report(`${code.length} code lines, expected ${MIN_LINES} to ${MAX_LINES}`);
    }

    const defect = Number(values.get("Line") ?? "");
    const defective = code[defect - 1];
    if (!Number.isInteger(defect) || defective === undefined) {
      report(`Line must be a number from 1 to ${code.length}`);
    } else if (defective.trim() === "") {
      report(`Line ${defect} is blank`);
    }
    const fix = INLINE_CODE.exec(values.get("Fix") ?? "")?.[1];
    if (fix === undefined) {
      report("Fix is not one inline code span");
    } else if (defective !== undefined && fix.trim() === defective.trim()) {
      report("Fix is the same as the defective line");
    }
    const explanation = values.get("Explanation") ?? "";
    if (explanation === "") {
      report("missing field Explanation");
    }

    const meta = readMeta(values, context, report);
    if (meta !== undefined && fix !== undefined && defective !== undefined) {
      bugs.push({
        id: block.id,
        line: block.line,
        prompt,
        language,
        code,
        defect,
        fix,
        explanation,
        ...meta,
      });
    }
  }
  return { bugs, problems };
};
