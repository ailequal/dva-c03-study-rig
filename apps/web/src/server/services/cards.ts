/**
 * Flashcard reviews: today's queue, one review, and the deck browser.
 *.
 *
 * Cards come from the catalog. Only their schedules and reviews are stored. The
 * state of a card that no longer exists stays in the database and is ignored.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { cardReviews, cardState, sessions } from "../db/schema";
import { buildQueue, cardStateName, nextSchedule } from "../domain/cards";
import type { CardSchedule, CardStateName } from "../domain/cards";
import { CARD_TYPE_LABELS, Catalog } from "./catalog";
import type { CatalogCard } from "./catalog";
import { ProgressStore } from "./progress";
import { SettingsStore } from "./settings";

export const CARD_STATES = ["new", "learning", "learned"] as const;
export const BROWSE_PAGE_SIZE = 50;

export class CardNotFound extends Schema.TaggedError<CardNotFound>()("CardNotFound", {
  cardId: Schema.String,
}) {}

/** A card as the pages show it. */
export interface CardView {
  readonly id: string;
  readonly type: CatalogCard["type"];
  readonly typeLabel: string;
  readonly topic: string;
  readonly topicTitle: string;
  readonly frontHtml: string;
  readonly frontDetail: string | null;
  readonly back: CatalogCard["back"];
  readonly notesHtml: string | null;
  readonly state: CardStateName;
  readonly step: number | null;
  readonly dueOn: string | null;
  /** The card text changed since its last review. */
  readonly edited: boolean;
}

export interface TodayView {
  readonly day: string;
  /** Due cards first, then new cards. */
  readonly queue: ReadonlyArray<CardView>;
  readonly dueCount: number;
  readonly newCount: number;
  /** Every due card, also beyond today's cap. */
  readonly dueTotal: number;
  /** Cards never reviewed. */
  readonly unseen: number;
  readonly reviewedToday: number;
}

export interface BrowseFilter {
  readonly topic: string | null;
  readonly type: CatalogCard["type"] | null;
  readonly state: CardStateName | null;
  readonly page: number;
}

export interface BrowseView {
  readonly cards: ReadonlyArray<CardView>;
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly counts: Readonly<Record<CardStateName, number>>;
}

interface StoredState extends CardSchedule {
  readonly contentHash: string;
}

const view = (card: CatalogCard, state: StoredState | undefined): CardView => ({
  id: card.id,
  type: card.type,
  typeLabel: CARD_TYPE_LABELS[card.type],
  topic: card.topic,
  topicTitle: card.topicTitle,
  frontHtml: card.frontHtml,
  frontDetail: card.frontDetail,
  back: card.back,
  notesHtml: card.notesHtml,
  state: cardStateName(state),
  step: state?.step ?? null,
  dueOn: state?.dueOn ?? null,
  edited: state !== undefined && state.contentHash !== card.contentHash,
});

export class Cards extends Context.Service<
  Cards,
  {
    readonly today: Effect.Effect<TodayView, DatabaseError>;
    readonly review: (input: {
      readonly cardId: string;
      readonly knew: boolean;
      /** The recap in which the card is reviewed, if any. */
      readonly sessionId?: string | undefined;
    }) => Effect.Effect<CardView, DatabaseError | CardNotFound>;
    /** Cards as the pages show them, in the given order. Unknown IDs are left out. */
    readonly views: (
      cardIds: ReadonlyArray<string>,
    ) => Effect.Effect<ReadonlyArray<CardView>, DatabaseError>;
    /** The result of the last review of every reviewed card. */
    readonly lastResults: Effect.Effect<ReadonlyMap<string, boolean>, DatabaseError>;
    /** Number of current cards at a learned step. */
    readonly learnedCount: Effect.Effect<number, DatabaseError>;
    /** Different current cards reviewed on a study day, in any review. */
    readonly reviewedOn: (day: string) => Effect.Effect<number, DatabaseError>;
    readonly browse: (filter: BrowseFilter) => Effect.Effect<BrowseView, DatabaseError>;
  }
