/**
 * The daily goal, the streak, and the best streak..
 *
 * The card target of a day is stored at the first visit of the day, and the
 * question target follows the setting until the day is over. Whether a day met
 * its goal is computed from the reviews and answers of that day and its own
 * targets, so a goal reached by the last action of a day still counts, and a
 * later change of the setting does not judge past days again.
 *
 * Nothing is stored before the browser has sent its time zone: until then the
 * study day may be the wrong one.
 */
import { eq, ne } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { attempts, cardReviews, dailyTargets } from "../db/schema";
import { bestStreak, currentStreak, dailyGoal } from "../domain/goal";
import type { DailyGoal } from "../domain/goal";
import { Cards } from "./cards";
import { ProgressStore } from "./progress";
import { SettingsStore } from "./settings";

export interface GoalView extends DailyGoal {
  readonly day: string;
  readonly streak: number;
  readonly bestStreak: number;
}

export class Goals extends Context.Service<
  Goals,
  { readonly today: Effect.Effect<GoalView, DatabaseError> }
>()("web/Goals") {
  static readonly layer = Layer.effect(
    Goals,
    Effect.gen(function* () {
      const database = yield* Database;
      const cards = yield* Cards;
      const progressStore = yield* ProgressStore;
      const settingsStore = yield* SettingsStore;

      /** Different current cards reviewed per day, and answered questions per day. */
      const activityByDay = Effect.gen(function* () {
        const reviews = yield* database.run("read the reviews per day", (db) =>
          db.select({ day: cardReviews.day, cardId: cardReviews.cardId }).from(cardReviews).all(),
        );
        const answers = yield* database.run("read the answers per day", (db) =>
          db.select({ day: attempts.day }).from(attempts).where(ne(attempts.selected, "")).all(),
        );
        const cardsByDay = new Map<string, Set<string>>();
        // Every reviewed card counts, also one that a later content change removed:
        // the review happened on that day.
        for (const review of reviews) {
          const set = cardsByDay.get(review.day) ?? new Set<string>();
          set.add(review.cardId);
          cardsByDay.set(review.day, set);
        }
        const answersByDay = new Map<string, number>();
        for (const answer of answers) {
          answersByDay.set(answer.day, (answersByDay.get(answer.day) ?? 0) + 1);
        }
        return { cardsByDay, answersByDay };
      });

      const today = Effect.gen(function* () {
        const { day } = yield* progressStore.now;
        const settings = yield* settingsStore.get;
        const questionTarget = settings.dailyQuestionGoal;
        const timeZoneKnown = yield* settingsStore.timeZoneStored;
        const stored = yield* database.run("read the target of today", (db) =>
          db.select().from(dailyTargets).where(eq(dailyTargets.day, day)).get(),
        );
        // First visit of the day: the target is today's queue plus what was already reviewed.
        const queue = stored === undefined ? yield* cards.today : null;
        const todayCardTarget =
          stored?.cardTarget ??
          (queue === null ? 0 : queue.dueCount + queue.newCount + queue.reviewedToday);
        if (timeZoneKnown && stored === undefined) {
          yield* database.run("store the targets of today", (db) =>
            db
              .insert(dailyTargets)
              .values({ day, cardTarget: todayCardTarget, questionTarget })
              .onConflictDoNothing()
              .run(),
          );
        } else if (stored !== undefined && stored.questionTarget !== questionTarget) {
          yield* database.run("follow the question goal today", (db) =>
            db.update(dailyTargets).set({ questionTarget }).where(eq(dailyTargets.day, day)).run(),
          );
        }
        const storedTargets = yield* database.run("read the targets", (db) =>
          db.select().from(dailyTargets).all(),
        );
        // Without a stored time zone, today is shown but not stored.
        const targets = storedTargets.some((target) => target.day === day)
          ? storedTargets
          : [
              ...storedTargets,
              { day, cardTarget: todayCardTarget, questionTarget, met: false, transient: true },
            ];
        const activity = yield* activityByDay;
        const goalOf = (
          target: { readonly cardTarget: number; readonly questionTarget: number },
          on: string,
        ) =>
          dailyGoal({
            cardTarget: target.cardTarget,
            cardsDone: activity.cardsByDay.get(on)?.size ?? 0,
            // Today follows the setting; a past day keeps the goal it had.
            questionTarget: on === day ? questionTarget : target.questionTarget,
            questionsDone: activity.answersByDay.get(on) ?? 0,
          });

        const metDays = new Set<string>();
        let goal = goalOf({ cardTarget: 0, questionTarget }, day);
        for (const target of targets) {
          const result = goalOf(target, target.day);
          if (target.day === day) {
            goal = result;
          }
          if (result.met) {
            metDays.add(target.day);
          }
          if (result.met !== target.met && !("transient" in target)) {
            yield* database.run("store whether a day met its goal", (db) =>
              db
                .update(dailyTargets)
                .set({ met: result.met })
                .where(eq(dailyTargets.day, target.day))
                .run(),
            );
          }
        }
        const view: GoalView = {
          ...goal,
          day,
          streak: currentStreak(metDays, day),
          bestStreak: bestStreak(metDays),
        };
        return view;
      });

      return Goals.of({ today });
    }),
  );
}
