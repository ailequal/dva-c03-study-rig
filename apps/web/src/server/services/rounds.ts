/**
 * Quick pick rounds: the overview, a new round, one round, an answer,
 * and ending a round early.
 *
 * The answer of an item reaches the browser only after it is answered. The
 * options of an item appear in an order fixed for the round, so a position
 * learned in one round does not give the answer in the next.
 */
import { and, desc, eq } from "drizzle-orm";
import { Context, Effect, Layer, Random, Schema } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { quickAnswers, quickRounds } from "../db/schema";
import { seededRandom } from "../domain/exam";
import { optionOrder } from "../domain/options";
import { ROUND_SIZE, SECONDS_PER_ITEM, isLate, lastAnswers, pickItems } from "../domain/rounds";
import { Catalog } from "./catalog";
import type { CatalogQuickPickItem } from "./catalog";
import { ProgressStore } from "./progress";

export class RoundNotFound extends Schema.TaggedError<RoundNotFound>()("RoundNotFound", {
  roundId: Schema.String,
}) {}

export class NothingToDrill extends Schema.TaggedError<NothingToDrill>()("NothingToDrill", {}) {}

export class ItemNotInRound extends Schema.TaggedError<ItemNotInRound>()("ItemNotInRound", {
  itemId: Schema.String,
}) {}

export class ItemAnswered extends Schema.TaggedError<ItemAnswered>()("ItemAnswered", {
  itemId: Schema.String,
}) {}

export class RoundOver extends Schema.TaggedError<RoundOver>()("RoundOver", {
  roundId: Schema.String,
}) {}

/** What the learner sees after answering an item. */
export interface ItemFeedback {
  readonly choice: string | null;
  readonly correct: boolean;
  readonly timedOut: boolean;
  readonly answer: string;
  readonly whyHtml: string;
  readonly topic: CatalogQuickPickItem["topic"];
  readonly reference: CatalogQuickPickItem["reference"];
}

export interface RoundItem {
  readonly id: string;
  readonly requirementHtml: string;
  /** In the order of this round. */
  readonly options: ReadonlyArray<{ readonly letter: string; readonly html: string }>;
  readonly feedback: ItemFeedback | null;
}

export interface RoundView {
  readonly id: string;
  readonly timed: boolean;
  readonly secondsPerItem: number;
  readonly startedAt: string;
  readonly finished: boolean;
  readonly items: ReadonlyArray<RoundItem>;
}

export interface RoundSummary {
  readonly id: string;
  readonly startedAt: string;
  readonly timed: boolean;
  readonly size: number;
  readonly answered: number;
  readonly correct: number;
  readonly finished: boolean;
}

export interface RoundsOverview {
  readonly total: number;
  /** Items never answered. */
  readonly fresh: number;
  /** Items whose last answer was wrong. */
  readonly missed: number;
  readonly roundSize: number;
  readonly secondsPerItem: number;
  readonly recent: ReadonlyArray<RoundSummary>;
}

const feedbackOf = (
  item: CatalogQuickPickItem,
  answer: { readonly choice: string | null; readonly correct: boolean },
): ItemFeedback => ({
  choice: answer.choice,
  correct: answer.correct,
  timedOut: answer.choice === null,
  answer: item.answer,
  whyHtml: item.whyHtml,
  topic: item.topic,
  reference: item.reference,
});

export class Rounds extends Context.Service<
  Rounds,
  {
    readonly overview: Effect.Effect<RoundsOverview, DatabaseError>;
    readonly start: (options: {
      readonly timed: boolean;
      readonly onlyMissed: boolean;
    }) => Effect.Effect<string, DatabaseError | NothingToDrill>;
    readonly get: (roundId: string) => Effect.Effect<RoundView, DatabaseError | RoundNotFound>;
    readonly answer: (input: {
      readonly roundId: string;
      readonly itemId: string;
      readonly choice: string | null;
      readonly elapsedMs: number;
    }) => Effect.Effect<
      ItemFeedback,
      DatabaseError | RoundNotFound | ItemNotInRound | ItemAnswered | RoundOver
    >;
    readonly finish: (roundId: string) => Effect.Effect<void, DatabaseError | RoundNotFound>;
  }
