import { assert, describe } from "@effect/vitest";
import { Effect } from "effect";

import { describeIsolated } from "../testing/layer";
import { Catalog } from "./catalog";
import { Puzzles } from "./puzzles";

describeIsolated("puzzles service", (it) => {
  describe("puzzles", () => {
    it.effect("loads the puzzle file with 4 to 8 steps per puzzle", () =>
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        assert.isAtLeast(catalog.puzzles.length, 3);
        for (const puzzle of catalog.puzzles) {
          assert.isAtLeast(puzzle.steps.length, 4, puzzle.id);
          assert.isAtMost(puzzle.steps.length, 8, puzzle.id);
          assert.strictEqual(
            new Set(puzzle.steps.map((step) => step.id)).size,
            puzzle.steps.length,
          );
          assert.isNotNull(puzzle.topic, puzzle.id);
        }
      }),
    );

    it.effect("scrambles, marks misplaced steps, solves, and hides the solution until then", () =>
      Effect.gen(function* () {
        const puzzles = yield* Puzzles;
        const catalog = yield* Catalog;
        const puzzle = catalog.puzzles[0];
        assert.isDefined(puzzle);
        const id = puzzle?.id ?? "";
        const correct = puzzle?.steps.map((step) => step.id) ?? [];

        const view = yield* puzzles.get(id);
        assert.isNull(view.solution);
        assert.notDeepEqual(
          view.steps.map((step) => step.id),
          correct,
        );
        const locked = yield* Effect.flip(puzzles.reveal(id));
        assert.strictEqual(locked._tag, "SolutionLocked");

        const swapped = [correct[1] ?? "", correct[0] ?? "", ...correct.slice(2)];
        const wrong = yield* puzzles.check({ puzzleId: id, order: swapped });
        assert.isFalse(wrong.correct);
        assert.deepStrictEqual(wrong.positions.slice(0, 2), [false, false]);
        assert.isTrue(wrong.positions.slice(2).every(Boolean));
        assert.isNull(wrong.solution);

        const invalid = yield* Effect.flip(
          puzzles.check({ puzzleId: id, order: correct.slice(1) }),
        );
        assert.strictEqual(invalid._tag, "InvalidOrder");

        const right = yield* puzzles.check({ puzzleId: id, order: correct });
        assert.isTrue(right.solved);
        assert.deepStrictEqual(right.solution?.order, correct);
        const after = yield* puzzles.get(id);
        assert.isTrue(after.solved);
        assert.deepStrictEqual(
          after.steps.map((step) => step.id),
          correct,
        );
        const state = (yield* puzzles.states).get(id);
        assert.deepStrictEqual(state, { checked: true, solved: true });
      }),
    );

    it.effect("does not count a puzzle as solved after its solution was shown", () =>
      Effect.gen(function* () {
        const puzzles = yield* Puzzles;
        const catalog = yield* Catalog;
        const puzzle = catalog.puzzles[1];
        const id = puzzle?.id ?? "";
        const correct = puzzle?.steps.map((step) => step.id) ?? [];
        const reversed = correct.toReversed();
        for (let check = 0; check < 3; check += 1) {
          yield* puzzles.check({ puzzleId: id, order: reversed });
        }
        const solution = yield* puzzles.reveal(id);
        assert.deepStrictEqual(solution.order, correct);
        const later = yield* puzzles.check({ puzzleId: id, order: correct });
        assert.isTrue(later.correct);
        assert.isFalse(later.solved);
        const summary = (yield* puzzles.list).find((entry) => entry.id === id);
        assert.isFalse(summary?.solved ?? true);
        assert.isTrue(summary?.revealed ?? false);
        assert.strictEqual(summary?.checks, 4);
      }),
    );

    it.effect("rejects an unknown puzzle", () =>
      Effect.gen(function* () {
        const puzzles = yield* Puzzles;
        const missing = yield* Effect.flip(puzzles.get("ORD-999"));
        assert.strictEqual(missing._tag, "PuzzleNotFound");
      }),
    );
  });
});
