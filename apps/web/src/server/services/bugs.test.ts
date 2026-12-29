import { assert, describe } from "@effect/vitest";
import { Effect } from "effect";

import { describeIsolated } from "../testing/layer";
import { Bugs } from "./bugs";
import { Catalog } from "./catalog";
import { Puzzles } from "./puzzles";

describeIsolated("bugs service", (it) => {
  describe("find the bug", () => {
    it.effect("loads the snippets, each with a highlighted line per code line", () =>
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        assert.isAtLeast(catalog.bugs.length, 3);
        for (const bug of catalog.bugs) {
          assert.isAtLeast(bug.lines.length, 5, bug.id);
          assert.isAtMost(bug.lines.length, 25, bug.id);
          assert.isAtMost(bug.defect, bug.lines.length, bug.id);
          assert.notStrictEqual(bug.lines[bug.defect - 1]?.replace(/<[^>]+>/g, "").trim(), "");
          assert.isNotNull(bug.topic, bug.id);
          // A code line is highlighted; a line of a plain text block is not.
          assert.include(bug.fixHtml, "<span", bug.id);
        }
        assert.isTrue(
          catalog.bugs.some((bug) => bug.fixHtml.includes("--shiki-light")),
          "a snippet in a programming language is highlighted",
        );
      }),
    );

    it.effect("hides the defect, solves on a right line, and counts for the objective map", () =>
      Effect.gen(function* () {
        const bugs = yield* Bugs;
        const bug = (yield* Catalog).bugs[0];
        const id = bug?.id ?? "";
        const view = yield* bugs.get(id);
        assert.isNull(view.solution);
        assert.strictEqual(view.triesLeft, 2);
        assert.notProperty(view, "defect");

        const hidden = yield* Effect.flip(bugs.reveal(id));
        assert.strictEqual(hidden._tag, "AnswerHidden");
        const invalid = yield* Effect.flip(bugs.check({ bugId: id, line: 999 }));
        assert.strictEqual(invalid._tag, "InvalidLine");

        const right = yield* bugs.check({ bugId: id, line: bug?.defect ?? 0 });
        assert.isTrue(right.correct);
        assert.isTrue(right.solved);
        assert.strictEqual(right.solution?.defect, bug?.defect);
        assert.isTrue((yield* bugs.get(id)).solved);
        assert.isTrue((yield* (yield* Puzzles).states).get(id)?.solved);
      }),
    );

    it.effect("shows the answer after two wrong lines, and the snippet stays unsolved", () =>
      Effect.gen(function* () {
        const bugs = yield* Bugs;
        const bug = (yield* Catalog).bugs[1];
        const id = bug?.id ?? "";
        const wrongLines = [1, 2, 3, 4, 5].filter((line) => line !== bug?.defect);

        const first = yield* bugs.check({ bugId: id, line: wrongLines[0] ?? 1 });
        assert.isFalse(first.correct);
        assert.strictEqual(first.triesLeft, 1);
        assert.isNull(first.solution);

        const second = yield* bugs.check({ bugId: id, line: wrongLines[1] ?? 2 });
        assert.strictEqual(second.triesLeft, 0);
        assert.strictEqual(second.solution?.defect, bug?.defect);

        // A right line after the answer was shown does not solve it.
        const late = yield* bugs.check({ bugId: id, line: bug?.defect ?? 0 });
        assert.isTrue(late.correct);
        assert.isFalse(late.solved);
        const summary = (yield* bugs.list).find((entry) => entry.id === id);
        assert.deepInclude(summary, { solved: false, revealed: true, checks: 2 });
      }),
    );
  });
});
