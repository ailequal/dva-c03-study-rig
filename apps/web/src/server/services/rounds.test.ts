import { assert, describe } from "@effect/vitest";
import { Effect } from "effect";

import { describeIsolated } from "../testing/layer";
import { Catalog } from "./catalog";
import { Rounds } from "./rounds";

describeIsolated("rounds service", (it) => {
  describe("quick pick rounds", () => {
    it.effect("loads the items, each with 3 or 4 options and its answer among them", () =>
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        // A full round takes 10 items.
        assert.isAtLeast(catalog.quickPickItems.length, 10);
        for (const item of catalog.quickPickItems) {
          assert.include([3, 4], item.options.length, item.id);
          assert.isTrue(
            item.options.some((option) => option.letter === item.answer),
            item.id,
          );
          assert.isNotNull(item.topic, item.id);
        }
      }),
    );

    it.effect("draws 10 items, hides answers, scores, and finishes after the last one", () =>
      Effect.gen(function* () {
        const rounds = yield* Rounds;
        const catalog = yield* Catalog;
        const before = yield* rounds.overview;
        assert.strictEqual(before.fresh, catalog.quickPickItems.length);

        const roundId = yield* rounds.start({ timed: true, onlyMissed: false });
        const round = yield* rounds.get(roundId);
        assert.lengthOf(round.items, 10);
        assert.isTrue(round.items.every((item) => item.feedback === null));
        assert.notProperty(round.items[0] ?? {}, "answer");

        // Same order on a second read: the order is fixed for the round.
        const again = yield* rounds.get(roundId);
        assert.deepStrictEqual(
          again.items.map((item) => item.options.map((option) => option.letter)),
          round.items.map((item) => item.options.map((option) => option.letter)),
        );

        for (const [index, item] of round.items.entries()) {
          const answer = catalog.quickPickItemById.get(item.id)?.answer ?? "A";
          const wrong = item.options.find((option) => option.letter !== answer)?.letter ?? "A";
          // Right on even items, wrong on odd ones, and the last one too late.
          const late = index === round.items.length - 1;
          const result = yield* rounds.answer({
            roundId,
            itemId: item.id,
            choice: index % 2 === 0 ? answer : wrong,
            elapsedMs: late ? 60_000 : 1_000,
          });
          assert.strictEqual(result.correct, index % 2 === 0 && !late, item.id);
          assert.strictEqual(result.answer, answer);
          assert.strictEqual(result.timedOut, late);
        }
        const twice = yield* Effect.flip(
          rounds.answer({ roundId, itemId: round.items[0]?.id ?? "", choice: "A", elapsedMs: 1 }),
        );
        assert.include(["ItemAnswered", "RoundOver"], twice._tag);

        const done = yield* rounds.get(roundId);
        assert.isTrue(done.finished);
        const after = yield* rounds.overview;
        assert.strictEqual(after.fresh, catalog.quickPickItems.length - 10);
        assert.strictEqual(after.missed, 5);
        assert.deepInclude(after.recent[0], {
          id: roundId,
          answered: 10,
          correct: 5,
          finished: true,
        });

        // A round of missed items takes exactly those five.
        const missedRound = yield* rounds.get(
          yield* rounds.start({ timed: false, onlyMissed: true }),
        );
        assert.lengthOf(missedRound.items, 5);
      }),
    );

    it.effect("refuses a round of missed items when nothing was missed", () =>
      Effect.gen(function* () {
        const rounds = yield* Rounds;
        const error = yield* Effect.flip(rounds.start({ timed: true, onlyMissed: true }));
        assert.strictEqual(error._tag, "NothingToDrill");
      }),
    );
  });
});
