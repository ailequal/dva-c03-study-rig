/**
 * The content commands as Effect programs. The CLI wires them to arguments.
 */
import { Clock, Console, Effect, Schema } from "effect";
import { CliError } from "effect/cli";

import { buildCards, countByType } from "./cards.ts";
import { checkMarkdownFile, checkTheoryFile } from "./checks.ts";
import { Formatter } from "./formatter.ts";
import { SHEETS, buildSheet, buildTheoryIndex } from "./generate.ts";
import { generatorCommand, layout } from "./layout.ts";
import { checkReferenceLinks } from "./links.ts";
import {
  existsIn,
  isTheoryFile,
  loadBanks,
  loadBugs,
  loadCertification,
  loadMatchingSets,
  loadOutline,
  loadPaths,
  loadPuzzles,
  loadQuickPickItems,
  loadTheory,
} from "./load.ts";
import type { Problem } from "./problem.ts";
import { formatProblem } from "./problem.ts";
import { matchesSelector, splitBlocks } from "./questions.ts";
import type { QuestionBlock } from "./questions.ts";
import { allQuestions, buildCoverage, formatCategories, formatStats } from "./reports.ts";
import { ContentRepository } from "./repository.ts";
import { recheckOf } from "./theory.ts";
import type { TheoryFile } from "./theory.ts";

/** A check found problems. The problems are already printed. */
export class ProblemsFound extends Schema.TaggedError<ProblemsFound>()("ProblemsFound", {
  count: Schema.Number,
  what: Schema.String,
}) {
  override get [CliError.userMessage](): string {
    return `${this.count} ${this.count === 1 ? "problem" : "problems"} found in ${this.what}`;
  }
}

