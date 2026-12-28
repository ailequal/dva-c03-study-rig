/**
 * Matching sets: the list, one set with its right column shuffled, a check,
 * and the solution., 3, and 7.6.
 *
 * Items travel with opaque IDs, and the right column never arrives in the
 * correct order before the set is solved or its solution is shown. Tries are
 * kept in `exercise_tries`, keyed by the set ID, and follow the puzzle rules.
 */
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Random, Schema } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { exerciseTries } from "../db/schema";
import { seededRandom } from "../domain/exam";
import { isCompletePairing, wrongPairs } from "../domain/matching";
import type { Pair } from "../domain/matching";
import { REVEAL_AFTER_CHECKS, scramble } from "../domain/puzzles";
import { Catalog } from "./catalog";
import type { CatalogMatchingSet } from "./catalog";
import { ProgressStore } from "./progress";

export class MatchingSetNotFound extends Schema.TaggedError<MatchingSetNotFound>()(
  "MatchingSetNotFound",
  { setId: Schema.String },
) {}

export class IncompletePairing extends Schema.TaggedError<IncompletePairing>()(
  "IncompletePairing",
  { setId: Schema.String },
) {}

export class PairsLocked extends Schema.TaggedError<PairsLocked>()("PairsLocked", {
  setId: Schema.String,
}) {}

interface SetTry {
  readonly checks: number;
  readonly revealed: boolean;
  readonly solvedAt: string | null;
}

const NO_TRY: SetTry = { checks: 0, revealed: false, solvedAt: null };

export interface MatchingSummary {
  readonly id: string;
  readonly title: string;
  readonly groupId: string;
  readonly groupTitle: string;
  readonly pairs: number;
  readonly checks: number;
  readonly solved: boolean;
  readonly revealed: boolean;
}

export interface MatchingSolution {
  readonly pairs: ReadonlyArray<Pair>;
  readonly explanationHtml: string;
  readonly topic: CatalogMatchingSet["topic"];
  readonly reference: CatalogMatchingSet["reference"];
}

export interface MatchingView {
  readonly id: string;
  readonly promptHtml: string;
  readonly groupId: string;
  readonly groupTitle: string;
  readonly columns: readonly [string, string];
  readonly left: CatalogMatchingSet["left"];
  /** Shuffled while the set is open. */
  readonly right: CatalogMatchingSet["right"];
  readonly checks: number;
  readonly solved: boolean;
  readonly revealed: boolean;
  readonly canReveal: boolean;
  readonly solution: MatchingSolution | null;
}

export interface MatchingCheck {
  /** Left items whose pair is wrong. */
  readonly wrong: ReadonlyArray<string>;
  readonly correct: boolean;
  /** True when this check solved the set for the first time, before any reveal. */
  readonly solved: boolean;
  readonly checks: number;
  readonly canReveal: boolean;
  readonly solution: MatchingSolution | null;
}

/** The prompt as plain text, shortened, as a title for lists. */
const titleOf = (promptHtml: string): string => {
  const text = promptHtml
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 140 ? `${text.slice(0, 137)}...` : text;
};

const pairsOf = (set: CatalogMatchingSet): ReadonlyArray<Pair> =>
  set.left.map((left, index) => ({ left: left.id, right: set.right[index]?.id ?? "" }));

const solutionOf = (set: CatalogMatchingSet): MatchingSolution => ({
  pairs: pairsOf(set),
  explanationHtml: set.explanationHtml,
  topic: set.topic,
  reference: set.reference,
});

export class Matching extends Context.Service<
  Matching,
  {
    readonly list: Effect.Effect<ReadonlyArray<MatchingSummary>, DatabaseError>;
    readonly get: (
      setId: string,
    ) => Effect.Effect<MatchingView, DatabaseError | MatchingSetNotFound>;
    readonly check: (input: {
      readonly setId: string;
      readonly pairs: ReadonlyArray<Pair>;
    }) => Effect.Effect<MatchingCheck, DatabaseError | MatchingSetNotFound | IncompletePairing>;
    readonly reveal: (
      setId: string,
    ) => Effect.Effect<MatchingSolution, DatabaseError | MatchingSetNotFound | PairsLocked>;
  }
