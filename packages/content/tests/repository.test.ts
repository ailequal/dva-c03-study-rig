import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { TestClock } from "effect/testing";
import { afterEach, beforeEach } from "vitest";

import {
  buildCoverageFile,
  buildDocs,
  checkAllCommand,
  checkDocs,
  checkQuestions,
} from "../src/commands.ts";
import { Formatter } from "../src/formatter.ts";
import { INDEX_END, INDEX_START } from "../src/generate.ts";
import { layout } from "../src/layout.ts";
import { loadBanks, loadCertification, loadOutline, loadPuzzles, loadTheory } from "../src/load.ts";
import { ContentRepository } from "../src/repository.ts";
import { BANK, CERTIFICATION_TEXT, OUTLINE_TEXT, TOPIC_LINK, questionText } from "./helpers.ts";
import { THEORY_PATH, theoryText } from "./theory.test.ts";

let root = "";

const write = (path: string, text: string): void => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

const read = (path: string): string => readFileSync(join(root, path), "utf8");

const repository = () =>
  Layer.merge(
    ContentRepository.layerAt(root).pipe(Layer.provide(NodeServices.layer)),
    Formatter.layerAt(root).pipe(Layer.provide(NodeServices.layer)),
  );

const run = <A, E>(effect: Effect.Effect<A, E, ContentRepository | Formatter>) =>
  effect.pipe(Effect.provide(repository()));

const MERGE_PATH = `${layout.theory}/branching/merge.md`;

const PUZZLE = [
  "# Ordering puzzles",
  "",
  "## ORD-001",
  "",
  "Put the steps in order.",
  "",
  "1. One",
  "2. Two",
  "3. Three",
  "4. Four",
  "",
  "<details>",
  "<summary>Answer</summary>",
  "",
  "- **Explanation:** Because.",
  "- **Outline:** 1.1.1",
  `- **Topic:** ${TOPIC_LINK.replace("../theory/", "../theory/")}`,
  "- **Reference:** [Page](https://git-scm.com/docs/git-commit)",
  "",
  "</details>",
  "",
].join("\n");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "content-test-"));
  write(layout.certification, CERTIFICATION_TEXT);
  write(layout.outline, OUTLINE_TEXT);
  write(THEORY_PATH, theoryText());
  write(
    MERGE_PATH,
    theoryText()
      .replace("title: Commits", "title: Merge")
      .replace("category: basics", "category: branching")
      .replace('["1.1.1", "1.1.2"]', '["2.1.1"]')
      .replace("# Commits", "# Merge"),
  );
  write(layout.theoryIndex, `# Theory\n\n${INDEX_START}\n${INDEX_END}\n`);
  write(BANK.file, `# Questions\n\n${questionText()}`);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("ContentRepository", () => {
  it.effect("lists paths without skipped folders, and Markdown files of the content roots", () =>
    Effect.gen(function* () {
      write("node_modules/pkg/README.md", "# Skip\n");
      write("temp/plan.md", "# Skip\n");
      write("examples/other/content/notes.md", "# Not a content root of this repository\n");
      // Inside content/ no folder name is skipped: a category may be called `data`.
      write(`${layout.theory}/data/formats.md`, "# Formats\n");
      const repo = yield* ContentRepository;
      const paths = yield* repo.paths;
      assert.isTrue(paths.has(`${layout.theory}/data/formats.md`));
      assert.isTrue(paths.has(`${layout.theory}/basics`));
      assert.isFalse(
        [...paths].some((path) => path.startsWith("node_modules") || path.startsWith("temp")),
      );
      const markdown = yield* repo.markdownFiles;
      assert.deepStrictEqual(markdown, markdown.toSorted());
      assert.isTrue(markdown.includes(THEORY_PATH));
      assert.isFalse(markdown.some((path) => path.startsWith("examples/")));
    }).pipe(run),
  );

  it.effect("writes only when the content changes", () =>
    Effect.gen(function* () {
      const repo = yield* ContentRepository;
      assert.isTrue(yield* repo.write("docs/out.md", "one\n"));
      assert.isFalse(yield* repo.write("docs/out.md", "one\n"));
      assert.isTrue(yield* repo.write("docs/out.md", "two\n"));
      assert.strictEqual(read("docs/out.md"), "two\n");
    }).pipe(run),
  );

  it.effect("fails with a typed error for a missing file", () =>
    Effect.gen(function* () {
      const repo = yield* ContentRepository;
      const error = yield* Effect.flip(repo.read("missing.md"));
      assert.strictEqual(error._tag, "ContentReadError");
      assert.strictEqual(error.path, "missing.md");
    }).pipe(run),
  );
});

