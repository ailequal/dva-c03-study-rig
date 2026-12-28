/**
 * Milestones: reached once, shown as a plain list with their date.
 *.
 */
import { and, eq, isNotNull, max, ne } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { attempts, milestones, sessions } from "../db/schema";
import { milestonesOf, reachedMilestones } from "../domain/milestones";
import { Cards } from "./cards";
import { Catalog } from "./catalog";
import { Goals } from "./goals";
import { ProgressStore } from "./progress";
import { Puzzles } from "./puzzles";
import { tilesOf } from "./tiles";

export interface MilestoneView {
  readonly key: string;
  readonly title: string;
  readonly reachedAt: string | null;
}

export class Milestones extends Context.Service<
  Milestones,
  {
    /** Stores the milestones reached since the last call, with the current time. */
    readonly sync: Effect.Effect<void, DatabaseError>;
    readonly list: Effect.Effect<ReadonlyArray<MilestoneView>, DatabaseError>;
  }
>()("web/Milestones") {
  static readonly layer = Layer.effect(
    Milestones,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const database = yield* Database;
      const cards = yield* Cards;
      const goals = yield* Goals;
      const progressStore = yield* ProgressStore;
      const puzzles = yield* Puzzles;

      const stored = database
        .run("read milestones", (db) => db.select().from(milestones).all())
        .pipe(Effect.map((rows) => new Map(rows.map((row) => [row.key, row.reachedAt]))));

      const sync = Effect.gen(function* () {
        const progress = yield* progressStore.progress;
        const counts = yield* database.run("count finished sessions", (db) => {
          const finished = db
            .select({ id: sessions.id })
            .from(sessions)
            .where(isNotNull(sessions.finishedAt))
            .all().length;
          const exams = db
            .select({ best: max(sessions.score) })
            .from(sessions)
            .where(and(eq(sessions.kind, "exam"), isNotNull(sessions.finishedAt)))
            .all();
          const answers = db
            .select({ id: attempts.id })
            .from(attempts)
            .where(ne(attempts.selected, ""))
            .all().length;
          return { finished, exams, answers };
        });
        const examCount = yield* database.run(
          "count finished exams",
          (db) =>
            db
              .select({ id: sessions.id })
              .from(sessions)
              .where(and(eq(sessions.kind, "exam"), isNotNull(sessions.finishedAt)))
              .all().length,
        );
        const reached = reachedMilestones({
          finishedSessions: counts.finished,
          finishedExams: examCount,
          bestExamScore: counts.exams[0]?.best ?? null,
          passScore: catalog.exam.passScore,
          answers: counts.answers,
          learnedQuestions: [...progress.values()].filter((entry) => entry.state === "learned")
            .length,
          learnedCards: yield* cards.learnedCount,
          bestStreak: (yield* goals.today).bestStreak,
          tiles: tilesOf(catalog, progress, yield* puzzles.states),
        });
        const known = yield* stored;
        const fresh = [...reached].filter((key) => !known.has(key));
        if (fresh.length > 0) {
          const { iso } = yield* progressStore.now;
          yield* database.run("store milestones", (db) =>
            db
              .insert(milestones)
              .values(fresh.map((key) => ({ key, reachedAt: iso })))
              .onConflictDoNothing()
              .run(),
          );
        }
      });

      const list = Effect.map(stored, (known) =>
        milestonesOf({
          groups: (
            catalog.outline.levels[catalog.outline.groupLevel - 1]?.plural ?? "tiles"
          ).toLowerCase(),
          domain: (catalog.outline.levels[0]?.label ?? "domain").toLowerCase(),
          passPercent: catalog.certification.exam.passPercent,
        }).map((milestone) => ({
          key: milestone.key,
          title: milestone.title,
          reachedAt: known.get(milestone.key) ?? null,
        })),
      );

      return Milestones.of({ sync, list });
    }),
  );
}
