/**
 * Ordering puzzles: the list, one puzzle in a scrambled order, checks, and the
 * solution..
 *
 * The correct order never reaches the browser before the puzzle is solved or
 * its solution is shown. Steps travel with opaque IDs.
 */
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Random, Schema } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { exerciseTries } from "../db/schema";
import { seededRandom } from "../domain/exam";
import { REVEAL_AFTER_CHECKS, checkOrder, isPermutation, scramble } from "../domain/puzzles";
import type { PuzzleState } from "../domain/tiles";
import { Catalog } from "./catalog";
import type { CatalogPuzzle } from "./catalog";
import { ProgressStore } from "./progress";

export class PuzzleNotFound extends Schema.TaggedError<PuzzleNotFound>()("PuzzleNotFound", {
  puzzleId: Schema.String,
}) {}

export class InvalidOrder extends Schema.TaggedError<InvalidOrder>()("InvalidOrder", {
  puzzleId: Schema.String,
}) {}

export class SolutionLocked extends Schema.TaggedError<SolutionLocked>()("SolutionLocked", {
  puzzleId: Schema.String,
}) {}

export interface PuzzleTry {
  readonly checks: number;
  readonly revealed: boolean;
  readonly solvedAt: string | null;
}

const NO_TRY: PuzzleTry = { checks: 0, revealed: false, solvedAt: null };

export interface PuzzleSummary {
  readonly id: string;
  readonly title: string;
  readonly groupId: string;
  readonly groupTitle: string;
  readonly steps: number;
  readonly checks: number;
  readonly solved: boolean;
  readonly revealed: boolean;
}

/** The answer side of a puzzle, shown once it is solved or revealed. */
export interface PuzzleSolution {
  readonly order: ReadonlyArray<string>;
  readonly explanationHtml: string;
  readonly topic: CatalogPuzzle["topic"];
  readonly reference: CatalogPuzzle["reference"];
}

export interface PuzzleView {
  readonly id: string;
  readonly promptHtml: string;
  readonly groupId: string;
  readonly groupTitle: string;
  /** The steps to order: scrambled, or in the correct order when solved or revealed. */
  readonly steps: ReadonlyArray<{ readonly id: string; readonly html: string }>;
  readonly checks: number;
  readonly solved: boolean;
  readonly revealed: boolean;
  readonly canReveal: boolean;
  readonly solution: PuzzleSolution | null;
}

export interface CheckResult {
  readonly positions: ReadonlyArray<boolean>;
  readonly correct: boolean;
  /** True when this check solved the puzzle for the first time, before any reveal. */
  readonly solved: boolean;
  readonly checks: number;
  readonly canReveal: boolean;
  readonly solution: PuzzleSolution | null;
}

/** The first sentence of the prompt, as a title for lists. */
const titleOf = (promptHtml: string): string => {
  const text = promptHtml
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 140 ? `${text.slice(0, 137)}...` : text;
};

const solutionOf = (puzzle: CatalogPuzzle): PuzzleSolution => ({
  order: puzzle.steps.map((step) => step.id),
  explanationHtml: puzzle.explanationHtml,
  topic: puzzle.topic,
  reference: puzzle.reference,
});

export class Puzzles extends Context.Service<
  Puzzles,
  {
    readonly list: Effect.Effect<ReadonlyArray<PuzzleSummary>, DatabaseError>;
    readonly get: (puzzleId: string) => Effect.Effect<PuzzleView, DatabaseError | PuzzleNotFound>;
    readonly check: (input: {
      readonly puzzleId: string;
      readonly order: ReadonlyArray<string>;
    }) => Effect.Effect<CheckResult, DatabaseError | PuzzleNotFound | InvalidOrder>;
    readonly reveal: (
      puzzleId: string,
    ) => Effect.Effect<PuzzleSolution, DatabaseError | PuzzleNotFound | SolutionLocked>;
    /** Checked and solved per puzzle, for the objective map. */
    readonly states: Effect.Effect<ReadonlyMap<string, PuzzleState>, DatabaseError>;
  }
