/**
 * Matching sets: a prompt and a two-column table of 4 to 6 pairs, with the
 * answer metadata of the question banks.
 */
import { splitRow } from "./cards.ts";
import { META_FIELDS, idChecker, readAnswer, readMeta } from "./exercise.ts";
import type { ExerciseContext, ExerciseMeta } from "./exercise.ts";
import { problem } from "./problem.ts";
import type { Problem } from "./problem.ts";
import { splitBlocks } from "./questions.ts";

export const MATCHING_FIELDS = ["Explanation", ...META_FIELDS] as const;
export const MIN_PAIRS = 4;
export const MAX_PAIRS = 6;
export const MAX_CELL = 90;

const SEPARATOR = /^\|\s*:?-{3,}:?\s*\|\s*:?-{3,}:?\s*\|$/;

export interface MatchingSet extends ExerciseMeta {
  readonly id: string;
  readonly line: number;
  /** Markdown. */
  readonly prompt: string;
  /** The column headings, as inline Markdown. */
  readonly columns: readonly [string, string];
  /** Inline Markdown, the correct pairs in table order. */
  readonly pairs: ReadonlyArray<{ readonly left: string; readonly right: string }>;
  readonly explanation: string;
}

/** The cells of a table row, or undefined when the line is not a row of two cells. */
const cellsOf = (line: string): readonly [string, string] | undefined => {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) {
    return undefined;
  }
  // A pipe in inline code, or after a backslash, is text and not the end of a cell.
  const cells = splitRow(trimmed);
  return cells.length === 2 ? [cells[0] ?? "", cells[1] ?? ""] : undefined;
};

/** Parses the matching file and checks every rule. */
export const parseMatchingSets = (
  text: string,
  context: ExerciseContext,
): { readonly sets: ReadonlyArray<MatchingSet>; readonly problems: ReadonlyArray<Problem> } => {
  const sets: Array<MatchingSet> = [];
  const problems: Array<Problem> = [];
  const checkId = idChecker(/^MAT-(\d{3})$/, "MAT-NNN");

  for (const block of splitBlocks(text)) {
    const report = (message: string): void => {
      problems.push(problem(context.path, message, { line: block.line, subject: block.id }));
    };
    if (!checkId(block.id, report)) {
      continue;
    }
    const answer = readAnswer(block.lines, MATCHING_FIELDS, report);
    if (answer === undefined) {
      continue;
    }
    const { head, values } = answer;
    const tableStart = head.findIndex((line) => line.trim().startsWith("|"));
    const prompt = (tableStart === -1 ? head : head.slice(0, tableStart)).join("\n").trim();
    if (prompt === "") {
      report("empty prompt");
    }
    const afterPrompt =
      tableStart === -1 ? [] : head.slice(tableStart).filter((line) => line.trim() !== "");
    const tableEnd = afterPrompt.findIndex((line) => !line.trim().startsWith("|"));
    if (tableEnd !== -1) {
      report("text after the table");
    }
    const table = tableEnd === -1 ? afterPrompt : afterPrompt.slice(0, tableEnd);
    const heading = cellsOf(table[0] ?? "");
    if (heading === undefined || !SEPARATOR.test((table[1] ?? "").trim())) {
      report("no two-column table with a heading row");
      continue;
    }
    const pairs: Array<{ left: string; right: string }> = [];
    for (const row of table.slice(2)) {
      const cells = cellsOf(row);
      if (cells === undefined) {
        report(`a table row does not have two cells: ${row.slice(0, 60)}`);
        continue;
      }
      const [left, right] = cells;
      if (left === "" || right === "") {
        report("a table row has an empty cell");
      }
      for (const cell of cells) {
        if (cell.length > MAX_CELL) {
          report(`a cell has ${cell.length} characters, at most ${MAX_CELL}`);
        }
      }
      pairs.push({ left, right });
    }
    if (pairs.length < MIN_PAIRS || pairs.length > MAX_PAIRS) {
      report(`${pairs.length} pairs, expected ${MIN_PAIRS} to ${MAX_PAIRS}`);
    }
    if (new Set(pairs.map((pair) => pair.left)).size !== pairs.length) {
      report("two left cells have the same text");
    }
    if (new Set(pairs.map((pair) => pair.right)).size !== pairs.length) {
      report("two right cells have the same text");
    }
    const explanation = values.get("Explanation") ?? "";
    if (explanation === "") {
      report("missing field Explanation");
    }
    const meta = readMeta(values, context, report);
    if (meta !== undefined) {
      sets.push({
        id: block.id,
        line: block.line,
        prompt,
        columns: heading,
        pairs,
        explanation,
        ...meta,
      });
    }
  }
  return { sets, problems };
};
