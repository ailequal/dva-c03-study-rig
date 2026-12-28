/**
 * Topic and group recaps, and the progress along the study paths.
 *, 3, and 4.8.
 *
 * A recap is a session of kind "recap": a few flashcards, then a few questions.
 * Its card reviews and answers count as normal reviews and attempts.
 */
import { isWithin } from "@study-rig/content";
import { desc, eq } from "drizzle-orm";
import { Context, Effect, Layer, Random, Schema } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { cardReviews, recaps, sessions } from "../db/schema";
import type { RecapTargetKind } from "../db/schema";
import { seededRandom, shuffle } from "../domain/exam";
import { NEW_QUESTION } from "../domain/mastery";
import {
  DAILY_DUE_CARDS,
  DAILY_NEW_CARDS,
  RECAP_FACT_CARDS,
  RECAP_QUESTIONS,
  RECAP_TRAP_CARDS,
  dailyMinutes,
  isThin,
  pickCards,
  pickDailyQuestions,
  pickQuestions,
  recapCompletesTopic,
} from "../domain/recap";
import { CardNotFound, Cards } from "./cards";
import type { CardView } from "./cards";
import { Catalog } from "./catalog";
import type { CatalogCard, CatalogQuestion } from "./catalog";
import { ProgressStore } from "./progress";
import { Quiz, SessionNotFound, SessionOpen } from "./quiz";
import type { SessionView } from "./quiz";
import { SettingsStore, inBankChoice } from "./settings";

/** A recap that the learner starts by choice. "Study now" builds its own target. */
export const RecapTarget = Schema.Struct({
  kind: Schema.Literals(["topic", "group"]),
  /** Topic key, such as `branching/merge`, or the ID of a group, such as `1.2`. */
  target: Schema.String,
});
export type RecapTarget = typeof RecapTarget.Type;

export class RecapTargetNotFound extends Schema.TaggedError<RecapTargetNotFound>()(
  "RecapTargetNotFound",
  { target: Schema.String },
) {}

/** "Study now" found nothing due and nothing new for today. */
export class NothingToStudy extends Schema.TaggedError<NothingToStudy>()("NothingToStudy", {}) {}

/** The size of today's "Study now" session, before it starts. */
export interface DailyPlan {
  readonly cards: number;
  readonly questions: number;
  readonly minutes: number;
}

export class NoRecapContent extends Schema.TaggedError<NoRecapContent>()("NoRecapContent", {
  target: Schema.String,
}) {}

export class NotARecap extends Schema.TaggedError<NotARecap>()("NotARecap", {
  sessionId: Schema.String,
}) {}

export class CardNotInRecap extends Schema.TaggedError<CardNotInRecap>()("CardNotInRecap", {
  cardId: Schema.String,
}) {}

export class CardAlreadyReviewed extends Schema.TaggedError<CardAlreadyReviewed>()(
  "CardAlreadyReviewed",
  { cardId: Schema.String },
) {}

export class RecapFinished extends Schema.TaggedError<RecapFinished>()("RecapFinished", {
  sessionId: Schema.String,
}) {}

export class PathNotFound extends Schema.TaggedError<PathNotFound>()("PathNotFound", {
  pathId: Schema.String,
}) {}

export interface RecapTargetView {
  readonly kind: RecapTargetKind;
  readonly key: string;
  readonly title: string;
}

export interface RecapView {
  readonly id: string;
  readonly target: RecapTargetView;
  /** The topic has less content than a full recap. */
  readonly thin: boolean;
  readonly finishedAt: string | null;
  readonly cards: ReadonlyArray<CardView>;
  /** Knew it or not, per card already reviewed in this recap. */
  readonly cardResults: Readonly<Record<string, boolean>>;
  readonly session: SessionView;
}

export interface RecapResult {
  readonly id: string;
  readonly target: RecapTargetView;
  readonly thin: boolean;
  readonly finishedAt: string;
  readonly questions: number;
  /** Questions answered before the end; fewer than `questions` when it ended early. */
  readonly answered: number;
  readonly correct: number;
  readonly cardsTotal: number;
  /** Cards reviewed before the end; fewer than `cardsTotal` when it ended early. */
  readonly cardsReviewed: number;
  readonly cardsKnown: number;
  readonly missedCards: ReadonlyArray<{
    readonly id: string;
    readonly frontHtml: string;
    readonly topic: string;
    readonly topicTitle: string;
  }>;
  readonly missedQuestions: ReadonlyArray<{
    readonly id: string;
    readonly preview: string;
    readonly topic: { readonly key: string; readonly title: string } | null;
  }>;
  /** For a topic recap: whether it makes the topic done on the study paths. */
  readonly completesTopic: boolean | null;
}