>()("web/Puzzles") {
  static readonly layer = Layer.effect(
    Puzzles,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const database = yield* Database;
      const progressStore = yield* ProgressStore;

      const groupTitle = (groupId: string): string =>
        catalog.outline.groups.find((group) => group.id === groupId)?.title ?? groupId;

      const tries = database
        .run("read puzzle tries", (db) => db.select().from(exerciseTries).all())
        .pipe(Effect.map((rows) => new Map(rows.map((row) => [row.puzzleId, row]))));

      const tryOf = (puzzleId: string) =>
        database
          .run("read a puzzle try", (db) =>
            db.select().from(exerciseTries).where(eq(exerciseTries.puzzleId, puzzleId)).get(),
          )
          .pipe(Effect.map((row): PuzzleTry => row ?? NO_TRY));

      const find = (puzzleId: string) => {
        const puzzle = catalog.puzzleById.get(puzzleId);
        return puzzle === undefined
          ? Effect.fail(new PuzzleNotFound({ puzzleId }))
          : Effect.succeed(puzzle);
      };

      const list = Effect.map(tries, (all) =>
        catalog.puzzles.map((puzzle): PuzzleSummary => {
          const current = all.get(puzzle.id) ?? NO_TRY;
          return {
            id: puzzle.id,
            title: titleOf(puzzle.promptHtml),
            groupId: puzzle.groupId,
            groupTitle: groupTitle(puzzle.groupId),
            steps: puzzle.steps.length,
            checks: current.checks,
            solved: current.solvedAt !== null,
            revealed: current.revealed,
          };
        }),
      );

      const get = Effect.fn("Puzzles.get")(function* (puzzleId: string) {
        const puzzle = yield* find(puzzleId);
        const current = yield* tryOf(puzzleId);
        const open = current.solvedAt === null && !current.revealed;
        const random = seededRandom(yield* Random.next);
        const view: PuzzleView = {
          id: puzzle.id,
          promptHtml: puzzle.promptHtml,
          groupId: puzzle.groupId,
          groupTitle: groupTitle(puzzle.groupId),
          steps: open ? scramble(puzzle.steps, random) : puzzle.steps,
          checks: current.checks,
          solved: current.solvedAt !== null,
          revealed: current.revealed,
          canReveal: current.checks >= REVEAL_AFTER_CHECKS,
          solution: open ? null : solutionOf(puzzle),
        };
        return view;
      });

      const check = Effect.fn("Puzzles.check")(function* (input: {
        readonly puzzleId: string;
        readonly order: ReadonlyArray<string>;
      }) {
        const puzzle = yield* find(input.puzzleId);
        const correctOrder = puzzle.steps.map((step) => step.id);
        if (!isPermutation(correctOrder, input.order)) {
          return yield* new InvalidOrder({ puzzleId: input.puzzleId });
        }
        const current = yield* tryOf(input.puzzleId);
        const positions = checkOrder(correctOrder, input.order);
        const correct = positions.every(Boolean);
        const solvesNow = correct && current.solvedAt === null && !current.revealed;
        const { iso } = yield* progressStore.now;
        const values = {
          checks: current.checks + 1,
          revealed: current.revealed,
          solvedAt: solvesNow ? iso : current.solvedAt,
        };
        yield* database.run("save a puzzle check", (db) =>
          db
            .insert(exerciseTries)
            .values({ puzzleId: input.puzzleId, ...values })
            .onConflictDoUpdate({ target: exerciseTries.puzzleId, set: values })
            .run(),
        );
        const result: CheckResult = {
          positions,
          correct,
          solved: solvesNow,
          checks: values.checks,
          canReveal: values.checks >= REVEAL_AFTER_CHECKS,
          solution: correct || current.revealed ? solutionOf(puzzle) : null,
        };
        return result;
      });

      const reveal = Effect.fn("Puzzles.reveal")(function* (puzzleId: string) {
        const puzzle = yield* find(puzzleId);
        const current = yield* tryOf(puzzleId);
        if (current.checks < REVEAL_AFTER_CHECKS && current.solvedAt === null) {
          return yield* new SolutionLocked({ puzzleId });
        }
        if (!current.revealed && current.solvedAt === null) {
          const values = { checks: current.checks, revealed: true, solvedAt: null };
          yield* database.run("reveal a puzzle", (db) =>
            db
              .insert(exerciseTries)
              .values({ puzzleId, ...values })
              .onConflictDoUpdate({ target: exerciseTries.puzzleId, set: { revealed: true } })
              .run(),
          );
        }
        return solutionOf(puzzle);
      });

      const states = Effect.map(
        tries,
        (all) =>
          new Map(
            [...all].map(([id, row]) => [
              id,
              { checked: row.checks > 0, solved: row.solvedAt !== null },
            ]),
          ),
      );

      return Puzzles.of({ list, get, check, reveal, states });
    }),
  );
}