>()("web/Matching") {
  static readonly layer = Layer.effect(
    Matching,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const database = yield* Database;
      const progressStore = yield* ProgressStore;

      const groupTitle = (groupId: string): string =>
        catalog.outline.groups.find((group) => group.id === groupId)?.title ?? groupId;

      const find = (setId: string) => {
        const set = catalog.matchingSetById.get(setId);
        return set === undefined
          ? Effect.fail(new MatchingSetNotFound({ setId }))
          : Effect.succeed(set);
      };

      const tryOf = (setId: string) =>
        database
          .run("read a matching try", (db) =>
            db.select().from(exerciseTries).where(eq(exerciseTries.puzzleId, setId)).get(),
          )
          .pipe(Effect.map((row): SetTry => row ?? NO_TRY));

      const save = (setId: string, values: SetTry) =>
        database.run("save a matching try", (db) =>
          db
            .insert(exerciseTries)
            .values({ puzzleId: setId, ...values })
            .onConflictDoUpdate({ target: exerciseTries.puzzleId, set: values })
            .run(),
        );

      const list = Effect.map(
        database.run("read matching tries", (db) => db.select().from(exerciseTries).all()),
        (rows) => {
          const tries = new Map(rows.map((row) => [row.puzzleId, row]));
          return catalog.matchingSets.map((set): MatchingSummary => {
            const current = tries.get(set.id) ?? NO_TRY;
            return {
              id: set.id,
              title: titleOf(set.promptHtml),
              groupId: set.groupId,
              groupTitle: groupTitle(set.groupId),
              pairs: set.left.length,
              checks: current.checks,
              solved: current.solvedAt !== null,
              revealed: current.revealed,
            };
          });
        },
      );

      const get = Effect.fn("Matching.get")(function* (setId: string) {
        const set = yield* find(setId);
        const current = yield* tryOf(setId);
        const open = current.solvedAt === null && !current.revealed;
        const random = seededRandom(yield* Random.next);
        const view: MatchingView = {
          id: set.id,
          promptHtml: set.promptHtml,
          groupId: set.groupId,
          groupTitle: groupTitle(set.groupId),
          columns: set.columns,
          left: set.left,
          right: open ? scramble(set.right, random) : set.right,
          checks: current.checks,
          solved: current.solvedAt !== null,
          revealed: current.revealed,
          canReveal: current.checks >= REVEAL_AFTER_CHECKS,
          solution: open ? null : solutionOf(set),
        };
        return view;
      });

      const check = Effect.fn("Matching.check")(function* (input: {
        readonly setId: string;
        readonly pairs: ReadonlyArray<Pair>;
      }) {
        const set = yield* find(input.setId);
        const leftIds = set.left.map((item) => item.id);
        if (
          !isCompletePairing(
            leftIds,
            set.right.map((item) => item.id),
            input.pairs,
          )
        ) {
          return yield* new IncompletePairing({ setId: input.setId });
        }
        const current = yield* tryOf(input.setId);
        const correctPairs = new Map(pairsOf(set).map((pair) => [pair.left, pair.right]));
        const wrong = wrongPairs(correctPairs, leftIds, input.pairs);
        const correct = wrong.length === 0;
        const solvesNow = correct && current.solvedAt === null && !current.revealed;
        const { iso } = yield* progressStore.now;
        const values: SetTry = {
          checks: current.checks + 1,
          revealed: current.revealed,
          solvedAt: solvesNow ? iso : current.solvedAt,
        };
        yield* save(input.setId, values);
        const result: MatchingCheck = {
          wrong,
          correct,
          solved: solvesNow,
          checks: values.checks,
          canReveal: values.checks >= REVEAL_AFTER_CHECKS,
          solution: correct || current.revealed ? solutionOf(set) : null,
        };
        return result;
      });

      const reveal = Effect.fn("Matching.reveal")(function* (setId: string) {
        const set = yield* find(setId);
        const current = yield* tryOf(setId);
        if (current.checks < REVEAL_AFTER_CHECKS && current.solvedAt === null) {
          return yield* new PairsLocked({ setId });
        }
        if (!current.revealed && current.solvedAt === null) {
          yield* save(setId, { ...current, revealed: true });
        }
        return solutionOf(set);
      });

      return Matching.of({ list, get, check, reveal });
    }),
  );
}