export interface TopicProgress {
  readonly key: string;
  readonly title: string;
  readonly category: string;
  readonly questions: number;
  readonly cards: number;
  readonly lastRecappedAt: string | null;
  readonly done: boolean;
}

export interface PathSummary {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly total: number;
  readonly done: number;
  readonly next: { readonly key: string; readonly title: string } | null;
  readonly active: boolean;
}

export interface PathView extends PathSummary {
  readonly stages: ReadonlyArray<{
    readonly title: string;
    readonly topics: ReadonlyArray<TopicProgress & { readonly pathTitle: string }>;
  }>;
}

export interface ChooserView {
  readonly topics: ReadonlyArray<TopicProgress>;
  readonly groups: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly questions: number;
    readonly cards: number;
    readonly lastRecappedAt: string | null;
  }>;
  readonly paths: ReadonlyArray<PathSummary>;
}

interface RecapConfig {
  readonly targetKind: RecapTargetKind;
  readonly target: string;
  readonly thin: boolean;
}

const isRecapConfig = (
  value: Record<string, unknown>,
): value is Record<string, unknown> & RecapConfig =>
  (value["targetKind"] === "topic" ||
    value["targetKind"] === "group" ||
    value["targetKind"] === "daily") &&
  typeof value["target"] === "string" &&
  typeof value["thin"] === "boolean";

type RecapError =
  | DatabaseError
  | SessionNotFound
  | NotARecap
  | RecapFinished
  | CardNotInRecap
  | CardAlreadyReviewed
  | CardNotFound;

export class Recaps extends Context.Service<
  Recaps,
  {
    readonly start: (
      target: RecapTarget,
    ) => Effect.Effect<string, DatabaseError | RecapTargetNotFound | NoRecapContent>;
    /** Starts today's "Study now" session. */
    readonly startDaily: Effect.Effect<string, DatabaseError | NothingToStudy>;
    readonly dailyPlan: Effect.Effect<DailyPlan, DatabaseError>;
    readonly get: (
      sessionId: string,
    ) => Effect.Effect<RecapView, DatabaseError | SessionNotFound | NotARecap>;
    readonly reviewCard: (input: {
      readonly sessionId: string;
      readonly cardId: string;
      readonly knew: boolean;
    }) => Effect.Effect<CardView, RecapError>;
    readonly finish: (
      sessionId: string,
    ) => Effect.Effect<RecapResult, DatabaseError | SessionNotFound | NotARecap>;
    readonly result: (
      sessionId: string,
    ) => Effect.Effect<RecapResult, DatabaseError | SessionNotFound | NotARecap | SessionOpen>;
    readonly chooser: Effect.Effect<ChooserView, DatabaseError>;
    readonly paths: Effect.Effect<ReadonlyArray<PathSummary>, DatabaseError>;
    readonly path: (pathId: string) => Effect.Effect<PathView, DatabaseError | PathNotFound>;
  }
