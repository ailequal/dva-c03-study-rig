/**
 * Quiz sessions: practice, exam simulation, mistakes review, and due questions.
 * (quiz runner behavior), 3, 4.1, 4.5, and 4.10.
 *
 * The correct answer of a question never leaves the server before the learner
 * has answered it in practice, or before the exam is finished.
 */
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Random, Schema } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { attempts, sessions } from "../db/schema";
import type { SessionKind } from "../db/schema";
import { drawExam, examSize, seededRandom } from "../domain/exam";
import { NEW_QUESTION } from "../domain/mastery";
import { addDays } from "../domain/cards";
import { keepsOptionOrder, optionOrder } from "../domain/options";
import { dueQuestions, schedulesByQuestion } from "../domain/review";
import type { ReviewSchedule } from "../domain/review";
import { isCorrect, normalizeSelection } from "../domain/scoring";
import { Catalog } from "./catalog";
import type { Bank, CatalogQuestion } from "./catalog";
import { ProgressStore } from "./progress";
import { BankChoice, SettingsStore, inBankChoice } from "./settings";

export const QUIZ_MODES = ["practice", "exam", "mistakes", "review"] as const;
export const QUIZ_FILTERS = ["all", "new", "wrong", "bookmarked"] as const;

/** The ID of an outline item at any level: `2`, `2.1`, `2.1.3`. */
const OutlineId = Schema.String.pipe(Schema.check(Schema.isPattern(/^\d+(\.\d+)*$/)));

export const QuizConfig = Schema.Struct({
  mode: Schema.Literals(QUIZ_MODES),
  bank: BankChoice,
  /** IDs of groups, the tiles of the home page, such as "1.2". Empty means every group. */
  groups: Schema.Array(OutlineId),
  /** IDs of objectives, such as "1.2.3". Empty means every objective of the chosen groups. */
  objectives: Schema.Array(OutlineId),
  filter: Schema.Literals(QUIZ_FILTERS),
  /** Only questions with a code or configuration block in the stem. */
  snippetOnly: Schema.Boolean,
  count: Schema.Int.pipe(Schema.check(Schema.isBetween({ minimum: 1, maximum: 200 }))),
});
export type QuizConfig = typeof QuizConfig.Type;

/** Extra time after the exam deadline before an open exam is closed on the server. */
const DEADLINE_GRACE_MS = 60_000;

export class SessionNotFound extends Schema.TaggedError<SessionNotFound>()("SessionNotFound", {
  sessionId: Schema.String,
}) {}

export class QuestionNotInSession extends Schema.TaggedError<QuestionNotInSession>()(
  "QuestionNotInSession",
  {
    questionId: Schema.String,
  },
) {}

export class AnswerLocked extends Schema.TaggedError<AnswerLocked>()("AnswerLocked", {
  questionId: Schema.String,
}) {}

export class SessionFinished extends Schema.TaggedError<SessionFinished>()("SessionFinished", {
  sessionId: Schema.String,
}) {}

export class SessionOpen extends Schema.TaggedError<SessionOpen>()("SessionOpen", {
  sessionId: Schema.String,
}) {}

export class NoMatchingQuestions extends Schema.TaggedError<NoMatchingQuestions>()(
  "NoMatchingQuestions",
  {},
) {}

/** An exam of unseen questions only, when a domain has too few of them left. */
export class NotEnoughUnseen extends Schema.TaggedError<NotEnoughUnseen>()("NotEnoughUnseen", {
  reason: Schema.String,
}) {}

export class EmptyAnswer extends Schema.TaggedError<EmptyAnswer>()("EmptyAnswer", {
  questionId: Schema.String,
}) {}

/** A question as shown before it is answered: no answer, no explanation. */
export interface PublicQuestion {
  readonly id: string;
  readonly bank: Bank;
  readonly bankLabel: string;
  readonly stemHtml: string;
  readonly options: CatalogQuestion["options"];
  /** How many options to select. */
  readonly selections: number;
  readonly domainId: string | null;
  readonly groupId: string | null;
}

/** What the learner sees after answering in practice. */
export interface Feedback {
  readonly correct: boolean;
  readonly answer: ReadonlyArray<string>;
  readonly explanationHtml: string;
  readonly noteHtml: string | null;
  readonly topic: CatalogQuestion["topic"];
  readonly reference: CatalogQuestion["reference"];
}

