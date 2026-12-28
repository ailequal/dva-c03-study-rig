/**
 * Find the bug: the list, one snippet, a try, and showing the answer.
 *, 3, and 7.4.
 *
 * The defective line never reaches the browser before the snippet is solved
 * or its answer is shown. Tries are kept in `exercise_tries`, keyed by the ID.
 */
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { exerciseTries } from "../db/schema";
import { MAX_TRIES, afterTry, isFinished } from "../domain/bugs";
import type { BugTry } from "../domain/bugs";
import { Catalog } from "./catalog";
import type { CatalogBug } from "./catalog";
import { ProgressStore } from "./progress";

export class BugNotFound extends Schema.TaggedError<BugNotFound>()("BugNotFound", {
  bugId: Schema.String,
}) {}

export class InvalidLine extends Schema.TaggedError<InvalidLine>()("InvalidLine", {
  bugId: Schema.String,
}) {}

export class AnswerHidden extends Schema.TaggedError<AnswerHidden>()("AnswerHidden", {
  bugId: Schema.String,
}) {}

const NO_TRY: BugTry = { checks: 0, revealed: false, solvedAt: null };

export interface BugSummary {
  readonly id: string;
  readonly title: string;
  readonly groupId: string;
  readonly groupTitle: string;
  readonly lines: number;
  readonly checks: number;
  readonly solved: boolean;
  readonly revealed: boolean;
}

/** The answer side of a snippet, shown once it is solved or its answer is shown. */
export interface BugSolution {
  readonly defect: number;
  readonly fixHtml: string;
  readonly explanationHtml: string;
  readonly topic: CatalogBug["topic"];
  readonly reference: CatalogBug["reference"];
}

export interface BugView {
  readonly id: string;
  readonly promptHtml: string;
  readonly groupId: string;
  readonly groupTitle: string;
  readonly lines: ReadonlyArray<string>;
  readonly checks: number;
  readonly triesLeft: number;
  readonly solved: boolean;
  readonly revealed: boolean;
  readonly solution: BugSolution | null;
}

export interface BugCheck {
  readonly correct: boolean;
  /** True when this try solved the snippet. */
  readonly solved: boolean;
  readonly checks: number;
  readonly triesLeft: number;
  readonly solution: BugSolution | null;
}

/** The first sentence of the scenario, as a title for lists. */
const titleOf = (promptHtml: string): string => {
  const text = promptHtml
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x22;|&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  const first = /^.*?[.!?](\s|$)/.exec(text)?.[0].trim() ?? text;
  return first.length > 140 ? `${first.slice(0, 137)}...` : first;
};

const solutionOf = (bug: CatalogBug): BugSolution => ({
  defect: bug.defect,
  fixHtml: bug.fixHtml,
  explanationHtml: bug.explanationHtml,
  topic: bug.topic,
  reference: bug.reference,
});

const triesLeft = (current: BugTry): number =>
  isFinished(current) ? 0 : Math.max(0, MAX_TRIES - current.checks);

export class Bugs extends Context.Service<
  Bugs,
  {
    readonly list: Effect.Effect<ReadonlyArray<BugSummary>, DatabaseError>;
    readonly get: (bugId: string) => Effect.Effect<BugView, DatabaseError | BugNotFound>;
    readonly check: (input: {
      readonly bugId: string;
      readonly line: number;
    }) => Effect.Effect<BugCheck, DatabaseError | BugNotFound | InvalidLine>;
    readonly reveal: (
      bugId: string,
    ) => Effect.Effect<BugSolution, DatabaseError | BugNotFound | AnswerHidden>;
  }
>()("web/Bugs") {
  static readonly layer = Layer.effect(
    Bugs,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const database = yield* Database;
      const progressStore = yield* ProgressStore;

      const groupTitle = (groupId: string): string =>
        catalog.outline.groups.find((group) => group.id === groupId)?.title ?? groupId;

      const find = (bugId: string) => {
        const bug = catalog.bugById.get(bugId);
        return bug === undefined ? Effect.fail(new BugNotFound({ bugId })) : Effect.succeed(bug);
      };

      const tryOf = (bugId: string) =>
        database
          .run("read a bug try", (db) =>
            db.select().from(exerciseTries).where(eq(exerciseTries.puzzleId, bugId)).get(),
          )
          .pipe(Effect.map((row): BugTry => row ?? NO_TRY));

      const save = (bugId: string, values: BugTry) =>
        database.run("save a bug try", (db) =>
          db
            .insert(exerciseTries)
            .values({ puzzleId: bugId, ...values })
            .onConflictDoUpdate({ target: exerciseTries.puzzleId, set: values })
            .run(),
        );

      const list = Effect.map(
        database.run("read bug tries", (db) => db.select().from(exerciseTries).all()),
        (rows) => {
          const tries = new Map(rows.map((row) => [row.puzzleId, row]));
          return catalog.bugs.map((bug): BugSummary => {
            const current = tries.get(bug.id) ?? NO_TRY;
            return {
              id: bug.id,
              title: titleOf(bug.promptHtml),
              groupId: bug.groupId,
              groupTitle: groupTitle(bug.groupId),
              lines: bug.lines.length,
              checks: current.checks,
              solved: current.solvedAt !== null,
              revealed: current.revealed,
            };
          });
        },
      );

      const get = Effect.fn("Bugs.get")(function* (bugId: string) {
        const bug = yield* find(bugId);
        const current = yield* tryOf(bugId);
        const view: BugView = {
          id: bug.id,
          promptHtml: bug.promptHtml,
          groupId: bug.groupId,
          groupTitle: groupTitle(bug.groupId),
          lines: bug.lines,
          checks: current.checks,
          triesLeft: triesLeft(current),
          solved: current.solvedAt !== null,
          revealed: current.revealed,
          solution: isFinished(current) ? solutionOf(bug) : null,
        };
        return view;
      });

      const check = Effect.fn("Bugs.check")(function* (input: {
        readonly bugId: string;
        readonly line: number;
      }) {
        const bug = yield* find(input.bugId);
        if (!Number.isInteger(input.line) || input.line < 1 || input.line > bug.lines.length) {
          return yield* new InvalidLine({ bugId: input.bugId });
        }
        const current = yield* tryOf(input.bugId);
        const correct = input.line === bug.defect;
        const next = afterTry(current, correct, (yield* progressStore.now).iso);
        if (next !== current) {
          yield* save(input.bugId, next);
        }
        const result: BugCheck = {
          correct,
          solved: next.solvedAt !== null && current.solvedAt === null,
          checks: next.checks,
          triesLeft: triesLeft(next),
          solution: isFinished(next) ? solutionOf(bug) : null,
        };
        return result;
      });

      const reveal = Effect.fn("Bugs.reveal")(function* (bugId: string) {
        const bug = yield* find(bugId);
        const current = yield* tryOf(bugId);
        if (current.checks === 0 && !isFinished(current)) {
          return yield* new AnswerHidden({ bugId });
        }
        if (!isFinished(current)) {
          yield* save(bugId, { ...current, revealed: true });
        }
        return solutionOf(bug);
      });

      return Bugs.of({ list, get, check, reveal });
    }),
  );
}