/** The requested question ID does not exist. */
export class QuestionNotFound extends Schema.TaggedError<QuestionNotFound>()("QuestionNotFound", {
  id: Schema.String,
}) {
  override get [CliError.userMessage](): string {
    return `No question with ID ${this.id}`;
  }
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

/** A count with the name of an outline level, such as `12 Tasks` or `1 Task`. */
const levelCount = (
  count: number,
  level: { readonly label: string; readonly plural: string } | undefined,
): string => `${count} ${(count === 1 ? level?.label : level?.plural) ?? "items"}`;

/** Today as `YYYY-MM-DD` in UTC. */
const today = Effect.map(Clock.currentTimeMillis, (millis) =>
  new Date(millis).toISOString().slice(0, 10),
);

/** The theory files with their recheck schedule, the earliest due first. */
const rechecks = (theory: ReadonlyArray<TheoryFile>, day: string, defaultDays: number) =>
  theory
    .map((file) => ({ file, ...recheckOf(file.meta, day, defaultDays) }))
    .toSorted(
      (left, right) =>
        left.dueOn.localeCompare(right.dueOn) || left.file.key.localeCompare(right.file.key),
    );

const printProblems = (problems: ReadonlyArray<Problem>) =>
  Effect.forEach(problems, (value) => Console.log(formatProblem(value)), { discard: true });

/** The certification and its outline. */
const loadExam = Effect.gen(function* () {
  const certification = yield* loadCertification();
  const outline = yield* loadOutline(certification);
  return { certification, outline };
});

/** The Markdown checks of every file, for a content root that has no certification yet. */
const checkMarkdownOnly = Effect.gen(function* () {
  const repository = yield* ContentRepository;
  const fileExists = existsIn(yield* repository.paths);
  const problems: Array<Problem> = [];
  const files = yield* repository.markdownFiles;
  for (const path of files) {
    problems.push(...checkMarkdownFile(path, yield* repository.read(path), fileExists));
  }
  yield* printProblems(problems);
  yield* Console.log(
    `No certification yet: ${layout.certification} not found. ${plural(files.length, "Markdown file")} checked, ${plural(problems.length, "problem")}`,
  );
  return problems.length;
});

/** Runs the Markdown and theory checks. Returns the number of problems. */
export const checkDocs = Effect.fn("checkDocs")(function* () {
  const repository = yield* ContentRepository;
  const { certification, outline } = yield* loadExam;
  const fileExists = existsIn(yield* repository.paths);
  const problems: Array<Problem> = [];
  const covered = new Set<string>();
  const day = yield* today;
  let theoryFiles = 0;
  for (const path of yield* repository.markdownFiles) {
    const text = yield* repository.read(path);
    problems.push(
      ...checkMarkdownFile(path, text, fileExists, { forbidDashes: certification.forbidDashes }),
    );
    if (isTheoryFile(path)) {
      theoryFiles += 1;
      problems.push(...checkTheoryFile(path, text, { certification, outline }, covered, day));
    }
  }
  const objectiveLevel = outline.outline.levels.at(-1);
  const uncovered = outline.outline.objectives.filter((objective) => !covered.has(objective.id));
  const theory = yield* loadTheory(certification);
  problems.push(...buildCards(theory).problems);
  const studyPaths = yield* loadPaths(theory);
  problems.push(...studyPaths.problems);
  yield* printProblems(problems);
  yield* Effect.forEach(
    uncovered,
    (objective) =>
      Console.log(
        `${layout.outline}: ${objectiveLevel?.label ?? "item"} ${objective.id} is covered by no theory file`,
      ),
    { discard: true },
  );
  const total = problems.length + uncovered.length;
  yield* Console.log(
    `${plural(theoryFiles, "theory file")}, ${plural(studyPaths.paths.length, "study path")}, ${levelCount(outline.outline.objectives.length, objectiveLevel)}, ${plural(total, "problem")}`,
  );
  // A file due for a recheck is a reminder, not a problem: the check still passes.
  const due = rechecks(theory, day, certification.recheckDays).filter((entry) => entry.due);
  if (due.length > 0) {
    yield* Console.log(
      `Reminder: ${plural(due.length, "theory file")} due for a recheck against ${certification.primarySource}. Run just recheck.`,
    );
  }
  return total;
});

/** Runs the checks of the question banks and the exercises. Returns the number of problems. */
export const checkQuestions = Effect.fn("checkQuestions")(function* () {
  const { certification, outline } = yield* loadExam;
  const loaded = yield* loadBanks(certification, outline);
  const puzzles = yield* loadPuzzles(certification, outline);
  const bugs = yield* loadBugs(certification, outline);
  const quickPick = yield* loadQuickPickItems(certification, outline);
  const matching = yield* loadMatchingSets(certification, outline);
  const problems = [
    ...loaded.problems,
    ...puzzles.problems,
    ...bugs.problems,
    ...quickPick.problems,
    ...matching.problems,
  ];
  yield* printProblems(problems);
  const count = allQuestions(loaded.banks).length;
  yield* Console.log(
    `${plural(count, "question")} in ${plural(loaded.banks.length, "bank")}, ${plural(puzzles.puzzles.length, "ordering puzzle")}, ${plural(bugs.bugs.length, "find-the-bug snippet")}, ${plural(quickPick.items.length, "quick pick item")}, ${plural(matching.sets.length, "matching set")}, ${plural(problems.length, "problem")}`,
  );
  return problems.length;
});

/** Fails with `ProblemsFound` when a check reported problems. */
const failOnProblems = (what: string) => (count: number) =>
  count === 0 ? Effect.void : Effect.fail(new ProblemsFound({ count, what }));

/** Without a certification, the docs check still checks the Markdown files. */
const checkDocsOrMarkdown = checkDocs().pipe(
  Effect.catchTag("CertificationMissing", () => checkMarkdownOnly),
);

/** Without a certification there are no questions to check. */
const checkQuestionsIfAny = checkQuestions().pipe(
  Effect.catchTag("CertificationMissing", () => Effect.succeed(0)),
);

export const checkDocsCommand = Effect.flatMap(checkDocsOrMarkdown, failOnProblems("the docs"));
export const checkQuestionsCommand = Effect.flatMap(
  checkQuestionsIfAny,
  failOnProblems("the question banks"),
);
export const checkAllCommand = Effect.gen(function* () {
  const docs = yield* checkDocsOrMarkdown;
  const questions = yield* checkQuestionsIfAny;
  yield* failOnProblems("the content")(docs + questions);
});

/** Loads the banks and fails when they have problems, so reports never use broken data. */
const loadCheckedBanks = Effect.gen(function* () {
  const { certification, outline } = yield* loadExam;
  const loaded = yield* loadBanks(certification, outline);
  if (loaded.problems.length > 0) {
    return yield* new ProblemsFound({
      count: loaded.problems.length,
      what: "the question banks. Run the questions check for details",
    });
  }
  return { certification, outline, banks: loaded.banks };
});

/** Regenerates the cheatsheets and the theory index. */
export const buildDocs = Effect.gen(function* () {
  const repository = yield* ContentRepository;
  const formatter = yield* Formatter;
  const { certification, outline } = yield* loadExam;
  const files = yield* loadTheory(certification);
  const written: Array<string> = [];
  for (const sheet of SHEETS) {
    const path = `${layout.cheatsheets}/${sheet.file}`;
    const text = buildSheet(sheet, files, {
      categories: certification.categories,
      theoryDir: layout.theory,
      cheatsheetsDir: layout.cheatsheets,
      generator: generatorCommand,
    });
    if (yield* repository.write(path, yield* formatter.format(path, text))) {
      written.push(path);
    }
  }
  const index = buildTheoryIndex(yield* repository.read(layout.theoryIndex), files, {
    certification,
    objectiveLevel: outline.outline.levels.at(-1) ?? { label: "Objective", plural: "Objectives" },
  });
  if (index._tag === "NoMarkers") {
    yield* Console.error(`${layout.theoryIndex}: index markers not found, index skipped`);
  } else if (
    yield* repository.write(
      layout.theoryIndex,
      yield* formatter.format(layout.theoryIndex, index.text),
    )
  ) {
    written.push(layout.theoryIndex);
  }
  yield* Console.log(
    `${plural(files.length, "theory file")} processed, ${plural(written.length, "file")} changed`,
  );
});

/** Regenerates the coverage report of the question banks. */
export const buildCoverageFile = Effect.gen(function* () {
  const repository = yield* ContentRepository;
  const formatter = yield* Formatter;
  const { outline, banks } = yield* loadCheckedBanks;
  const coverage = buildCoverage(outline.outline, banks, `${generatorCommand} -- coverage`);
  const changed = yield* repository.write(
    layout.coverage,
    yield* formatter.format(layout.coverage, coverage.text),
  );
  yield* Console.log(
    `${layout.coverage} ${changed ? "written" : "unchanged"}, ${levelCount(coverage.objectivesWithoutQuestion.length, outline.outline.levels.at(-1))} without a question`,
  );
});

export const buildAll = Effect.andThen(buildDocs, buildCoverageFile);

export const stats = Effect.gen(function* () {
  const { outline, banks } = yield* loadCheckedBanks;
  yield* Console.log(formatStats(outline.outline, banks));
});

export const categories = Effect.gen(function* () {
  const { outline, banks } = yield* loadCheckedBanks;
  yield* Console.log(formatCategories(outline.outline, banks));
});

export const ids = Effect.fn("ids")(function* (selectors: ReadonlyArray<string>) {
  const { banks } = yield* loadCheckedBanks;
  const matching = allQuestions(banks).filter((question) =>
    selectors.some((selector) => matchesSelector(question, selector)),
  );
  yield* Effect.forEach(matching, (question) => Console.log(question.id), { discard: true });
});

export const exportJson = Effect.gen(function* () {
  const { banks } = yield* loadCheckedBanks;
  yield* Console.log(JSON.stringify(allQuestions(banks), null, 2));
});

export const show = Effect.fn("show")(function* (id: string) {
  const repository = yield* ContentRepository;
  const certification = yield* loadCertification();
  const paths = yield* repository.paths;
  let found: QuestionBlock | undefined;
  for (const bank of certification.banks) {
    if (found === undefined && paths.has(bank.file)) {
      found = splitBlocks(yield* repository.read(bank.file)).find((entry) => entry.id === id);
    }
  }
  if (found === undefined) {
    return yield* new QuestionNotFound({ id });
  }
  return yield* Console.log([`## ${found.id}`, ...found.lines].join("\n").trimEnd());
});

/** Prints the flashcard counts and every skipped row. Fails on duplicate card IDs. */
export const cards = Effect.gen(function* () {
  const certification = yield* loadCertification();
  const set = buildCards(yield* loadTheory(certification));
  yield* Effect.forEach(
    set.skipped,
    (entry) => Console.log(`${entry.path}: ${entry.type} skipped (${entry.reason}): ${entry.text}`),
    { discard: true },
  );
  yield* printProblems(set.problems);
  const counts = countByType(set.cards);
  yield* Console.log(
    `${plural(set.cards.length, "card")}: ${counts.trap} trap, ${counts.fact} fact, ${counts.comparison} comparison. ${plural(set.skipped.length, "row")} skipped`,
  );
  yield* failOnProblems("the flashcards")(set.problems.length);
});

export const links = Effect.gen(function* () {
  const { certification, banks, outline } = yield* loadCheckedBanks;
  const { puzzles } = yield* loadPuzzles(certification, outline);
  const { bugs } = yield* loadBugs(certification, outline);
  const { items } = yield* loadQuickPickItems(certification, outline);
  const { sets } = yield* loadMatchingSets(certification, outline);
  const result = yield* checkReferenceLinks(
    [...allQuestions(banks), ...puzzles, ...bugs, ...items, ...sets],
    certification.linkRewrites,
  );
  yield* Effect.forEach(
    result.dead,
    (dead) => Console.log(`${dead.status} ${dead.url} (${dead.questions.join(", ")})`),
    { discard: true },
  );
  yield* Console.log(
    `${plural(result.checked, "reference URL")} checked, ${result.dead.length} not reachable`,
  );
  yield* failOnProblems("the reference links")(result.dead.length);
});

/** Lists every theory file by the date it is due for a recheck against the primary source. */
export const recheck = Effect.gen(function* () {
  const certification = yield* loadCertification();
  const day = yield* today;
  const entries = rechecks(yield* loadTheory(certification), day, certification.recheckDays);
  for (const entry of entries) {
    const status = entry.due ? "DUE" : `due ${entry.dueOn}`;
    yield* Console.log(
      `${status.padEnd(14)} ${entry.file.path} (checked ${entry.checkedOn}, every ${entry.every} days)`,
    );
  }
  const due = entries.filter((entry) => entry.due).length;
  yield* Console.log(
    due === 0
      ? `${plural(entries.length, "theory file")}, none due for a recheck.`
      : `${plural(entries.length, "theory file")}, ${due} due for a recheck. Check each fact against ${certification.primarySource}, then set last_verified to the day of the check.`,
  );
});