export interface SessionView {
  readonly id: string;
  readonly kind: SessionKind;
  readonly startedAt: string;
  readonly deadlineAt: string | null;
  readonly finishedAt: string | null;
  readonly questions: ReadonlyArray<PublicQuestion>;
  /** Selected letters per answered question. */
  readonly answers: Readonly<Record<string, ReadonlyArray<string>>>;
  /** Feedback per answered question, in practice and mistakes review only. */
  readonly feedback: Readonly<Record<string, Feedback>>;
  readonly marked: ReadonlyArray<string>;
}

export interface SessionResult {
  readonly id: string;
  readonly kind: SessionKind;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly total: number;
  readonly answered: number;
  readonly correct: number;
  /** Correct answers divided by questions (exam) or by answered questions (practice). */
  readonly score: number;
  readonly passScore: number;
  readonly domains: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly correct: number;
    readonly total: number;
  }>;
  readonly items: ReadonlyArray<{
    readonly questionId: string;
    readonly bankLabel: string;
    readonly groupId: string | null;
    readonly selected: ReadonlyArray<string>;
    readonly answer: ReadonlyArray<string>;
    readonly correct: boolean;
    readonly answered: boolean;
  }>;
}

/**
 * A question as a session shows it. With shuffling on, the options appear in the
 * order of this session; they keep their letters..
 */
const toPublic = (
  question: CatalogQuestion,
  sessionId: string,
  shuffled: boolean,
): PublicQuestion => ({
  id: question.id,
  bank: question.bank,
  bankLabel: question.bankLabel,
  stemHtml: question.stemHtml,
  options:
    shuffled && !keepsOptionOrder(question.options.map((option) => stripTags(option.html)))
      ? optionOrder(
          question.options.map((option) => option.letter),
          `${sessionId}:${question.id}`,
        ).flatMap((letter) => question.options.filter((option) => option.letter === letter))
      : question.options,
  selections: question.answer.length,
  domainId: question.domainId,
  groupId: question.groupId,
});

const stripTags = (html: string): string => html.replace(/<[^>]+>/g, "");

const toFeedback = (question: CatalogQuestion, correct: boolean): Feedback => ({
  correct,
  answer: question.answer,
  explanationHtml: question.explanationHtml,
  noteHtml: question.noteHtml,
  topic: question.topic,
  reference: question.reference,
});

const splitSelection = (selected: string): ReadonlyArray<string> =>
  selected === "" ? [] : selected.split(",");

type QuizError =
  | DatabaseError
  | SessionNotFound
  | QuestionNotInSession
  | AnswerLocked
  | EmptyAnswer
  | SessionFinished;

/** How many questions are due for review, now and next. */
export interface ReviewSummary {
  readonly dueToday: number;
  readonly dueTomorrow: number;
  /** Questions with a review schedule. */
  readonly scheduled: number;
  /** The first day after today with a due question, or null. */
  readonly nextDueOn: string | null;
}

export class Quiz extends Context.Service<
  Quiz,
  {
    /** Review schedules of the answered questions that may be reviewed. */
    readonly schedules: Effect.Effect<ReadonlyMap<string, ReviewSchedule>, DatabaseError>;
    /** The questions due today, in review order. */
    readonly due: Effect.Effect<ReadonlyArray<string>, DatabaseError>;
    readonly reviewSummary: Effect.Effect<ReviewSummary, DatabaseError>;
    /**
     * Closes every exam whose time ran out, then returns the exam still in
     * progress, if any, so a learner who left its page can go back to it.
     */
    readonly openExam: Effect.Effect<
      { readonly id: string; readonly deadlineAt: string } | null,
      DatabaseError
    >;
    /** Number of questions that match a configuration, before the session size is applied. */
    readonly count: (config: QuizConfig) => Effect.Effect<number, DatabaseError>;
    readonly create: (
      config: QuizConfig,
    ) => Effect.Effect<string, DatabaseError | NoMatchingQuestions | NotEnoughUnseen>;
    readonly get: (
      sessionId: string,
    ) => Effect.Effect<SessionView, DatabaseError | SessionNotFound>;
    readonly answer: (input: {
      readonly sessionId: string;
      readonly questionId: string;
      readonly selected: ReadonlyArray<string>;
      readonly durationMs: number;
    }) => Effect.Effect<{ readonly saved: true; readonly feedback: Feedback | null }, QuizError>;
    readonly setMarked: (input: {
      readonly sessionId: string;
      readonly questionId: string;
      readonly marked: boolean;
    }) => Effect.Effect<ReadonlyArray<string>, QuizError>;
    readonly finish: (
      sessionId: string,
    ) => Effect.Effect<SessionResult, DatabaseError | SessionNotFound | SessionOpen>;
    readonly result: (
      sessionId: string,
    ) => Effect.Effect<SessionResult, DatabaseError | SessionNotFound | SessionOpen>;
  }
