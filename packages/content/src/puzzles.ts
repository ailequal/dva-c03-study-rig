/**
 * Ordering puzzles: a prompt and 4 to 8 steps in the correct order, with the
 * answer metadata of the question banks.
 */
import { META_FIELDS, idChecker, readAnswer, readMeta } from "./exercise.ts";
import type { ExerciseContext, ExerciseMeta } from "./exercise.ts";
import { problem } from "./problem.ts";
import type { Problem } from "./problem.ts";
import { splitBlocks } from "./questions.ts";

export const PUZZLE_FIELDS = ["Explanation", ...META_FIELDS] as const;
export const MIN_STEPS = 4;
export const MAX_STEPS = 8;

const STEP = /^(\d+)\. (.+)$/;

export interface Puzzle extends ExerciseMeta {
  readonly id: string;
  readonly line: number;
  /** Markdown. */
  readonly prompt: string;
  /** Inline Markdown, in the correct order. */
  readonly steps: ReadonlyArray<string>;
  readonly explanation: string;
}

/** Parses the puzzle file and checks every rule. */
export const parsePuzzles = (
  text: string,
  context: ExerciseContext,
): { readonly puzzles: ReadonlyArray<Puzzle>; readonly problems: ReadonlyArray<Problem> } => {
  const puzzles: Array<Puzzle> = [];
  const problems: Array<Problem> = [];
  const checkId = idChecker(/^ORD-(\d{3})$/, "ORD-NNN");

  for (const block of splitBlocks(text)) {
    const report = (message: string): void => {
      problems.push(problem(context.path, message, { line: block.line, subject: block.id }));
    };
    if (!checkId(block.id, report)) {
      continue;
    }
    const answer = readAnswer(block.lines, PUZZLE_FIELDS, report);
    if (answer === undefined) {
      continue;
    }

    const { head, values } = answer;
    const firstStep = head.findIndex((line) => STEP.test(line));
    const prompt = (firstStep === -1 ? head : head.slice(0, firstStep)).join("\n").trim();
    const steps: Array<string> = [];
    if (firstStep !== -1) {
      for (const line of head.slice(firstStep)) {
        if (line.trim() === "") {
          continue;
        }
        const step = STEP.exec(line);
        if (step === null) {
          report(`unexpected line after the steps: ${line.slice(0, 60)}`);
          continue;
        }
        if (Number(step[1]) !== steps.length + 1) {
          report(`step ${step[1]} is out of sequence, expected ${steps.length + 1}`);
        }
        steps.push((step[2] ?? "").trim());
      }
    }
    if (prompt === "") {
      report("empty prompt");
    }
    if (steps.length < MIN_STEPS || steps.length > MAX_STEPS) {
      report(`${steps.length} steps, expected ${MIN_STEPS} to ${MAX_STEPS}`);
    }
    if (new Set(steps).size !== steps.length) {
      report("two steps have the same text");
    }

    const meta = readMeta(values, context, report);
    const explanation = values.get("Explanation") ?? "";
    if (explanation === "") {
      report("missing field Explanation");
    }
    if (meta !== undefined) {
      puzzles.push({ id: block.id, line: block.line, prompt, steps, explanation, ...meta });
    }
  }
  return { puzzles, problems };
};
