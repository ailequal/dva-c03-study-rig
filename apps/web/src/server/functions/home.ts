import { formatWeight } from "@study-rig/content";
import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";

import { Bugs } from "../services/bugs";
import { Cards } from "../services/cards";
import { Catalog } from "../services/catalog";
import { Matching } from "../services/matching";
import { ProgressStore } from "../services/progress";
import { Puzzles } from "../services/puzzles";
import { Quiz } from "../services/quiz";
import { Recaps } from "../services/recaps";
import { Rounds } from "../services/rounds";
import { tilesOf } from "../services/tiles";
import { Stats } from "../services/stats";
import { runServer } from "./run";

/** How many of a list of exercises are solved. */
const solved = (list: ReadonlyArray<{ readonly solved: boolean }>) => ({
  solved: list.filter((entry) => entry.solved).length,
  total: list.length,
});

/** The home page: group tiles, readiness, today's plan, and the next step on the active path. */
export const getHome = createServerFn({ method: "GET" }).handler(() =>
  runServer(
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const progress = yield* ProgressStore.use((store) => store.progress);
      const stats = yield* Stats.use((service) => service.get);
      const cards = yield* Cards.use((service) => service.today);
      const paths = yield* Recaps.use((recaps) => recaps.paths);
      const rounds = yield* Rounds.use((service) => service.overview);
      return {
        domains: catalog.outline.domains.map((domain) => ({
          id: domain.id,
          title: domain.title,
          weight: formatWeight(domain),
        })),
        tiles: tilesOf(catalog, progress, yield* Puzzles.use((puzzles) => puzzles.states)),
        readiness: stats.readiness,
        cards: { due: cards.dueCount, fresh: cards.newCount },
        review: yield* Quiz.use((quiz) => quiz.reviewSummary),
        daily: yield* Recaps.use((recaps) => recaps.dailyPlan),
        activePath: paths.find((entry) => entry.active) ?? null,
        /** False until the first answer or card review: the page then shows how to start. */
        started: stats.totals.answers > 0 || cards.unseen < catalog.cards.length,
        paths: paths.map((entry) => ({ id: entry.id, title: entry.title })),
        /** Progress of the exercises, for "More ways to practice". */
        practice: {
          puzzles: solved(yield* Puzzles.use((service) => service.list)),
          bugs: solved(yield* Bugs.use((service) => service.list)),
          matching: solved(yield* Matching.use((service) => service.list)),
          rounds: { seen: rounds.total - rounds.fresh, missed: rounds.missed, total: rounds.total },
        },
      };
    }),
  ),
);
