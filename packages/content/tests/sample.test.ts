import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { TestClock } from "effect/testing";

import { buildCards, countByType } from "../src/cards.ts";
import { splitByWeight } from "../src/certification.ts";
import { checkDocs, checkQuestions } from "../src/commands.ts";
import {
  loadBanks,
  loadBugs,
  loadCertification,
  loadMatchingSets,
  loadOutline,
  loadPaths,
  loadPuzzles,
  loadQuickPickItems,
  loadTheory,
} from "../src/load.ts";
import { domainIdOf } from "../src/outline.ts";
import { allQuestions } from "../src/reports.ts";
import { ContentRepository, repositoryRoot } from "../src/repository.ts";

/** The sample certification of the repository: the content of the demo and of the other tests. */
const sample = ContentRepository.layerAt(`${repositoryRoot}examples/sample`).pipe(
  Layer.provide(NodeServices.layer),
);

const run = <A, E>(effect: Effect.Effect<A, E, ContentRepository>) =>
  effect.pipe(Effect.provide(sample));

// A day after every last_verified date of the sample. The test clock starts in 1970.
const today = TestClock.setTime(Date.parse("2026-12-29T12:00:00Z"));

describe("the sample certification", () => {
  it.effect("passes every content check", () =>
    Effect.gen(function* () {
      yield* today;
      assert.strictEqual(yield* checkDocs(), 0);
      assert.strictEqual(yield* checkQuestions(), 0);
    }).pipe(run),
  );

  it.effect(
    "has every kind of content, so that every page of the application has something to show",
    () =>
      Effect.gen(function* () {
        const certification = yield* loadCertification();
        const outline = yield* loadOutline(certification);
        const theory = yield* loadTheory(certification);
        assert.isAtLeast(theory.length, 6);
        assert.isAtLeast((yield* loadPaths(theory)).paths.length, 1);
        assert.isAtLeast((yield* loadPuzzles(certification, outline)).puzzles.length, 3);
        assert.isAtLeast((yield* loadBugs(certification, outline)).bugs.length, 3);
        assert.isAtLeast((yield* loadMatchingSets(certification, outline)).sets.length, 3);
        assert.isAtLeast((yield* loadQuickPickItems(certification, outline)).items.length, 3);
        const counts = countByType(buildCards(theory).cards);
        assert.isAtLeast(counts.trap, 1);
        assert.isAtLeast(counts.fact, 1);
        assert.isAtLeast(counts.comparison, 1);
      }).pipe(run),
  );

  it.effect("has enough questions in every domain for two exam simulations", () =>
    Effect.gen(function* () {
      const certification = yield* loadCertification();
      const outline = yield* loadOutline(certification);
      const questions = allQuestions((yield* loadBanks(certification, outline)).banks);
      for (const [domain, needed] of splitByWeight(
        outline.outline.domains,
        certification.exam.questions,
      )) {
        const inDomain = questions.filter((question) => domainIdOf(question.objective) === domain);
        assert.isAtLeast(inDomain.length, needed * 2, `domain ${domain}`);
      }
    }).pipe(run),
  );
});
