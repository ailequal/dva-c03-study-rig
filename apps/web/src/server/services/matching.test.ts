import { assert, describe } from "@effect/vitest";
import { Effect } from "effect";

import { describeIsolated } from "../testing/layer";
import { Catalog } from "./catalog";
import { Matching } from "./matching";
import { Puzzles } from "./puzzles";

describeIsolated("matching service", (it) => {
  describe("matching pairs", () => {
    it.effect("loads the sets of 4 to 6 pairs with unique item IDs", () =>
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        assert.isAtLeast(catalog.matchingSets.length, 3);
        for (const set of catalog.matchingSets) {
          assert.isAtLeast(set.left.length, 4, set.id);
          assert.isAtMost(set.left.length, 6, set.id);
          assert.strictEqual(set.left.length, set.right.length, set.id);
          const ids = [...set.left, ...set.right].map((item) => item.id);
          assert.strictEqual(new Set(ids).size, ids.length, set.id);
          assert.isNotNull(set.topic, set.id);
        }
      }),
    );

    it.effect("shuffles the right column, marks wrong pairs, and solves", () =>
      Effect.gen(function* () {
        const matching = yield* Matching;
        const set = (yield* Catalog).matchingSets[0];
        const id = set?.id ?? "";
        const left = set?.left.map((item) => item.id) ?? [];
        const right = set?.right.map((item) => item.id) ?? [];

        const view = yield* matching.get(id);
        assert.isNull(view.solution);
        assert.notDeepEqual(
          view.right.map((item) => item.id),
          right,
        );
        const locked = yield* Effect.flip(matching.reveal(id));
        assert.strictEqual(locked._tag, "PairsLocked");
        const incomplete = yield* Effect.flip(
          matching.check({ setId: id, pairs: [{ left: left[0] ?? "", right: right[0] ?? "" }] }),
        );
        assert.strictEqual(incomplete._tag, "IncompletePairing");

        const swapped = left.map((leftId, index) => ({
          left: leftId,
          right: right[index === 0 ? 1 : index === 1 ? 0 : index] ?? "",
        }));
        const wrong = yield* matching.check({ setId: id, pairs: swapped });
        assert.isFalse(wrong.correct);
        assert.deepStrictEqual(wrong.wrong, left.slice(0, 2));
        assert.isNull(wrong.solution);

        const solved = yield* matching.check({
          setId: id,
          pairs: left.map((leftId, index) => ({ left: leftId, right: right[index] ?? "" })),
        });
        assert.isTrue(solved.solved);
        assert.isTrue((yield* matching.get(id)).solved);
        assert.isTrue((yield* (yield* Puzzles).states).get(id)?.solved);
      }),
    );
  });
});