>()("web/Quiz") {
  static readonly layer = Layer.effect(
    Quiz,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const domainWord = (catalog.outline.levels[0]?.label ?? "domain").toLowerCase();
      const database = yield* Database;
      const progressStore = yield* ProgressStore;
      const settingsStore = yield* SettingsStore;

      /** Questions that a practice or mistakes configuration may use, before shuffling. */
      const candidates = (config: QuizConfig) =>
        Effect.gen(function* () {
          const settings = yield* settingsStore.get;
          const progress = yield* progressStore.progress;
          const marks = yield* progressStore.marks;
          return catalog.questions.filter((question) => {
            if (question.status === "legacy") {
              return false;
            }
            if (question.background && !settings.includeBackground) {
              return false;
            }
            if (!inBankChoice(config.bank, catalog.banks, question.bank)) {
              return false;
            }
            if (
              config.groups.length > 0 &&
              (question.groupId === null || !config.groups.includes(question.groupId))
            ) {
              return false;
            }
            if (config.objectives.length > 0 && !config.objectives.includes(question.objective)) {
              return false;
            }
            if (config.snippetOnly && !question.hasSnippet) {
              return false;
            }
            const entry = progress.get(question.id) ?? NEW_QUESTION;
            if (config.mode === "mistakes") {
              return entry.lastCorrect === false;
            }
            if (config.filter === "new") {
              return entry.attempts === 0;
            }
            if (config.filter === "wrong") {
              return entry.wrong > 0;
            }
            if (config.filter === "bookmarked") {
              return marks.get(question.id)?.bookmarked === true;
            }
            return true;
          });
        });

      /** A question that the review may ask: it exists, is not legacy, and follows the background setting. */
      const reviewable = Effect.gen(function* () {
        const settings = yield* settingsStore.get;
        return (questionId: string): boolean => {
          const question = catalog.byId.get(questionId);
          return (
            question !== undefined &&
            question.status !== "legacy" &&
            (settings.includeBackground || !question.background)
          );
        };
      });

      const schedules = Effect.gen(function* () {
        const include = yield* reviewable;
        const all = schedulesByQuestion(yield* progressStore.attempts);
        return new Map([...all].filter(([id]) => include(id)));
      });

      const due = Effect.gen(function* () {
        const { day } = yield* progressStore.now;
        return dueQuestions(yield* schedules, day);
      });

      const reviewSummary = Effect.gen(function* () {
        const { day } = yield* progressStore.now;
        const all = yield* schedules;
        const tomorrow = addDays(day, 1);
        const later = [...all.values()]
          .map((schedule) => schedule.dueOn)
          .filter((dueOn) => dueOn > day)
          .toSorted();
        const summary: ReviewSummary = {
          dueToday: dueQuestions(all, day).length,
          dueTomorrow: [...all.values()].filter((schedule) => schedule.dueOn === tomorrow).length,
          scheduled: all.size,
          nextDueOn: later[0] ?? null,
        };
        return summary;
      });

      /** Questions an exam may draw. With the filter "new", only questions never answered. */
      const examPool = (config: QuizConfig) =>
        Effect.gen(function* () {
          const progress = config.filter === "new" ? yield* progressStore.progress : null;
          return catalog.questions
            .filter(
              (question) =>
                question.eligible &&
                question.domainId !== null &&
                (progress === null || !progress.has(question.id)),
            )
            .map((question) => ({ id: question.id, domain: question.domainId ?? "" }));
        });

      const count = (config: QuizConfig) =>
        config.mode === "exam"
          ? Effect.map(examPool(config), (pool) => examSize(catalog.exam.distribution, pool))
          : config.mode === "review"
            ? Effect.map(due, (list) => list.length)
            : Effect.map(candidates(config), (list) => list.length);

      const create = Effect.fn("Quiz.create")(function* (config: QuizConfig) {
        const { iso } = yield* progressStore.now;
        let questionIds: ReadonlyArray<string>;
        let deadlineAt: string | null = null;
        if (config.mode === "exam") {
          // An exam left open and out of time counts as the previous one.
          yield* openExam;
          const previous = yield* database.run("read previous exam", (db) =>
            db
              .select({ questionIds: sessions.questionIds })
              .from(sessions)
              .where(and(eq(sessions.kind, "exam"), isNotNull(sessions.finishedAt)))
              .orderBy(desc(sessions.startedAt))
              .limit(1)
              .get(),
          );
          const random = seededRandom(yield* Random.next);
          const drawn = drawExam(
            catalog.exam.distribution,
            yield* examPool(config),
            new Set(previous?.questionIds ?? []),
            random,
          );
          if (config.filter === "new" && drawn.missing.length > 0) {
            return yield* new NotEnoughUnseen({
              reason: `Not enough questions you have never answered for a full exam: ${drawn.missing
                .map(([domain, short]) => `${domainWord} ${domain} is ${short} short`)
                .join(
                  ", ",
                )}. Turn off "Only questions I have never answered" to take a regular exam.`,
            });
          }
          questionIds = drawn.ids;
          deadlineAt = new Date(Date.parse(iso) + catalog.exam.minutes * 60_000).toISOString();
        } else if (config.mode === "review") {
          // Due questions keep their review order: the most overdue come first.
          questionIds = (yield* due).slice(0, config.count);
        } else {
          const shuffled = yield* Random.shuffle(yield* candidates(config));
          questionIds = shuffled.slice(0, config.count).map((question) => question.id);
        }
        if (questionIds.length === 0) {
          return yield* new NoMatchingQuestions();
        }
        const id = crypto.randomUUID();
        yield* database.run("create session", (db) =>
          db
            .insert(sessions)
            .values({
              id,
              kind: config.mode,
              config: { ...config },
              questionIds,
              markedIds: [],
              startedAt: iso,
              deadlineAt,
            })
            .run(),
        );
        return id;
      });

      const loadSession = (sessionId: string) =>
        Effect.gen(function* () {
          const row = yield* database.run("read session", (db) =>
            db.select().from(sessions).where(eq(sessions.id, sessionId)).get(),
          );
          if (row === undefined) {
            return yield* new SessionNotFound({ sessionId });
          }
          return row;
        });

      const sessionAttempts = (sessionId: string) =>
        database.run("read session answers", (db) =>
          db.select().from(attempts).where(eq(attempts.sessionId, sessionId)).all(),
        );

      const questionOf = (id: string): CatalogQuestion | undefined => catalog.byId.get(id);

      const buildResult = (row: typeof sessions.$inferSelect) =>
        Effect.gen(function* () {
          const answers = new Map(
            (yield* sessionAttempts(row.id)).map((attempt) => [attempt.questionId, attempt]),
          );
          const items = row.questionIds.flatMap((questionId) => {
            const question = questionOf(questionId);
            if (question === undefined) {
              return [];
            }
            const attempt = answers.get(questionId);
            const selected = attempt === undefined ? [] : splitSelection(attempt.selected);
            return [
              {
                questionId,
                bankLabel: question.bankLabel,
                groupId: question.groupId,
                domainId: question.domainId,
                selected,
                answer: question.answer,
                correct: attempt?.correct === true,
                answered: selected.length > 0,
              },
            ];
          });
          const answered = items.filter((item) => item.answered).length;
          const correct = items.filter((item) => item.correct).length;
          const total = items.length;
          const denominator = row.kind === "exam" ? total : answered;
          const domains = catalog.outline.domains
            .map((domain) => {
              // Same rule as the score: an exam counts every question, the other
              // sessions only the answered ones.
              const inDomain = items.filter(
                (item) => item.domainId === domain.id && (row.kind === "exam" || item.answered),
              );
              return {
                id: domain.id,
                title: domain.title,
                correct: inDomain.filter((item) => item.correct).length,
                total: inDomain.length,
              };
            })
            .filter((domain) => domain.total > 0);
          const result: SessionResult = {
            id: row.id,
            kind: row.kind,
            startedAt: row.startedAt,
            finishedAt: row.finishedAt ?? row.startedAt,
            total,
            answered,
            correct,
            score: denominator === 0 ? 0 : correct / denominator,
            passScore: catalog.exam.passScore,
            domains,
            items: items.map(({ domainId: _domain, ...item }) => item),
          };
          return result;
        });

      /** Finishes a session. An exam that ran out of time ends at its deadline, not later. */
      const finishRow = (row: typeof sessions.$inferSelect, endedAt?: string) =>
        Effect.gen(function* () {
          if (row.finishedAt !== null) {
            return yield* buildResult(row);
          }
          const now = yield* progressStore.now;
          const day = now.day;
          const iso = endedAt ?? now.iso;
          if (row.kind === "exam") {
            const answered = new Set(
              (yield* sessionAttempts(row.id)).map((attempt) => attempt.questionId),
            );
            const missing = row.questionIds.filter((questionId) => !answered.has(questionId));
            if (missing.length > 0) {
              yield* database.run("record unanswered", (db) =>
                db
                  .insert(attempts)
                  .values(
                    missing.map((questionId) => ({
                      sessionId: row.id,
                      questionId,
                      selected: "",
                      correct: false,
                      durationMs: 0,
                      answeredAt: iso,
                      day,
                    })),
                  )
                  .run(),
              );
            }
          }
          const finished = { ...row, finishedAt: iso };
          const result = yield* buildResult(finished);
          yield* database.run("finish session", (db) =>
            db
              .update(sessions)
              .set({ finishedAt: iso, score: result.score })
              .where(eq(sessions.id, row.id))
              .run(),
          );
          return result;
        });

      /** Closes an exam whose time ran out, so its result is available. */
      const closeExpired = (row: typeof sessions.$inferSelect) =>
        Effect.gen(function* () {
          if (row.kind !== "exam" || row.finishedAt !== null || row.deadlineAt === null) {
            return row;
          }
          const now = yield* Clock.currentTimeMillis;
          if (now <= Date.parse(row.deadlineAt) + DEADLINE_GRACE_MS) {
            return row;
          }
          yield* finishRow(row, row.deadlineAt);
          return yield* loadSession(row.id);
        });

      const openExam = Effect.gen(function* () {
        const open = yield* database.run("read open exams", (db) =>
          db
            .select()
            .from(sessions)
            .where(and(eq(sessions.kind, "exam"), isNull(sessions.finishedAt)))
            .orderBy(desc(sessions.startedAt))
            .all(),
        );
        let current: { readonly id: string; readonly deadlineAt: string } | null = null;
        for (const row of open) {
          // The row was just read, so it exists; a vanished row is left as it was.
          const checked = yield* closeExpired(row).pipe(
            Effect.catchTag("SessionNotFound", () => Effect.succeed(row)),
          );
          if (current === null && checked.finishedAt === null && checked.deadlineAt !== null) {
            current = { id: checked.id, deadlineAt: checked.deadlineAt };
          }
        }
        return current;
      });

      const get = Effect.fn("Quiz.get")(function* (sessionId: string) {
        const row = yield* closeExpired(yield* loadSession(sessionId));
        const { shuffleOptions } = yield* settingsStore.get;
        const rows = yield* sessionAttempts(sessionId);
        const answers: Record<string, ReadonlyArray<string>> = {};
        const feedback: Record<string, Feedback> = {};
        for (const attempt of rows) {
          const selected = splitSelection(attempt.selected);
          if (selected.length === 0) {
            continue;
          }
          answers[attempt.questionId] = selected;
          const question = questionOf(attempt.questionId);
          if (row.kind !== "exam" && question !== undefined) {
            feedback[attempt.questionId] = toFeedback(question, attempt.correct);
          }
        }
        const view: SessionView = {
          id: row.id,
          kind: row.kind,
          startedAt: row.startedAt,
          deadlineAt: row.deadlineAt,
          finishedAt: row.finishedAt,
          questions: row.questionIds.flatMap((id) => {
            const question = questionOf(id);
            return question === undefined ? [] : [toPublic(question, row.id, shuffleOptions)];
          }),
          answers,
          feedback,
          marked: row.markedIds,
        };
        return view;
      });

      const openSessionQuestion = (sessionId: string, questionId: string) =>
        Effect.gen(function* () {
          const row = yield* closeExpired(yield* loadSession(sessionId));
          if (row.finishedAt !== null) {
            return yield* new SessionFinished({ sessionId });
          }
          const question = questionOf(questionId);
          if (!row.questionIds.includes(questionId) || question === undefined) {
            return yield* new QuestionNotInSession({ questionId });
          }
          return { row, question };
        });

      const answer = Effect.fn("Quiz.answer")(function* (input: {
        readonly sessionId: string;
        readonly questionId: string;
        readonly selected: ReadonlyArray<string>;
        readonly durationMs: number;
      }) {
        const { row, question } = yield* openSessionQuestion(input.sessionId, input.questionId);
        const selected = normalizeSelection(input.selected).filter((letter) =>
          question.options.some((option) => option.letter === letter),
        );
        const correct = isCorrect(selected, question.answer);
        const { iso, day } = yield* progressStore.now;
        const durationMs = Math.max(0, Math.min(Math.round(input.durationMs), 24 * 3_600_000));
        if (row.kind === "exam") {
          yield* database.run("save exam answer", (db) => {
            if (selected.length === 0) {
              db.delete(attempts)
                .where(and(eq(attempts.sessionId, row.id), eq(attempts.questionId, question.id)))
                .run();
              return;
            }
            const values = {
              selected: selected.join(","),
              correct,
              durationMs,
              answeredAt: iso,
              day,
            };
            db.insert(attempts)
              .values({ sessionId: row.id, questionId: question.id, ...values })
              .onConflictDoUpdate({
                target: [attempts.sessionId, attempts.questionId],
                set: values,
              })
              .run();
          });
          return { saved: true as const, feedback: null };
        }
        if (selected.length === 0) {
          return yield* new EmptyAnswer({ questionId: question.id });
        }
        const existing = yield* database.run("read answer", (db) =>
          db
            .select({ id: attempts.id })
            .from(attempts)
            .where(and(eq(attempts.sessionId, row.id), eq(attempts.questionId, question.id)))
            .get(),
        );
        if (existing !== undefined) {
          return yield* new AnswerLocked({ questionId: question.id });
        }
        yield* database.run("save answer", (db) =>
          db
            .insert(attempts)
            .values({
              sessionId: row.id,
              questionId: question.id,
              selected: selected.join(","),
              correct,
              durationMs,
              answeredAt: iso,
              day,
            })
            .run(),
        );
        return { saved: true as const, feedback: toFeedback(question, correct) };
      });

      const setMarked = Effect.fn("Quiz.setMarked")(function* (input: {
        readonly sessionId: string;
        readonly questionId: string;
        readonly marked: boolean;
      }) {
        const { row } = yield* openSessionQuestion(input.sessionId, input.questionId);
        const marked = input.marked
          ? [...new Set([...row.markedIds, input.questionId])]
          : row.markedIds.filter((id) => id !== input.questionId);
        yield* database.run("save review marks", (db) =>
          db.update(sessions).set({ markedIds: marked }).where(eq(sessions.id, row.id)).run(),
        );
        return marked;
      });

      const finish = Effect.fn("Quiz.finish")(function* (sessionId: string) {
        // An exam that the page finishes long after its time ran out still ends at its deadline.
        return yield* finishRow(yield* closeExpired(yield* loadSession(sessionId)));
      });

      const result = Effect.fn("Quiz.result")(function* (sessionId: string) {
        const row = yield* closeExpired(yield* loadSession(sessionId));
        if (row.finishedAt === null) {
          return yield* new SessionOpen({ sessionId });
        }
        return yield* buildResult(row);
      });

      return Quiz.of({
        schedules,
        due,
        reviewSummary,
        openExam,
        count,
        create,
        get,
        answer,
        setMarked,
        finish,
        result,
      });
    }),
  );
}
