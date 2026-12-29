/**
 * What the learner did with each question: attempts, bookmarks, and notes.
 */
import { asc, eq, ne } from "drizzle-orm";
import { Clock, Context, Effect, Layer } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { attempts, questionState, sessions } from "../db/schema";
import type { SessionKind } from "../db/schema";
import { studyDay } from "../domain/day";
import type { AttemptRecord, QuestionProgress } from "../domain/mastery";
import { progressByQuestion } from "../domain/mastery";
import { SettingsStore } from "./settings";

export interface QuestionMark {
  readonly bookmarked: boolean;
  readonly note: string;
}

export interface HistoryEntry {
  readonly sessionId: string;
  readonly kind: SessionKind;
  readonly selected: ReadonlyArray<string>;
  readonly correct: boolean;
  readonly answeredAt: string;
}

export const NO_MARK: QuestionMark = { bookmarked: false, note: "" };

export class ProgressStore extends Context.Service<
  ProgressStore,
  {
    /** The current instant and its study day. */
    readonly now: Effect.Effect<{ readonly iso: string; readonly day: string }, DatabaseError>;
    /**
     * Every answer given. An exam question left unanswered is stored as an empty
     * attempt for the exam score, but it is not an answer, so it is left out here.
     */
    readonly attempts: Effect.Effect<ReadonlyArray<AttemptRecord>, DatabaseError>;
    /** Learning state per question, from the answers given. */
    readonly progress: Effect.Effect<ReadonlyMap<string, QuestionProgress>, DatabaseError>;
    readonly marks: Effect.Effect<ReadonlyMap<string, QuestionMark>, DatabaseError>;
    readonly mark: (questionId: string) => Effect.Effect<QuestionMark, DatabaseError>;
    readonly history: (
      questionId: string,
    ) => Effect.Effect<ReadonlyArray<HistoryEntry>, DatabaseError>;
    readonly setBookmark: (
      questionId: string,
      bookmarked: boolean,
    ) => Effect.Effect<QuestionMark, DatabaseError>;
    readonly saveNote: (
      questionId: string,
      note: string,
    ) => Effect.Effect<QuestionMark, DatabaseError>;
  }
>()("web/ProgressStore") {
  static readonly layer = Layer.effect(
    ProgressStore,
    Effect.gen(function* () {
      const database = yield* Database;
      const settingsStore = yield* SettingsStore;

      const now = Effect.gen(function* () {
        const settings = yield* settingsStore.get;
        const instant = new Date(yield* Clock.currentTimeMillis);
        return {
          iso: instant.toISOString(),
          day: studyDay(instant, settings.timeZone, settings.dayStartHour),
        };
      });

      const allAttempts = database.run("read attempts", (db) =>
        db
          .select({
            questionId: attempts.questionId,
            correct: attempts.correct,
            day: attempts.day,
            answeredAt: attempts.answeredAt,
          })
          .from(attempts)
          .where(ne(attempts.selected, ""))
          .all(),
      );

      const marks = database
        .run("read question marks", (db) => db.select().from(questionState).all())
        .pipe(
          Effect.map(
            (rows) =>
              new Map(
                rows.map((row) => [row.questionId, { bookmarked: row.bookmarked, note: row.note }]),
              ),
          ),
        );

      const mark = (questionId: string) =>
        database
          .run("read question mark", (db) =>
            db.select().from(questionState).where(eq(questionState.questionId, questionId)).get(),
          )
          .pipe(
            Effect.map((row) =>
              row === undefined ? NO_MARK : { bookmarked: row.bookmarked, note: row.note },
            ),
          );

      const history = (questionId: string) =>
        database.run("read question history", (db) =>
          db
            .select({
              sessionId: attempts.sessionId,
              kind: sessions.kind,
              selected: attempts.selected,
              correct: attempts.correct,
              answeredAt: attempts.answeredAt,
            })
            .from(attempts)
            .innerJoin(sessions, eq(sessions.id, attempts.sessionId))
            .where(eq(attempts.questionId, questionId))
            .orderBy(asc(attempts.answeredAt))
            .all()
            .map((row) => ({
              ...row,
              selected: row.selected === "" ? [] : row.selected.split(","),
            })),
        );

      const upsertMark = (questionId: string, change: Partial<QuestionMark>) =>
        Effect.gen(function* () {
          const current = yield* mark(questionId);
          const next = { ...current, ...change };
          const { iso } = yield* now;
          yield* database.run("save question mark", (db) =>
            db
              .insert(questionState)
              .values({ questionId, ...next, updatedAt: iso })
              .onConflictDoUpdate({
                target: questionState.questionId,
                set: { ...next, updatedAt: iso },
              })
              .run(),
          );
          return next;
        });

      return ProgressStore.of({
        now,
        attempts: allAttempts,
        progress: Effect.map(allAttempts, progressByQuestion),
        marks,
        mark,
        history,
        setBookmark: (questionId, bookmarked) => upsertMark(questionId, { bookmarked }),
        saveNote: (questionId, note) => upsertMark(questionId, { note }),
      });
    }),
  );
}