describe("loaders", () => {
  it.effect("load the certification, the outline, the theory files, and the banks", () =>
    Effect.gen(function* () {
      const certification = yield* loadCertification();
      assert.strictEqual(certification.name, "Sample Exam");
      const outline = yield* loadOutline(certification);
      assert.strictEqual(outline.outline.objectives.length, 3);
      const theory = yield* loadTheory(certification);
      assert.deepStrictEqual(
        theory.map((file) => file.key),
        ["basics/commits", "branching/merge"],
      );
      const loaded = yield* loadBanks(certification, outline);
      assert.deepStrictEqual(loaded.problems, []);
      assert.deepStrictEqual(
        loaded.banks.map((entry) => [entry.bank.prefix, entry.questions.length]),
        [["Q", 1]],
      );
    }).pipe(run),
  );

  it.effect("fail when the certification file is missing", () =>
    Effect.gen(function* () {
      rmSync(join(root, layout.certification));
      const error = yield* Effect.flip(loadCertification());
      assert.strictEqual(error._tag, "CertificationMissing");
    }).pipe(run),
  );

  it.effect("fail with every problem of a certification file that breaks its rules", () =>
    Effect.gen(function* () {
      write(
        layout.certification,
        CERTIFICATION_TEXT.replace("questions: 20", "questions: 0").replace(
          "minutes: 30",
          "minutes: 0",
        ),
      );
      const error = yield* Effect.flip(loadCertification());
      assert.strictEqual(error._tag, "CertificationError");
      assert.strictEqual(error._tag === "CertificationError" ? error.problems.length : 0, 2);
    }).pipe(run),
  );

  const withExtraBank = CERTIFICATION_TEXT.replace(
    "  - { prefix: Q, file: questions.md, title: Main bank }",
    "  - { prefix: Q, file: questions.md, title: Main bank }\n  - { prefix: EXTRA, file: extra.md, title: Extra bank, required: false }",
  );

  it.effect("skip an optional bank that is absent", () =>
    Effect.gen(function* () {
      write(layout.certification, withExtraBank);
      const certification = yield* loadCertification();
      const loaded = yield* loadBanks(certification, yield* loadOutline(certification));
      assert.deepStrictEqual(loaded.problems, []);
      assert.deepStrictEqual(
        loaded.banks.map((entry) => entry.bank.prefix),
        ["Q"],
      );
    }).pipe(run),
  );

  it.effect("report a required bank that is absent", () =>
    Effect.gen(function* () {
      write(layout.certification, withExtraBank);
      rmSync(join(root, BANK.file));
      const certification = yield* loadCertification();
      const loaded = yield* loadBanks(certification, yield* loadOutline(certification));
      assert.deepStrictEqual(
        loaded.problems.map((found) => [found.file, found.message]),
        [[BANK.file, "file not found"]],
      );
    }).pipe(run),
  );

  it.effect("fail when the outline file has no outline", () =>
    Effect.gen(function* () {
      write(layout.outline, "# Empty\n");
      const error = yield* Effect.flip(loadOutline(yield* loadCertification()));
      assert.strictEqual(error._tag, "OutlineError");
    }).pipe(run),
  );

  it.effect("fail when the outline file is missing", () =>
    Effect.gen(function* () {
      rmSync(join(root, layout.outline));
      const error = yield* Effect.flip(loadOutline(yield* loadCertification()));
      assert.deepStrictEqual(error._tag === "OutlineError" ? error.problems : [], [
        "file not found",
      ]);
    }).pipe(run),
  );

  it.effect("check the exam distribution against the outline", () =>
    Effect.gen(function* () {
      write(
        layout.certification,
        CERTIFICATION_TEXT.replace(
          "pass_percent: 70",
          "pass_percent: 70\n  distribution: { '1': 12, '3': 7 }",
        ),
      );
      const error = yield* Effect.flip(loadOutline(yield* loadCertification()));
      assert.deepStrictEqual(error._tag === "OutlineError" ? error.problems : [], [
        "exam.distribution names 3, which is not a Domain of the outline",
        "exam.distribution adds up to 19 questions, exam.questions is 20",
      ]);
    }).pipe(run),
  );

  it.effect("read an exercise file only when the certification keeps the exercise on", () =>
    Effect.gen(function* () {
      write(layout.puzzles, PUZZLE);
      const certification = yield* loadCertification();
      const outline = yield* loadOutline(certification);
      const on = yield* loadPuzzles(certification, outline);
      assert.deepStrictEqual(on.problems, []);
      assert.strictEqual(on.puzzles.length, 1);
      const off = yield* loadPuzzles(
        { exercises: { ...certification.exercises, ordering: false } },
        outline,
      );
      assert.strictEqual(off.puzzles.length, 0);
    }).pipe(run),
  );
});