>()("web/Cards") {
  static readonly layer = Layer.effect(
    Cards,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const database = yield* Database;
      const progressStore = yield* ProgressStore;
      const settingsStore = yield* SettingsStore;

      const states = database
        .run("read card states", (db) => db.select().from(cardState).all())
        .pipe(
          Effect.map(
            (rows) =>
              new Map<string, StoredState>(
                rows
                  .filter((row) => catalog.cardById.has(row.cardId))
                  .map((row) => [
                    row.cardId,
                    {
                      step: row.step,
                      dueOn: row.dueOn,
                      reviews: row.reviews,
                      lapses: row.lapses,
                      contentHash: row.contentHash,
                    },
                  ]),
              ),
          ),
        );

      const today = Effect.gen(function* () {
        const { day } = yield* progressStore.now;
        const settings = yield* settingsStore.get;
        const current = yield* states;
        const reviewsToday = yield* database.run("read today's reviews", (db) =>
          db.select().from(cardReviews).where(eq(cardReviews.day, day)).all(),
        );
        // A card first reviewed today was new today. Any other card reviewed today was due.
        const firstReviews = yield* database.run("read first reviews", (db) =>
          db.select({ cardId: cardReviews.cardId, day: cardReviews.day }).from(cardReviews).all(),
        );
        const firstDay = new Map<string, string>();
        for (const review of firstReviews) {
          const known = firstDay.get(review.cardId);
          if (known === undefined || review.day < known) {
            firstDay.set(review.cardId, review.day);
          }
        }
        const reviewedIds = new Set(
          reviewsToday.map((review) => review.cardId).filter((id) => catalog.cardById.has(id)),
        );
        // A recap of a topic or a group is extra practice: its cards do not use up
        // the daily limits. The daily review and "Study now" do.
        const sessionIds = [...new Set(reviewsToday.flatMap((review) => review.sessionId ?? []))];
        const extraSessions = new Set(
          sessionIds.length === 0
            ? []
            : (yield* database.run("read today's recap sessions", (db) =>
                db
                  .select({ id: sessions.id, config: sessions.config })
                  .from(sessions)
                  .where(inArray(sessions.id, sessionIds))
                  .all(),
              ))
                .filter(
                  (row) =>
                    row.config["targetKind"] === "topic" || row.config["targetKind"] === "group",
                )
                .map((row) => row.id),
        );
        const countedIds = new Set(
          reviewsToday
            .filter(
              (review) =>
                catalog.cardById.has(review.cardId) &&
                (review.sessionId === null || !extraSessions.has(review.sessionId)),
            )
            .map((review) => review.cardId),
        );
        const newToday = [...countedIds].filter((id) => firstDay.get(id) === day).length;
        const queue = buildQueue({
          order: catalog.newCardOrder,
          dueOn: new Map([...current].map(([id, state]) => [id, state.dueOn])),
          today: day,
          reviewedToday: { due: countedIds.size - newToday, new: newToday },
          newPerDay: settings.newCardsPerDay,
          maxDue: settings.maxDueCards,
        });
        const toView = (id: string): ReadonlyArray<CardView> => {
          const card = catalog.cardById.get(id);
          return card === undefined ? [] : [view(card, current.get(id))];
        };
        const result: TodayView = {
          day,
          queue: [...queue.due.flatMap(toView), ...queue.fresh.flatMap(toView)],
          dueCount: queue.due.length,
          newCount: queue.fresh.length,
          dueTotal: queue.dueTotal,
          unseen: queue.unseen,
          reviewedToday: reviewedIds.size,
        };
        return result;
      });

      const review = Effect.fn("Cards.review")(function* (input: {
        readonly cardId: string;
        readonly knew: boolean;
        readonly sessionId?: string | undefined;
      }) {
        const card = catalog.cardById.get(input.cardId);
        if (card === undefined) {
          return yield* new CardNotFound({ cardId: input.cardId });
        }
        const { iso, day } = yield* progressStore.now;
        const stored = (yield* states).get(card.id);
        // A card climbs at most one step per study day, whatever the session.
        const earlierToday = yield* database.run("read today's reviews of the card", (db) =>
          db
            .select({ id: cardReviews.id })
            .from(cardReviews)
            .where(and(eq(cardReviews.cardId, card.id), eq(cardReviews.day, day)))
            .get(),
        );
        const next = nextSchedule(stored, input.knew, day, earlierToday !== undefined);
        const values = {
          contentHash: card.contentHash,
          step: next.step,
          dueOn: next.dueOn,
          reviews: next.reviews,
          lapses: next.lapses,
          lastReviewedAt: iso,
        };
        yield* database.transaction("save card review", (tx) => {
          tx.insert(cardState)
            .values({ cardId: card.id, ...values })
            .onConflictDoUpdate({ target: cardState.cardId, set: values })
            .run();
          tx.insert(cardReviews)
            .values({
              cardId: card.id,
              sessionId: input.sessionId ?? null,
              knew: input.knew,
              reviewedAt: iso,
              day,
            })
            .run();
        });
        return view(card, { ...next, contentHash: card.contentHash });
      });

      const browse = (filter: BrowseFilter) =>
        Effect.gen(function* () {
          const current = yield* states;
          const all = catalog.cards.map((card) => view(card, current.get(card.id)));
          const counts: Record<CardStateName, number> = { new: 0, learning: 0, learned: 0 };
          const matching = all.filter(
            (card) =>
              (filter.topic === null || card.topic === filter.topic) &&
              (filter.type === null || card.type === filter.type),
          );
          for (const card of matching) {
            counts[card.state] += 1;
          }
          const shown = matching.filter(
            (card) => filter.state === null || card.state === filter.state,
          );
          const pages = Math.max(1, Math.ceil(shown.length / BROWSE_PAGE_SIZE));
          const page = Math.min(Math.max(1, filter.page), pages);
          const result: BrowseView = {
            cards: shown.slice((page - 1) * BROWSE_PAGE_SIZE, page * BROWSE_PAGE_SIZE),
            total: shown.length,
            page,
            pageSize: BROWSE_PAGE_SIZE,
            counts,
          };
          return result;
        });

      const views = (cardIds: ReadonlyArray<string>) =>
        Effect.map(states, (current) =>
          cardIds.flatMap((id) => {
            const card = catalog.cardById.get(id);
            return card === undefined ? [] : [view(card, current.get(id))];
          }),
        );

      const lastResults = database
        .run("read last card results", (db) =>
          db
            .select({ cardId: cardReviews.cardId, knew: cardReviews.knew })
            .from(cardReviews)
            .orderBy(asc(cardReviews.reviewedAt), asc(cardReviews.id))
            .all(),
        )
        .pipe(
          Effect.map((rows) => {
            const last = new Map<string, boolean>();
            for (const row of rows) {
              last.set(row.cardId, row.knew);
            }
            return last;
          }),
        );

      const learnedCount = Effect.map(
        states,
        (current) =>
          [...current.values()].filter((state) => cardStateName(state) === "learned").length,
      );

      const reviewedOn = (day: string) =>
        database
          .run("read reviews of a day", (db) =>
            db
              .select({ cardId: cardReviews.cardId })
              .from(cardReviews)
              .where(eq(cardReviews.day, day))
              .all(),
          )
          .pipe(
            Effect.map(
              (rows) =>
                new Set(rows.map((row) => row.cardId).filter((id) => catalog.cardById.has(id)))
                  .size,
            ),
          );

      return Cards.of({ today, review, browse, views, lastResults, learnedCount, reviewedOn });
    }),
  );
}
