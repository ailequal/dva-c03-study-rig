/**
 * Loads the content of a content root: the certification file, the exam
 * outline, the theory files, the question banks, and the exercises.
 */
import { Effect, Schema } from "effect";
import { CliError } from "effect/cli";

import { parseBugs } from "./bugs.ts";
import type { Bug } from "./bugs.ts";
import { parseCertification } from "./certification.ts";
import type { Certification } from "./certification.ts";
import { layout } from "./layout.ts";
import { parseMatchingSets } from "./matching.ts";
import type { MatchingSet } from "./matching.ts";
import { indexOutline, parseOutline } from "./outline.ts";
import type { OutlineIndex } from "./outline.ts";
import { isPathFile, parsePathFile } from "./paths.ts";
import type { StudyPath } from "./paths.ts";
import type { Problem } from "./problem.ts";
import { problem } from "./problem.ts";
import { parsePuzzles } from "./puzzles.ts";
import type { Puzzle } from "./puzzles.ts";
import { parseBank } from "./questions.ts";
import { parseQuickPickItems } from "./quick-pick.ts";
import type { QuickPickItem } from "./quick-pick.ts";
import type { LoadedBank } from "./reports.ts";
import { ContentRepository } from "./repository.ts";
import { compareTheoryFiles, parseTheoryFile } from "./theory.ts";
import type { TheoryFile } from "./theory.ts";

/** The content root has no certification file yet. */
export class CertificationMissing extends Schema.TaggedError<CertificationMissing>()(
  "CertificationMissing",
  { path: Schema.String },
) {
  override get [CliError.userMessage](): string {
    return `${this.path} not found. Run 'just init' to create it, then describe your exam in it. See docs/create-a-certification.md.`;
  }
}

/** The certification file breaks its rules. */
export class CertificationError extends Schema.TaggedError<CertificationError>()(
  "CertificationError",
  { path: Schema.String, problems: Schema.Array(Schema.String) },
) {
  override get [CliError.userMessage](): string {
    return this.problems.map((message) => `${this.path}: ${message}`).join("\n");
  }
}

/** The outline file breaks its rules. */
export class OutlineError extends Schema.TaggedError<OutlineError>()("OutlineError", {
  path: Schema.String,
  problems: Schema.Array(Schema.String),
}) {
  override get [CliError.userMessage](): string {
    return this.problems.map((message) => `${this.path}: ${message}`).join("\n");
  }
}