>()("web/Rounds") {
  static readonly layer = Layer.effect(
    Rounds,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const database = yield* Database;
      const progressStore = yield* ProgressStore;

      const history = Effect.map(
        database.run("read service answers", (db) =>
          db
            .select({
              itemId: quickAnswers.itemId,
              correct: quickAnswers.correct,
              answeredAt: quickAnswers.answeredAt,
            })
            .from(quickAnswers)
            .all(),
        ),
        lastAnswers,
      );

      const roundOf = (roundId: string) =>
        database
          .run("read a round", (db) =>
            db.select().from(quickRounds).where(eq(quickRounds.id, roundId)).get(),
          )
          .pipe(
            Effect.flatMap((row) =>
              row === undefined ? Effect.fail(new RoundNotFound({ roundId })) : Effect.succeed(row),
            ),
          );

      const answersOf = (roundId: string) =>
        database.run("read the answers of a round", (db) =>
          db.select().from(quickAnswers).where(eq(quickAnswers.roundId, roundId)).all(),
        );

      const overview = Effect.gen(function* () {
        const last = yield* history;
        const ids = catalog.quickPickItems.map((item) => item.id);
        const rows = yield* database.run("read recent rounds", (db) =>
          db.select().from(quickRounds).orderBy(desc(quickRounds.startedAt)).limit(5).all(),
        );
        const recent = yield* Effect.forEach(rows, (row) =>
          Effect.map(answersOf(row.id), (answers): RoundSummary => ({
            id: row.id,
            startedAt: row.startedAt,
            timed: row.timed,
            size: row.itemIds.length,
            answered: answers.length,
            correct: answers.filter((answer) => answer.correct).length,
            finished: row.finishedAt !== null,
          })),
        );
        const result: RoundsOverview = {
          total: ids.length,
          fresh: ids.filter((id) => !last.has(id)).length,
          missed: ids.filter((id) => last.get(id)?.correct === false).length,
          // A round never promises more items than the content has.
          roundSize: Math.min(ROUND_SIZE, ids.length),
          secondsPerItem: SECONDS_PER_ITEM,
          recent,
        };
        return result;
      });

      const start = Effect.fn("Rounds.start")(function* (options: {
        readonly timed: boolean;
        readonly onlyMissed: boolean;
      }) {
        const random = seededRandom(yield* Random.next);
        const itemIds = pickItems(
          catalog.quickPickItems.map((item) => item.id),
          yield* history,
          { size: ROUND_SIZE, onlyMissed: options.onlyMissed },
          random,
        );
        if (itemIds.length === 0) {
          return yield* new NothingToDrill();
        }
        const id = crypto.randomUUID();
        const { iso } = yield* progressStore.now;
        yield* database.run("start a round", (db) =>
          db
            .insert(quickRounds)
            .values({ id, startedAt: iso, timed: options.timed, itemIds, finishedAt: null })
            .run(),
        );
        return id;
      });

      const get = Effect.fn("Rounds.get")(function* (roundId: string) {
        const round = yield* roundOf(roundId);
        const answers = new Map((yield* answersOf(roundId)).map((row) => [row.itemId, row]));
        const items = round.itemIds.flatMap((itemId): ReadonlyArray<RoundItem> => {
          const item = catalog.quickPickItemById.get(itemId);
          if (item === undefined) {
            // An item removed from the content since the round started.
            return [];
          }
          const byLetter = new Map(item.options.map((option) => [option.letter, option]));
          const answer = answers.get(itemId);
          return [
            {
              id: item.id,
              requirementHtml: item.requirementHtml,
              options: optionOrder(
                item.options.map((option) => option.letter),
                `${roundId}:${itemId}`,
              ).flatMap((letter) => byLetter.get(letter) ?? []),
              feedback: answer === undefined ? null : feedbackOf(item, answer),
            },
          ];
        });
        const view: RoundView = {
          id: round.id,
          timed: round.timed,
          secondsPerItem: SECONDS_PER_ITEM,
          startedAt: round.startedAt,
          finished: round.finishedAt !== null,
          items,
        };
        return view;
      });

      const answer = Effect.fn("Rounds.answer")(function* (input: {
        readonly roundId: string;
        readonly itemId: string;
        readonly choice: string | null;
        readonly elapsedMs: number;
      }) {
        const round = yield* roundOf(input.roundId);
        const item = catalog.quickPickItemById.get(input.itemId);
        if (!round.itemIds.includes(input.itemId) || item === undefined) {
          return yield* new ItemNotInRound({ itemId: input.itemId });
        }
        if (round.finishedAt !== null) {
          return yield* new RoundOver({ roundId: input.roundId });
        }
        const existing = yield* database.run("read an answer", (db) =>
          db
            .select()
            .from(quickAnswers)
            .where(
              and(eq(quickAnswers.roundId, input.roundId), eq(quickAnswers.itemId, input.itemId)),
            )
            .get(),
        );
        if (existing !== undefined) {
          return yield* new ItemAnswered({ itemId: input.itemId });
        }
        // A choice after the time limit counts as no answer.
        const choice =
          isLate(input.elapsedMs, round.timed) ||
          !item.options.some((option) => option.letter === input.choice)
            ? null
            : input.choice;
        const correct = choice === item.answer;
        const { iso } = yield* progressStore.now;
        const answeredCount = (yield* answersOf(input.roundId)).length + 1;
        // An item removed from the content is not shown, so the round ends without it.
        const itemCount = round.itemIds.filter((itemId) =>
          catalog.quickPickItemById.has(itemId),
        ).length;
        yield* database.transaction("save an answer", (tx) => {
          tx.insert(quickAnswers)
            .values({
              roundId: input.roundId,
              itemId: input.itemId,
              choice,
              correct,
              elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
              answeredAt: iso,
            })
            .run();
          if (answeredCount >= itemCount) {
            tx.update(quickRounds)
              .set({ finishedAt: iso })
              .where(eq(quickRounds.id, input.roundId))
              .run();
          }
        });
        return feedbackOf(item, { choice, correct });
      });

      const finish = Effect.fn("Rounds.finish")(function* (roundId: string) {
        const round = yield* roundOf(roundId);
        if (round.finishedAt === null) {
          const { iso } = yield* progressStore.now;
          yield* database.run("end a round", (db) =>
            db
              .update(quickRounds)
              .set({ finishedAt: iso })
              .where(eq(quickRounds.id, roundId))
              .run(),
          );
        }
      });

      return Rounds.of({ overview, start, get, answer, finish });
    }),
  );
}