>()("web/Recaps") {
  static readonly layer = Layer.effect(
    Recaps,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const groupLabel = catalog.outline.levels[catalog.outline.groupLevel - 1]?.label ?? "Topic";
      const database = yield* Database;
      const cards = yield* Cards;
      const quiz = yield* Quiz;
      const progressStore = yield* ProgressStore;
      const settingsStore = yield* SettingsStore;

      const groupTitle = (groupId: string): string | undefined =>
        catalog.outline.groups.find((group) => group.id === groupId)?.title;

      const describe = (kind: RecapTargetKind, key: string): RecapTargetView | undefined => {
        if (kind === "daily") {
          return { kind, key, title: "Today's study" };
        }
        if (kind === "topic") {
          const topic = catalog.topicByKey.get(key);
          return topic === undefined ? undefined : { kind, key, title: topic.title };
        }
        const title = groupTitle(key);
        return title === undefined
          ? undefined
          : { kind, key, title: `${groupLabel} ${key}: ${title}` };
      };

      /** The cards and questions that a recap of the target may use. */
      const contentOf = (kind: RecapTargetKind, key: string) => {
        if (kind === "topic") {
          return {
            cards: catalog.cards.filter((card) => card.topic === key),
            questions: catalog.questions.filter(
              (question) => question.topic?.key === key && question.status !== "legacy",
            ),
          };
        }
        const topics = new Set(
          catalog.topics
            .filter((topic) => topic.objectives.some((objective) => isWithin(objective, key)))
            .map((topic) => topic.key),
        );
        return {
          cards: catalog.cards.filter((card) => topics.has(card.topic)),
          questions: catalog.questions.filter(
            (question) => question.groupId === key && question.eligible,
          ),
        };
      };

      const start = Effect.fn("Recaps.start")(function* (target: RecapTarget) {
        const described = describe(target.kind, target.target);
        if (described === undefined) {
          return yield* new RecapTargetNotFound({ target: target.target });
        }
        const content = contentOf(target.kind, target.target);
        const random = seededRandom(yield* Random.next);
        const randomOrder = <B>(list: ReadonlyArray<B>): ReadonlyArray<B> => shuffle(list, random);
        const last = yield* cards.lastResults;
        const progress = yield* progressStore.progress;
        const candidates = (type: CatalogCard["type"]) =>
          content.cards
            .filter((card) => card.type === type)
            .map((card) => ({ id: card.id, lastKnew: last.get(card.id) ?? null }));
        const traps = pickCards(candidates("trap"), RECAP_TRAP_CARDS, randomOrder);
        const facts = pickCards(candidates("fact"), RECAP_FACT_CARDS, randomOrder);
        const questionIds = pickQuestions(
          content.questions.map((question) => ({
            id: question.id,
            state: (progress.get(question.id) ?? NEW_QUESTION).state,
          })),
          RECAP_QUESTIONS,
          randomOrder,
        );
        if (traps.length + facts.length + questionIds.length === 0) {
          return yield* new NoRecapContent({ target: target.target });
        }
        const { iso } = yield* progressStore.now;
        const id = crypto.randomUUID();
        const config: RecapConfig = {
          targetKind: target.kind,
          target: target.target,
          thin: isThin(traps.length, facts.length, questionIds.length),
        };
        yield* database.run("create recap", (db) =>
          db
            .insert(sessions)
            .values({
              id,
              kind: "recap",
              config: { ...config },
              questionIds,
              cardIds: [...traps, ...facts],
              startedAt: iso,
            })
            .run(),
        );
        return id;
      });

      const loadRecap = (sessionId: string) =>
        Effect.gen(function* () {
          const row = yield* database.run("read recap", (db) =>
            db.select().from(sessions).where(eq(sessions.id, sessionId)).get(),
          );
          if (row === undefined) {
            return yield* new SessionNotFound({ sessionId });
          }
          if (row.kind !== "recap" || !isRecapConfig(row.config)) {
            return yield* new NotARecap({ sessionId });
          }
          const target = describe(row.config.targetKind, row.config.target) ?? {
            kind: row.config.targetKind,
            key: row.config.target,
            title: row.config.target,
          };
          return { row, config: row.config, target };
        });

      const cardResultsOf = (sessionId: string) =>
        database
          .run("read recap card reviews", (db) =>
            db
              .select({ cardId: cardReviews.cardId, knew: cardReviews.knew })
              .from(cardReviews)
              .where(eq(cardReviews.sessionId, sessionId))
              .all(),
          )
          .pipe(
            Effect.map((rows) => {
              const results: Record<string, boolean> = {};
              for (const row of rows) {
                results[row.cardId] = row.knew;
              }
              return results;
            }),
          );

      const get = Effect.fn("Recaps.get")(function* (sessionId: string) {
        const recap = yield* loadRecap(sessionId);
        const view: RecapView = {
          id: recap.row.id,
          target: recap.target,
          thin: recap.config.thin,
          finishedAt: recap.row.finishedAt,
          cards: yield* cards.views(recap.row.cardIds),
          cardResults: yield* cardResultsOf(sessionId),
          session: yield* quiz.get(sessionId),
        };
        return view;
      });

      const reviewCard = Effect.fn("Recaps.reviewCard")(function* (input: {
        readonly sessionId: string;
        readonly cardId: string;
        readonly knew: boolean;
      }) {
        const recap = yield* loadRecap(input.sessionId);
        if (recap.row.finishedAt !== null) {
          return yield* new RecapFinished({ sessionId: input.sessionId });
        }
        if (!recap.row.cardIds.includes(input.cardId)) {
          return yield* new CardNotInRecap({ cardId: input.cardId });
        }
        if ((yield* cardResultsOf(input.sessionId))[input.cardId] !== undefined) {
          return yield* new CardAlreadyReviewed({ cardId: input.cardId });
        }
        return yield* cards.review(input);
      });

      const buildResult = (sessionId: string) =>
        Effect.gen(function* () {
          const recap = yield* loadRecap(sessionId);
          const session = yield* quiz.get(sessionId);
          const cardResults = yield* cardResultsOf(sessionId);
          const cardViews = yield* cards.views(recap.row.cardIds);
          const questions = session.questions.length;
          const correct = session.questions.filter(
            (question) => session.feedback[question.id]?.correct === true,
          ).length;
          // A session ended early has steps it never reached: they are not mistakes.
          const result: RecapResult = {
            id: sessionId,
            target: recap.target,
            thin: recap.config.thin,
            finishedAt: recap.row.finishedAt ?? recap.row.startedAt,
            questions,
            answered: session.questions.filter(
              (question) => session.feedback[question.id] !== undefined,
            ).length,
            correct,
            cardsTotal: cardViews.length,
            cardsReviewed: cardViews.filter((card) => cardResults[card.id] !== undefined).length,
            cardsKnown: cardViews.filter((card) => cardResults[card.id] === true).length,
            missedCards: cardViews
              .filter((card) => cardResults[card.id] === false)
              .map((card) => ({
                id: card.id,
                frontHtml: card.frontHtml,
                topic: card.topic,
                topicTitle: card.topicTitle,
              })),
            missedQuestions: session.questions
              .filter((question) => session.feedback[question.id]?.correct === false)
              .map((question) => {
                const full = catalog.byId.get(question.id);
                return {
                  id: question.id,
                  preview: full?.stemPreview ?? "",
                  topic: full?.topic ?? null,
                };
              }),
            completesTopic:
              recap.config.targetKind === "topic"
                ? recapCompletesTopic({
                    questions,
                    correct,
                    cards: cardViews.length,
                    cardsKnown: cardViews.filter((card) => cardResults[card.id] === true).length,
                  })
                : null,
          };
          return result;
        });

      const finish = Effect.fn("Recaps.finish")(function* (sessionId: string) {
        const recap = yield* loadRecap(sessionId);
        if (recap.row.finishedAt === null) {
          yield* quiz.finish(sessionId).pipe(Effect.catchTag("SessionOpen", () => Effect.void));
        }
        const result = yield* buildResult(sessionId);
        // Finishing the session and storing the recap are two writes. A recap that
        // lost the second one gets its row here, so the topic can still become done.
        const stored = yield* database.run("read recap", (db) =>
          db.select({ id: recaps.id }).from(recaps).where(eq(recaps.sessionId, sessionId)).get(),
        );
        if (stored === undefined) {
          yield* database.run("store recap", (db) =>
            db
              .insert(recaps)
              .values({
                sessionId,
                targetKind: recap.config.targetKind,
                target: recap.config.target,
                questions: result.questions,
                correct: result.correct,
                cards: result.cardsTotal,
                cardsKnown: result.cardsKnown,
                doneAt: result.finishedAt,
              })
              .run(),
          );
        }
        return result;
      });

      const result = Effect.fn("Recaps.result")(function* (sessionId: string) {
        const recap = yield* loadRecap(sessionId);
        if (recap.row.finishedAt === null) {
          return yield* new SessionOpen({ sessionId });
        }
        return yield* buildResult(sessionId);
      });

      /** Last recap time and "done" per topic, and last recap time per group. */
      const recapHistory = Effect.gen(function* () {
        const rows = yield* database.run("read recaps", (db) =>
          db.select().from(recaps).orderBy(desc(recaps.doneAt)).all(),
        );
        const last = new Map<string, string>();
        const done = new Set<string>();
        for (const row of rows) {
          const key = `${row.targetKind}:${row.target}`;
          if (!last.has(key)) {
            last.set(key, row.doneAt);
          }
          if (row.targetKind === "topic" && recapCompletesTopic(row)) {
            done.add(row.target);
          }
        }
        return { last, done };
      });

      const topicProgress = (
        key: string,
        history: { readonly last: ReadonlyMap<string, string>; readonly done: ReadonlySet<string> },
      ): TopicProgress | undefined => {
        const topic = catalog.topicByKey.get(key);
        if (topic === undefined) {
          return undefined;
        }
        const content = contentOf("topic", key);
        return {
          key,
          title: topic.title,
          category: topic.category,
          questions: content.questions.length,
          cards: content.cards.length,
          lastRecappedAt: history.last.get(`topic:${key}`) ?? null,
          done: history.done.has(key),
        };
      };

      const summarize = (
        studyPath: (typeof catalog.paths)[number],
        history: { readonly last: ReadonlyMap<string, string>; readonly done: ReadonlySet<string> },
        activePath: string | null,
      ): PathView => {
        const stages = studyPath.stages.map((stage) => ({
          title: stage.title,
          topics: stage.topics.flatMap((topic) => {
            const progress = topicProgress(topic.key, history);
            return progress === undefined ? [] : [{ ...progress, pathTitle: topic.title }];
          }),
        }));
        const all = stages.flatMap((stage) => stage.topics);
        const next = all.find((topic) => !topic.done);
        return {
          id: studyPath.id,
          title: studyPath.title,
          description: studyPath.description,
          total: all.length,
          done: all.filter((topic) => topic.done).length,
          next: next === undefined ? null : { key: next.key, title: next.title },
          active: activePath === studyPath.id,
          stages,
        };
      };

      const paths = Effect.gen(function* () {
        const history = yield* recapHistory;
        const settings = yield* settingsStore.get;
        return catalog.paths.map((studyPath) => {
          const { stages: _stages, ...summary } = summarize(
            studyPath,
            history,
            settings.activePath,
          );
          return summary;
        });
      });

      const path = Effect.fn("Recaps.path")(function* (pathId: string) {
        const studyPath = catalog.paths.find((entry) => entry.id === pathId);
        if (studyPath === undefined) {
          return yield* new PathNotFound({ pathId });
        }
        const settings = yield* settingsStore.get;
        return summarize(studyPath, yield* recapHistory, settings.activePath);
      });

      const chooser = Effect.gen(function* () {
        const history = yield* recapHistory;
        const view: ChooserView = {
          topics: catalog.topics.flatMap((topic) => {
            const progress = topicProgress(topic.key, history);
            return progress === undefined ? [] : [progress];
          }),
          groups: catalog.outline.groups.map((group) => {
            const content = contentOf("group", group.id);
            return {
              id: group.id,
              title: group.title,
              questions: content.questions.length,
              cards: content.cards.length,
              lastRecappedAt: history.last.get(`group:${group.id}`) ?? null,
            };
          }),
          paths: yield* paths,
        };
        return view;
      });

      /**
       * The cards and questions of today's session..
       * `order` shuffles the fill-in questions; the counts do not depend on it.
       */
      const planToday = (order: <B>(list: ReadonlyArray<B>) => ReadonlyArray<B>) =>
        Effect.gen(function* () {
          const today = yield* cards.today;
          const dueCards = today.queue.slice(0, Math.min(today.dueCount, DAILY_DUE_CARDS));
          const newCards = today.queue
            .slice(today.dueCount)
            .filter((card) => card.state === "new")
            .slice(0, DAILY_NEW_CARDS);
          const progress = yield* progressStore.progress;
          const { defaultBank } = yield* settingsStore.get;
          // New questions follow the default question set of the settings.
          const neverAnswered = (question: CatalogQuestion) =>
            question.eligible &&
            !progress.has(question.id) &&
            inBankChoice(defaultBank, catalog.banks, question.bank);
          const next = (yield* paths).find((entry) => entry.active)?.next ?? null;
          const questionIds = pickDailyQuestions(
            {
              due: yield* quiz.due,
              pathTopic:
                next === null
                  ? []
                  : catalog.questions
                      .filter(
                        (question) => question.topic?.key === next.key && neverAnswered(question),
                      )
                      .map((question) => question.id),
              fresh: catalog.questions.filter(neverAnswered).map((question) => question.id),
            },
            order,
          );
          return {
            day: today.day,
            cardIds: [...dueCards, ...newCards].map((card) => card.id),
            questionIds,
          };
        });

      const dailyPlan = Effect.gen(function* () {
        const plan = yield* planToday((list) => list);
        const size: DailyPlan = {
          cards: plan.cardIds.length,
          questions: plan.questionIds.length,
          minutes: dailyMinutes(plan.cardIds.length, plan.questionIds.length),
        };
        return size;
      });

      const startDaily = Effect.gen(function* () {
        const random = seededRandom(yield* Random.next);
        const plan = yield* planToday((list) => shuffle(list, random));
        if (plan.cardIds.length + plan.questionIds.length === 0) {
          return yield* new NothingToStudy();
        }
        const { iso } = yield* progressStore.now;
        const id = crypto.randomUUID();
        const config: RecapConfig = { targetKind: "daily", target: plan.day, thin: false };
        yield* database.run("create the daily session", (db) =>
          db
            .insert(sessions)
            .values({
              id,
              kind: "recap",
              config: { ...config },
              questionIds: plan.questionIds,
              cardIds: plan.cardIds,
              startedAt: iso,
            })
            .run(),
        );
        return id;
      });

      return Recaps.of({
        start,
        startDaily,
        dailyPlan,
        get,
        reviewCard,
        finish,
        result,
        chooser,
        paths,
        path,
      });
    }),
  );
}
