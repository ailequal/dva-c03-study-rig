/**
 * The application on content that the sample certification does not cover: a
 * folder without a certification, and an outline with one level, no weights,
 * no exam simulation, and one exercise turned off.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { afterAll, beforeAll } from "vitest";

import type { AppServices } from "../runtime";
import { appLayerAt } from "../testing/layer";
import { AppInfo } from "./app-info";
import { Cards } from "./cards";
import { Catalog } from "./catalog";
import { Goals } from "./goals";
import { ProgressStore } from "./progress";
import { Puzzles } from "./puzzles";
import { Quiz } from "./quiz";
import { Recaps } from "./recaps";
import { Rounds } from "./rounds";
import { Stats } from "./stats";
import { tilesOf } from "./tiles";

let root = "";

const write = (folder: string, path: string, text: string): void => {
  mkdirSync(dirname(join(root, folder, path)), { recursive: true });
  writeFileSync(join(root, folder, path), text);
};

const question = (id: string, objective: string) =>
  [
    `## ${id}`,
    "",
    "Which note is the first of the scale?",
    "",
    "- A. Do",
    "- B. Re",
    "- C. Mi",
    "",
    "<details>",
    "<summary>Answer</summary>",
    "",
    "- **Answer:** A",
    "- **Explanation:** The scale starts on Do.",
    `- **Outline:** ${objective}`,
    "- **Topic:** [Scales](../theory/notes/scales.md)",
    "",
    "</details>",
    "",
  ].join("\n");

/**
 * Runs a test on the application built for one of the folders. The layer is
 * built when the test runs, after `beforeAll` wrote the folder.
 */
const on =
  (folder: string) =>
  <A, E>(effect: Effect.Effect<A, E, AppServices>) =>
    Effect.suspend(() => effect.pipe(Effect.provide(appLayerAt(join(root, folder)))));

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "shapes-test-"));
  // A kit without a certification: only the placeholder of the template.
  write("empty", "content/README.md", "# Your certification\n");

  // A small exam outside IT: a flat list of topics.
  write(
    "flat",
    "content/certification.yaml",
    [
      "id: music-basics",
      "name: Music Basics",
      "app_title: Music study",
      "outline: { levels: [Topic] }",
      "exam: { simulation: false, questions: 4, minutes: 5, pass_percent: 60 }",
      "banks: [{ prefix: M, file: questions.md, title: Music questions }]",
      "theory: { categories: [{ id: notes, title: Notes }] }",
      "exercises: { find_the_bug: false }",
      "",
    ].join("\n"),
  );
  write("flat", "content/exam/outline.md", "# Outline\n\n- **1** Scales\n- **2** Rhythm\n");
  write(
    "flat",
    "content/theory/notes/scales.md",
    [
      "---",
      "title: Scales",
      "category: notes",
      "subjects: []",
      'outline: ["1", "2"]',
      "priority: high",
      "last_verified: 2026-12-01",
      "---",
      "",
      "# Scales",
      "",
      "## Core concepts",
      "",
      "Text.",
      "",
      "## Details",
      "",
      "Text.",
      "",
      "## Facts and numbers",
      "",
      "| Item | Value | Notes |",
      "| --- | --- | --- |",
      "| Notes of a major scale | 7 | |",
      "",
      "## Exam traps and tips",
      "",
      "- **The scale starts on the tonic.** Not on the note C in every key.",
      "",
      "## References",
      "",
      "- [Scale](https://example.org/scale)",
      "",
    ].join("\n"),
  );
  write(
    "flat",
    "content/questions/questions.md",
    // M-004 breaks a rule: it has no Answer field. The application leaves it out.
    `# Questions\n\n${question("M-001", "1")}${question("M-002", "1")}${question("M-003", "2")}${question("M-004", "2").replace("- **Answer:** A\n", "")}`,
  );
  write(
    "broken",
    "content/certification.yaml",
    "id: Broken Exam\nname: Broken\noutline: { levels: [Topic] }\nexam: { questions: 0, minutes: 1, pass_percent: 70 }\nbanks: [{ prefix: Q, file: questions.md, title: Questions }]\ntheory: { categories: [{ id: notes, title: Notes }] }\n",
  );
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("a kit with a certification file that breaks its rules", () => {
  it.effect("starts with an empty catalog and the problems, so the pages can show them", () =>
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      assert.isFalse(catalog.ready);
      assert.lengthOf(catalog.questions, 0);
      const info = yield* AppInfo.use((service) => service.get);
      assert.isFalse(info.ready);
      assert.deepStrictEqual(info.problems, [
        "content/certification.yaml: id 'Broken Exam' must be lower case letters, digits, and single hyphens",
        "content/certification.yaml: exam.questions must be at least 1",
      ]);
    }).pipe(on("broken")),
  );
});