// The test clock starts in 1970, before every last_verified date of the fixtures.
const today = TestClock.setTime(Date.parse("2026-12-09T12:00:00Z"));

describe("commands", () => {
  it.effect("the checks pass on valid content", () =>
    Effect.gen(function* () {
      yield* today;
      assert.strictEqual(yield* checkDocs(), 0);
      assert.strictEqual(yield* checkQuestions(), 0);
    }).pipe(run),
  );

  it.effect("the docs check rejects a broken theory file and reports uncovered outline items", () =>
    Effect.gen(function* () {
      yield* today;
      write(MERGE_PATH, "# Merge without frontmatter\n");
      // One problem for the file, and 2.1.1 is no longer covered.
      assert.strictEqual(yield* checkDocs(), 2);
    }).pipe(run),
  );

  it.effect("the question check rejects a broken question", () =>
    Effect.gen(function* () {
      write(BANK.file, `# Questions\n\n${questionText({ stem: "" })}`);
      assert.strictEqual(yield* checkQuestions(), 1);
    }).pipe(run),
  );

  it.effect("without a certification, the checks pass on clean Markdown files", () =>
    Effect.gen(function* () {
      yield* today;
      rmSync(join(root, layout.certification));
      write("README.md", "# A kit without a certification\n");
      yield* checkAllCommand;
    }).pipe(run),
  );

  it.effect("without a certification, the checks still read the Markdown files", () =>
    Effect.gen(function* () {
      yield* today;
      rmSync(join(root, layout.certification));
      write("README.md", "No heading.\n");
      const error = yield* Effect.flip(checkAllCommand);
      assert.strictEqual(error._tag, "ProblemsFound");
    }).pipe(run),
  );

  it.effect("build-docs writes the cheatsheets and the index", () =>
    Effect.gen(function* () {
      yield* buildDocs;
      const sheet = read(`${layout.cheatsheets}/facts-and-numbers.md`);
      assert.include(sheet, "### [Commits](../theory/basics/commits.md)");
      // The index is formatted, so the table columns are padded.
      assert.match(
        read(layout.theoryIndex),
        /\| \[Merge\]\(branching\/merge\.md\) +\| git commit, git add +\| high +\| 2\.1\.1 +\|/,
      );
    }).pipe(run),
  );

  it.effect("coverage writes the report of the banks against the outline", () =>
    Effect.gen(function* () {
      yield* buildCoverageFile;
      const coverage = read(layout.coverage);
      assert.include(coverage, "# Question coverage");
      assert.match(coverage, /\| 1\. Everyday work +\| 60% +\| 1 \(100\.0%\) +\|/);
      assert.match(coverage, /\| 1\.1\.1 +\| +\| 1 +\| Q-001 +\|/);
      assert.include(coverage, "## Skills without a question\n\n1.1.2, 2.1.1");
    }).pipe(run),
  );
});