/** Normalizes a repository path for lookups: no `./`, no trailing slash. */
const normalizePath = (path: string): string => path.replace(/^\.\//, "").replace(/\/+$/, "");

/** A synchronous existence test over a snapshot of the repository paths. */
export const existsIn =
  (paths: ReadonlySet<string>) =>
  (path: string): boolean =>
    paths.has(normalizePath(path));

/** Reads the certification file. Fails when it is missing or breaks a rule. */
export const loadCertification = Effect.fn("loadCertification")(function* () {
  const repository = yield* ContentRepository;
  if (!(yield* repository.paths).has(layout.certification)) {
    return yield* new CertificationMissing({ path: layout.certification });
  }
  const parsed = parseCertification(yield* repository.read(layout.certification), {
    questionsDir: layout.questions,
  });
  if (parsed.certification === undefined || parsed.problems.length > 0) {
    return yield* new CertificationError({
      path: layout.certification,
      problems: parsed.problems,
    });
  }
  return parsed.certification;
});

/** Reads the exam outline with the levels of the certification. Fails when it breaks a rule. */
export const loadOutline = Effect.fn("loadOutline")(function* (certification: Certification) {
  const repository = yield* ContentRepository;
  if (!(yield* repository.paths).has(layout.outline)) {
    return yield* new OutlineError({ path: layout.outline, problems: ["file not found"] });
  }
  const parsed = parseOutline(yield* repository.read(layout.outline), {
    levels: certification.levels,
    tileLevel: certification.tileLevel,
  });
  const problems = [...parsed.problems];
  const { distribution, questions } = certification.exam;
  if (distribution !== null) {
    const domains = new Set(parsed.outline.domains.map((domain) => domain.id));
    const label = certification.levels[0]?.label ?? "item";
    for (const id of Object.keys(distribution)) {
      if (!domains.has(id)) {
        problems.push(`exam.distribution names ${id}, which is not a ${label} of the outline`);
      }
    }
    const total = Object.values(distribution).reduce((sum, value) => sum + value, 0);
    if (total !== questions) {
      problems.push(
        `exam.distribution adds up to ${total} questions, exam.questions is ${questions}`,
      );
    }
  }
  if (problems.length > 0) {
    return yield* new OutlineError({ path: layout.outline, problems });
  }
  return indexOutline(parsed.outline);
});

/** True for a path of the form `<theory>/<category>/<file>.md`, other than a template. */
export const isTheoryFile = (path: string): boolean => {
  if (!path.startsWith(`${layout.theory}/`) || !path.endsWith(".md")) {
    return false;
  }
  const parts = path.slice(layout.theory.length + 1).split("/");
  return parts.length === 2 && !(parts[1] ?? "").startsWith("_");
};

/** Reads the theory files of the categories, sorted for the index and the cheatsheets. */
export const loadTheory = Effect.fn("loadTheory")(function* (
  certification: Pick<Certification, "categories">,
) {
  const repository = yield* ContentRepository;
  const paths = yield* repository.paths;
  const files: Array<TheoryFile> = [];
  for (const category of certification.categories) {
    const inCategory = [...paths]
      .filter((path) => isTheoryFile(path) && path.split("/").at(-2) === category.id)
      .toSorted();
    for (const path of inCategory) {
      const parsed = parseTheoryFile(path, yield* repository.read(path));
      if (parsed !== undefined) {
        files.push(parsed);
      }
    }
  }
  return files.toSorted(compareTheoryFiles(certification.categories));
});

/** Reads the study paths, sorted by file name, with the problems they have. */
export const loadPaths = Effect.fn("loadPaths")(function* (theory: ReadonlyArray<TheoryFile>) {
  const repository = yield* ContentRepository;
  const keys = new Set(theory.map((file) => file.key));
  const paths: Array<StudyPath> = [];
  const problems: Array<Problem> = [];
  for (const path of [...(yield* repository.paths)].filter(isPathFile).toSorted()) {
    const parsed = parsePathFile(path, yield* repository.read(path), keys);
    problems.push(...parsed.problems);
    if (parsed.studyPath !== undefined) {
      paths.push(parsed.studyPath);
    }
  }
  const result: {
    readonly paths: ReadonlyArray<StudyPath>;
    readonly problems: ReadonlyArray<Problem>;
  } = {
    paths,
    problems,
  };
  return result;
});

/**
 * Reads one exercise file. The file is optional: without it, or when the
 * certification turns the exercise off, there are no exercises and no problems.
 */
const loadExercises = <A>(
  path: string,
  enabled: boolean,
  outline: OutlineIndex,
  parse: (
    text: string,
    context: {
      readonly path: string;
      readonly outline: OutlineIndex;
      readonly fileExists: (path: string) => boolean;
    },
  ) => A,
  none: A,
) =>
  Effect.gen(function* () {
    const repository = yield* ContentRepository;
    const fileExists = existsIn(yield* repository.paths);
    if (!enabled || !fileExists(path)) {
      return none;
    }
    return parse(yield* repository.read(path), { path, outline, fileExists });
  });

type Exercises = Pick<Certification, "exercises">;

/** Reads the ordering puzzles. */
export const loadPuzzles = Effect.fn("loadPuzzles")(function* (
  certification: Exercises,
  outline: OutlineIndex,
) {
  const none: {
    readonly puzzles: ReadonlyArray<Puzzle>;
    readonly problems: ReadonlyArray<Problem>;
  } = { puzzles: [], problems: [] };
  return yield* loadExercises(
    layout.puzzles,
    certification.exercises.ordering,
    outline,
    parsePuzzles,
    none,
  );
});

/** Reads the find-the-bug snippets. */
export const loadBugs = Effect.fn("loadBugs")(function* (
  certification: Exercises,
  outline: OutlineIndex,
) {
  const none: { readonly bugs: ReadonlyArray<Bug>; readonly problems: ReadonlyArray<Problem> } = {
    bugs: [],
    problems: [],
  };
  return yield* loadExercises(
    layout.bugs,
    certification.exercises.findTheBug,
    outline,
    parseBugs,
    none,
  );
});

/** Reads the quick pick items. */
export const loadQuickPickItems = Effect.fn("loadQuickPickItems")(function* (
  certification: Exercises,
  outline: OutlineIndex,
) {
  const none: {
    readonly items: ReadonlyArray<QuickPickItem>;
    readonly problems: ReadonlyArray<Problem>;
  } = { items: [], problems: [] };
  return yield* loadExercises(
    layout.quickPick,
    certification.exercises.quickPick,
    outline,
    parseQuickPickItems,
    none,
  );
});

/** Reads the matching sets. */
export const loadMatchingSets = Effect.fn("loadMatchingSets")(function* (
  certification: Exercises,
  outline: OutlineIndex,
) {
  const none: {
    readonly sets: ReadonlyArray<MatchingSet>;
    readonly problems: ReadonlyArray<Problem>;
  } = { sets: [], problems: [] };
  return yield* loadExercises(
    layout.matching,
    certification.exercises.matching,
    outline,
    parseMatchingSets,
    none,
  );
});

/** Reads the question banks. A missing optional bank is skipped without a problem. */
export const loadBanks = Effect.fn("loadBanks")(function* (
  certification: Pick<Certification, "banks"> & Partial<Pick<Certification, "draft">>,
  outline: OutlineIndex,
) {
  const repository = yield* ContentRepository;
  const fileExists = existsIn(yield* repository.paths);
  const problems: Array<Problem> = [];
  const banks: Array<LoadedBank> = [];
  for (const bank of certification.banks) {
    if (!fileExists(bank.file)) {
      if (bank.required) {
        problems.push(problem(bank.file, "file not found"));
      }
      continue;
    }
    const parsed = parseBank(yield* repository.read(bank.file), {
      bank,
      outline,
      fileExists,
      allowEmpty: certification.draft === true,
    });
    banks.push({ bank, questions: parsed.questions });
    problems.push(...parsed.problems);
  }
  const result: {
    readonly banks: ReadonlyArray<LoadedBank>;
    readonly problems: ReadonlyArray<Problem>;
  } = { banks, problems };
  return result;
});