describe("a kit without a certification", () => {
  it.effect("starts with an empty catalog, so the pages can show how to add one", () =>
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      assert.isFalse(catalog.ready);
      assert.lengthOf(catalog.questions, 0);
      assert.lengthOf(catalog.outline.domains, 0);
      const info = yield* AppInfo.use((service) => service.get);
      assert.isFalse(info.ready);
      assert.deepStrictEqual(info.problems, []);
      assert.strictEqual(info.title, "study-rig");
      assert.deepStrictEqual(info.banks, []);
      assert.isFalse(Object.values(info.exercises).some(Boolean));
    }).pipe(on("empty")),
  );

  it.effect("answers every page function without an error", () =>
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const progress = yield* ProgressStore.use((store) => store.progress);
      assert.lengthOf(
        tilesOf(catalog, progress, yield* Puzzles.use((puzzles) => puzzles.states)),
        0,
      );
      const stats = yield* Stats.use((service) => service.get);
      assert.isNull(stats.readiness.estimate);
      assert.strictEqual((yield* Cards.use((cards) => cards.today)).queue.length, 0);
      assert.strictEqual((yield* Recaps.use((recaps) => recaps.dailyPlan)).questions, 0);
      assert.strictEqual((yield* Rounds.use((rounds) => rounds.overview)).total, 0);
      assert.isFalse((yield* Goals.use((goals) => goals.today)).met);
      assert.strictEqual(
        yield* Quiz.use((quiz) =>
          quiz.count({
            mode: "practice",
            bank: "all",
            groups: [],
            objectives: [],
            filter: "all",
            snippetOnly: false,
            count: 10,
          }),
        ),
        0,
      );
    }).pipe(on("empty")),
  );
});

describe("a certification with a one-level outline", () => {
  it.effect("names its level, and each item is a tile with its own weight share", () =>
    Effect.gen(function* () {
      const info = yield* AppInfo.use((service) => service.get);
      assert.isTrue(info.ready);
      assert.strictEqual(info.title, "Music study");
      assert.deepStrictEqual(
        [info.domain.label, info.group.label, info.objective.label],
        ["Topic", "Topic", "Topic"],
      );
      assert.deepStrictEqual(
        [info.depth, info.groupLevel, info.flat, info.weighted],
        [1, 1, true, false],
      );
      assert.isFalse(info.exam.enabled);
      assert.deepStrictEqual(info.exercises, {
        ordering: false,
        findTheBug: false,
        matching: false,
        quickPick: false,
      });

      const catalog = yield* Catalog;
      assert.deepStrictEqual(
        catalog.outline.domains.map((domain) => [domain.id, domain.weight]),
        [
          ["1", 50],
          ["2", 50],
        ],
      );
      assert.deepStrictEqual(
        catalog.questions.map((entry) => [
          entry.id,
          entry.domainId,
          entry.groupId,
          entry.objective,
        ]),
        [
          ["M-001", "1", "1", "1"],
          ["M-002", "1", "1", "1"],
          ["M-003", "2", "2", "2"],
        ],
      );
      const progress = yield* ProgressStore.use((store) => store.progress);
      const tiles = tilesOf(catalog, progress, yield* Puzzles.use((puzzles) => puzzles.states));
      assert.deepStrictEqual(
        tiles.map((tile) => [
          tile.groupId,
          tile.title,
          tile.domainId,
          tile.total,
          tile.objectives.length,
        ]),
        [
          ["1", "Scales", "1", 2, 1],
          ["2", "Rhythm", "2", 1, 1],
        ],
      );
    }).pipe(on("flat")),
  );

  it.effect("runs a practice session by tile and a recap of a tile", () =>
    Effect.gen(function* () {
      const quiz = yield* Quiz;
      const id = yield* quiz.create({
        mode: "practice",
        bank: "M",
        groups: ["1"],
        objectives: [],
        filter: "all",
        snippetOnly: false,
        count: 10,
      });
      const view = yield* quiz.get(id);
      assert.deepStrictEqual(view.questions.map((entry) => entry.id).toSorted(), [
        "M-001",
        "M-002",
      ]);
      const first = view.questions[0]!;
      const result = yield* quiz.answer({
        sessionId: id,
        questionId: first.id,
        selected: ["A"],
        durationMs: 1000,
      });
      assert.isTrue(result.feedback?.correct);

      const recaps = yield* Recaps;
      const recap = yield* recaps.get(yield* recaps.start({ kind: "group", target: "2" }));
      assert.strictEqual(recap.target.title, "Topic 2: Rhythm");
      assert.deepStrictEqual(
        recap.session.questions.map((entry) => entry.id),
        ["M-003"],
      );
      const stats = yield* Stats.use((service) => service.get);
      assert.lengthOf(stats.groups, 2);
      assert.lengthOf(stats.readiness.domains, 2);
    }).pipe(on("flat")),
  );
});
