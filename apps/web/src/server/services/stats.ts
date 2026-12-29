/**
 * The figures of the stats page.
 */
import { formatWeight } from "@study-rig/content";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { sessions } from "../db/schema";
import type { Accuracy, Coverage } from "../domain/stats";
import {
  READINESS_WINDOW,
  activity,
  coverage,
  mostMissed,
  readiness,
  groupAccuracy,
} from "../domain/stats";
import { Catalog } from "./catalog";
import { ProgressStore } from "./progress";

export interface StatsView {
  readonly readiness: {
    /** From the recent first answers of each domain. */
    readonly estimate: number | null;
    /** From the last answer to each question: how well the seen questions are remembered. */
    readonly lastAnswers: number | null;
    /** How many recent first answers per domain count. */
    readonly window: number;
    readonly passScore: number;
    readonly domains: ReadonlyArray<
      Accuracy & {
        readonly id: string;
        readonly title: string;
        readonly weight: number;
        /** The weight as the outline writes it, such as `30%` or `25-30%`. */
        readonly weightLabel: string;
        /** Questions of the domain never answered. */
        readonly unseen: number;
      }
    >;
  };
  readonly coverage: {
    readonly domains: ReadonlyArray<Coverage & { readonly id: string; readonly title: string }>;
    readonly total: Coverage;
    readonly background: Coverage;
  };
  readonly groups: ReadonlyArray<
    Accuracy & { readonly id: string; readonly title: string; readonly questions: number }
  >;
  readonly activity: ReadonlyArray<{ readonly day: string; readonly answers: number }>;
  readonly exams: ReadonlyArray<{
    readonly id: string;
    readonly finishedAt: string;
    readonly score: number;
  }>;
  readonly mostMissed: ReadonlyArray<{
    readonly id: string;
    readonly wrong: number;
    readonly attempts: number;
    readonly bankLabel: string;
    readonly preview: string;
  }>;
  readonly totals: {
    readonly answers: number;
    /** Different questions answered at least once. */
    readonly answered: number;
    /** Questions in the banks. */
    readonly questions: number;
  };
}

/** Days of the activity chart. */
export const ACTIVITY_DAYS = 30;
/** Entries of the most-missed list. */
export const MOST_MISSED = 10;

export class Stats extends Context.Service<
  Stats,
  { readonly get: Effect.Effect<StatsView, DatabaseError> }
>()("web/Stats") {
  static readonly layer = Layer.effect(
    Stats,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const database = yield* Database;
      const progressStore = yield* ProgressStore;
      const { outline } = catalog;
      const domainTitle = new Map(outline.domains.map((domain) => [domain.id, domain.title]));
      const weightLabel = new Map(
        outline.domains.map((domain) => [domain.id, formatWeight(domain)]),
      );
      const groupTitle = new Map(outline.groups.map((group) => [group.id, group.title]));
      const statsQuestions = catalog.questions.map((question) => ({
        id: question.id,
        domain: question.domainId ?? "none",
        group: question.groupId ?? "none",
        eligible: question.eligible,
        background: question.background,
      }));

      const get = Effect.gen(function* () {
        const attempts = yield* progressStore.attempts;
        const progress = yield* progressStore.progress;
        const { day } = yield* progressStore.now;
        const exams = yield* database.run("read exams", (db) =>
          db
            .select({ id: sessions.id, finishedAt: sessions.finishedAt, score: sessions.score })
            .from(sessions)
            .where(and(eq(sessions.kind, "exam"), isNotNull(sessions.finishedAt)))
            .orderBy(asc(sessions.finishedAt))
            .all(),
        );
        const ready = readiness(statsQuestions, progress, outline.domains);
        const covered = coverage(
          statsQuestions,
          progress,
          outline.domains.map((domain) => domain.id),
        );
        const view: StatsView = {
          readiness: {
            estimate: ready.estimate,
            lastAnswers: ready.lastAnswers,
            window: READINESS_WINDOW,
            passScore: catalog.exam.passScore,
            domains: ready.domains.map((domain) => ({
              ...domain,
              title: domainTitle.get(domain.id) ?? domain.id,
              weightLabel: weightLabel.get(domain.id) ?? "",
            })),
          },
          coverage: {
            domains: covered.domains.map((domain) => ({
              ...domain,
              title: domainTitle.get(domain.id) ?? domain.id,
            })),
            total: covered.total,
            background: covered.background,
          },
          groups: groupAccuracy(
            statsQuestions,
            progress,
            outline.groups.map((group) => group.id),
          ).map((group) => ({ ...group, title: groupTitle.get(group.id) ?? group.id })),
          activity: activity(attempts, day, ACTIVITY_DAYS),
          exams: exams.map((exam) => ({
            id: exam.id,
            finishedAt: exam.finishedAt ?? "",
            score: exam.score ?? 0,
          })),
          // Questions that left the content are dropped before the list is cut.
          mostMissed: mostMissed(progress, Number.POSITIVE_INFINITY)
            .flatMap((entry) => {
              const question = catalog.byId.get(entry.id);
              return question === undefined
                ? []
                : [
                    {
                      ...entry,
                      bankLabel: question.bankLabel,
                      preview: question.stemPreview,
                    },
                  ];
            })
            .slice(0, MOST_MISSED),
          totals: {
            answers: attempts.length,
            // Only questions that are still in the content, so it never exceeds `questions`.
            answered: [...progress.keys()].filter((id) => catalog.byId.has(id)).length,
            questions: catalog.questions.length,
          },
        };
        return view;
      });
      return Stats.of({ get });
    }),
  );
}
