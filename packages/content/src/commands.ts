/**
 * The content commands as Effect programs. The CLI wires them to arguments.
 */
import { Clock, Console, Effect, FileSystem, Option, Path, Schema } from "effect";
import { CliError } from "effect/cli";

import { buildCards, countByType } from "./cards.ts";
import { parseCertification } from "./certification.ts";
import { checkMarkdownFile, checkTheoryFile } from "./checks.ts";
import { Formatter } from "./formatter.ts";
import {
  GENERATED_MARK,
  SHEETS,
  buildOutlinePath,
  buildSheet,
  buildTheoryIndex,
} from "./generate.ts";
import { generatorCommand, layout } from "./layout.ts";
import { checkReferenceLinks } from "./links.ts";
import {
  CertificationError,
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
import { ContentReadError, ContentRepository, repositoryRoot } from "./repository.ts";
import {
  BANK_TEMPLATE,
  STARTING_FILES,
  TOPIC_TEMPLATE,
  addBank,
  bankText,
  parseTopicKey,
  titleFromSlug,
  topicText,
} from "./scaffold.ts";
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

/** A scaffolding command cannot create what was asked. */
export class ScaffoldError extends Schema.TaggedError<ScaffoldError>()("ScaffoldError", {
  reason: Schema.String,
}) {
  override get [CliError.userMessage](): string {
    return this.reason;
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
export const checkDocs = Effect.fn("checkDocs")(function* (alsoCounted = 0) {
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
  const itemLabel = objectiveLevel?.label ?? "item";
  // In a draft, an item without theory is work still to do, not a problem.
  const missing = certification.draft ? [] : uncovered;
  yield* Effect.forEach(
    missing,
    (objective) =>
      Console.log(`${layout.outline}: ${itemLabel} ${objective.id} is covered by no theory file`),
    { discard: true },
  );
  // `alsoCounted` problems were printed by the caller: generated files that are out of date.
  const total = problems.length + missing.length + alsoCounted;
  yield* Console.log(
    `${plural(theoryFiles, "theory file")}, ${plural(studyPaths.paths.length, "study path")}, ${levelCount(outline.outline.objectives.length, objectiveLevel)}, ${plural(total, "problem")}`,
  );
  if (certification.draft && uncovered.length > 0) {
    yield* Console.log(
      `Draft: ${levelCount(uncovered.length, objectiveLevel)} of ${outline.outline.objectives.length} without a theory file yet (${uncovered.map((objective) => objective.id).join(", ")}). Set draft to false in ${layout.certification} when the content is complete.`,
    );
  }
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
export const checkQuestions = Effect.fn("checkQuestions")(function* (alsoCounted = 0) {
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
    `${plural(count, "question")} in ${plural(loaded.banks.length, "bank")}, ${plural(puzzles.puzzles.length, "ordering puzzle")}, ${plural(bugs.bugs.length, "find-the-bug snippet")}, ${plural(quickPick.items.length, "quick pick item")}, ${plural(matching.sets.length, "matching set")}, ${plural(problems.length + alsoCounted, "problem")}`,
  );
  return problems.length + alsoCounted;
});

/** Fails with `ProblemsFound` when a check reported problems. */
const failOnProblems = (what: string) => (count: number) =>
  count === 0 ? Effect.void : Effect.fail(new ProblemsFound({ count, what }));

/** Without a certification, the docs check still checks the Markdown files. */
const checkDocsOrMarkdown = (alsoCounted: number) =>
  checkDocs(alsoCounted).pipe(Effect.catchTag("CertificationMissing", () => checkMarkdownOnly));

/** Without a certification there are no questions to check. */
const checkQuestionsIfAny = (alsoCounted: number) =>
  checkQuestions(alsoCounted).pipe(
    Effect.catchTag("CertificationMissing", () => Effect.succeed(0)),
  );

/** The questions check alone says why it has nothing to do. */
const checkQuestionsOrSay = (alsoCounted: number) =>
  checkQuestions(alsoCounted).pipe(
    Effect.catchTag("CertificationMissing", (error) =>
      Effect.as(
        Console.log(`No certification yet: ${error.path} not found. No question to check.`),
        0,
      ),
    ),
  );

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

/** A generated file as it must be on disk: its path and its formatted text. */
interface GeneratedFile {
  readonly path: string;
  readonly text: string;
}

/**
 * The files that are generated from the theory files: the cheatsheets, the
 * theory index, and the path in outline order, unless the author wrote that
 * path by hand.
 */
const generatedDocs = Effect.gen(function* () {
  const repository = yield* ContentRepository;
  const formatter = yield* Formatter;
  const { certification, outline } = yield* loadExam;
  const files = yield* loadTheory(certification);
  const generated: Array<GeneratedFile> = [];
  for (const sheet of SHEETS) {
    const path = `${layout.cheatsheets}/${sheet.file}`;
    const text = buildSheet(sheet, files, {
      categories: certification.categories,
      theoryDir: layout.theory,
      cheatsheetsDir: layout.cheatsheets,
      generator: generatorCommand,
    });
    generated.push({ path, text: yield* formatter.format(path, text) });
  }
  const index = buildTheoryIndex(yield* repository.read(layout.theoryIndex), files, {
    certification,
    objectiveLevel: outline.outline.levels.at(-1) ?? { label: "Objective", plural: "Objectives" },
  });
  if (index._tag === "Built") {
    generated.push({
      path: layout.theoryIndex,
      text: yield* formatter.format(layout.theoryIndex, index.text),
    });
  }
  // The path in outline order is generated too, unless the author wrote that file by hand.
  const paths = yield* repository.paths;
  const ownPath =
    paths.has(layout.outlinePath) &&
    !(yield* repository.read(layout.outlinePath)).includes(GENERATED_MARK);
  const outlinePath = ownPath
    ? undefined
    : buildOutlinePath(outline.outline, files, {
        theoryDir: layout.theory,
        pathsDir: layout.paths,
        outlineFile: layout.outline,
        generator: generatorCommand,
      });
  if (outlinePath !== undefined) {
    generated.push({
      path: layout.outlinePath,
      text: yield* formatter.format(layout.outlinePath, outlinePath),
    });
  }
  return { theoryFiles: files.length, generated, indexHasMarkers: index._tag === "Built" };
});

/** The coverage report of the question banks, as it must be on disk. */
const generatedCoverage = Effect.gen(function* () {
  const formatter = yield* Formatter;
  const { outline, banks } = yield* loadCheckedBanks;
  const coverage = buildCoverage(outline.outline, banks, generatorCommand);
  const file: GeneratedFile = {
    path: layout.coverage,
    text: yield* formatter.format(layout.coverage, coverage.text),
  };
  return {
    file,
    without: coverage.objectivesWithoutQuestion.length,
    level: outline.outline.levels.at(-1),
  };
});

/** Regenerates the cheatsheets, the theory index, and the path in outline order. */
export const buildDocs = Effect.gen(function* () {
  const repository = yield* ContentRepository;
  const { theoryFiles, generated, indexHasMarkers } = yield* generatedDocs;
  if (!indexHasMarkers) {
    yield* Console.error(`${layout.theoryIndex}: index markers not found, index skipped`);
  }
  let written = 0;
  for (const file of generated) {
    if (yield* repository.write(file.path, file.text)) {
      written += 1;
    }
  }
  yield* Console.log(
    `${plural(theoryFiles, "theory file")} processed, ${plural(written, "file")} changed`,
  );
});

/** Regenerates the coverage report of the question banks. */
export const buildCoverageFile = Effect.gen(function* () {
  const repository = yield* ContentRepository;
  const { file, without, level } = yield* generatedCoverage;
  const changed = yield* repository.write(file.path, file.text);
  yield* Console.log(
    `${file.path} ${changed ? "written" : "unchanged"}, ${levelCount(without, level)} without a question`,
  );
});

/**
 * Reports every generated file that differs from what the content gives now,
 * and returns their number. A file that was never built is reported only when
 * `whenMissing` is true.
 */
const reportStale = (generated: ReadonlyArray<GeneratedFile>, whenMissing: boolean) =>
  Effect.gen(function* () {
    const repository = yield* ContentRepository;
    const paths = yield* repository.paths;
    let stale = 0;
    for (const file of generated) {
      const exists = paths.has(file.path);
      if (exists ? (yield* repository.read(file.path)) !== file.text : whenMissing) {
        stale += 1;
        yield* Console.log(`${file.path}: out of date, run just content-build`);
      }
    }
    return stale;
  });

/** The generated files of the theory that are out of date. Nothing without a certification. */
const staleDocs = generatedDocs.pipe(
  // Before the first theory file there is nothing to build, so a missing file is not reported.
  Effect.flatMap(({ generated, theoryFiles }) => reportStale(generated, theoryFiles > 0)),
  Effect.catchTag("CertificationMissing", () => Effect.succeed(0)),
);

/** The coverage report when it is out of date. Banks with problems are reported by their own check. */
const staleCoverage = generatedCoverage.pipe(
  Effect.flatMap(({ file }) => reportStale([file], false)),
  Effect.catchTags({
    CertificationMissing: () => Effect.succeed(0),
    ProblemsFound: () => Effect.succeed(0),
  }),
);

// A generated file that is out of date is printed first, and counted in the line that ends each check.
export const checkDocsCommand = Effect.gen(function* () {
  const problems = yield* checkDocsOrMarkdown(yield* staleDocs);
  yield* failOnProblems("the docs")(problems);
});
export const checkQuestionsCommand = Effect.gen(function* () {
  const problems = yield* checkQuestionsOrSay(yield* staleCoverage);
  yield* failOnProblems("the question banks")(problems);
});
export const checkAllCommand = Effect.gen(function* () {
  const docs = yield* checkDocsOrMarkdown(yield* staleDocs);
  const questions = yield* checkQuestionsIfAny(yield* staleCoverage);
  yield* failOnProblems("the content")(docs + questions);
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
  if (matching.length === 0) {
    yield* Console.error(
      `No question under ${selectors.join(", ")}. 'just categories' lists the IDs of the outline.`,
    );
  }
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

/** Reads a file of the templates folder, which is in the repository root. */
const readTemplate = (name: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    return yield* fs
      .readFileString(path.join(repositoryRoot, layout.templates, name))
      .pipe(
        Effect.mapError(
          (error) =>
            new ContentReadError({ path: `${layout.templates}/${name}`, reason: error.message }),
        ),
      );
  });

/** Writes a new file, formatted like every other file of the repository. */
const createFile = (path: string, text: string) =>
  Effect.gen(function* () {
    const repository = yield* ContentRepository;
    const formatter = yield* Formatter;
    yield* repository.write(path, yield* formatter.format(path, text));
    yield* Console.log(`created ${path}`);
  });

/**
 * Creates the starting files of a kit that are missing: the certification
 * file, the outline, the pages for the author to fill in, and the file of
 * every required question bank. It never changes a file that exists, so it is
 * safe to run again, for example after a new bank was added by hand.
 */
export const init = Effect.gen(function* () {
  const repository = yield* ContentRepository;
  const existing = yield* repository.paths;
  let created = 0;
  let kept = 0;
  for (const path of STARTING_FILES) {
    if (existing.has(path)) {
      kept += 1;
    } else {
      yield* createFile(path, yield* readTemplate(path));
      created += 1;
    }
  }
  // The certification is read from the file, which this run may have created.
  const parsed = parseCertification(yield* repository.read(layout.certification), {
    questionsDir: layout.questions,
  });
  if (parsed.certification === undefined || parsed.problems.length > 0) {
    return yield* new CertificationError({
      path: layout.certification,
      problems: parsed.problems,
    });
  }
  for (const bank of parsed.certification.banks) {
    if (existing.has(bank.file)) {
      kept += 1;
    } else if (bank.required) {
      yield* createFile(
        bank.file,
        bankText(yield* readTemplate(BANK_TEMPLATE), { title: bank.title, prefix: bank.prefix }),
      );
      created += 1;
    }
  }
  if (created === 0) {
    return yield* Console.log(
      `Nothing to create: the ${plural(kept, "starting file")} of this kit exist. No file was changed.`,
    );
  }
  const theoryIndex = layout.theoryIndex.slice(0, -"README.md".length);
  return yield* Console.log(
    [
      `${plural(created, "file")} created, ${plural(kept, "existing file")} kept.`,
      "Next:",
      `  1. Describe your exam in ${layout.certification}.`,
      `  2. Write its outline in ${layout.outline}.`,
      `  3. Add a theory file with 'just new-topic <category>/<name>'. It goes to ${theoryIndex}.`,
      `  4. Write questions in ${parsed.certification.banks[0]?.file ?? layout.questions}.`,
      "  5. Run 'just format', 'just content-build', and 'just check-content', then 'just up'.",
    ].join("\n"),
  );
});

/** Creates a theory file from the template, for example `new-topic branching/merge`. */
export const newTopic = Effect.fn("newTopic")(function* (
  key: string,
  title: Option.Option<string>,
) {
  const repository = yield* ContentRepository;
  const certification = yield* loadCertification();
  const topic = parseTopicKey(key);
  if (topic === undefined) {
    return yield* new ScaffoldError({
      reason: `'${key}' is not <category>/<name>, in lower case letters, digits, and hyphens. For example: ${certification.categories[0]?.id ?? "general"}/my-topic`,
    });
  }
  if (!certification.categories.some((category) => category.id === topic.category)) {
    return yield* new ScaffoldError({
      reason: `'${topic.category}' is not a category of ${layout.certification}. The categories are: ${certification.categories.map((category) => category.id).join(", ")}. Add it to theory.categories first.`,
    });
  }
  const path = `${layout.theory}/${topic.category}/${topic.name}.md`;
  if ((yield* repository.paths).has(path)) {
    return yield* new ScaffoldError({ reason: `${path} exists already. It was not changed.` });
  }
  const text = topicText(
    yield* readTemplate(TOPIC_TEMPLATE),
    {
      title: Option.getOrElse(title, () => titleFromSlug(topic.name)),
      category: topic.category,
      date: yield* today,
    },
    certification,
  );
  yield* createFile(path, text);
  return yield* Console.log(
    [
      "Next:",
      "  1. Write the sections of the file. The comments in it help with the sections every file has.",
      `  2. List the IDs of the outline items it covers in its 'outline' key. They are in ${layout.outline}.`,
      "  3. Run 'just format', 'just content-build', and 'just check-content'.",
    ].join("\n"),
  );
});

/**
 * Creates a question bank and adds it to the certification file, for example
 * `new-bank X extra.md "Extra questions"`.
 */
export const newBank = Effect.fn("newBank")(function* (
  prefix: string,
  file: string,
  title: Option.Option<string>,
) {
  const repository = yield* ContentRepository;
  // A certification with problems is reported before anything is added to it.
  yield* loadCertification();
  const name = file.endsWith(".md") ? file : `${file}.md`;
  const path = `${layout.questions}/${name}`;
  if ((yield* repository.paths).has(path)) {
    return yield* new ScaffoldError({ reason: `${path} exists already. It was not changed.` });
  }
  const bank = { prefix, file: name, title: Option.getOrElse(title, () => titleFromSlug(name)) };
  const text = addBank(yield* repository.read(layout.certification), bank);
  if (text === undefined) {
    return yield* new ScaffoldError({ reason: `${layout.certification} has no list of banks.` });
  }
  const { problems } = parseCertification(text, { questionsDir: layout.questions });
  if (problems.length > 0) {
    return yield* new ScaffoldError({
      reason: `The bank was not added: ${problems.join("; ")}.`,
    });
  }
  const formatter = yield* Formatter;
  yield* repository.write(
    layout.certification,
    yield* formatter.format(layout.certification, text),
  );
  yield* Console.log(`added bank ${prefix} to ${layout.certification}`);
  yield* createFile(path, bankText(yield* readTemplate(BANK_TEMPLATE), bank));
  return yield* Console.log(
    `Next: write questions in ${path}, with the IDs ${prefix}-001, ${prefix}-002, and so on. Then run 'just format', 'just content-build', and 'just check-content'.`,
  );
});
