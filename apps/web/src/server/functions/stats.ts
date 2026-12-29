import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";

import { Goals } from "../services/goals";
import { Milestones } from "../services/milestones";
import { Quiz } from "../services/quiz";
import { Stats } from "../services/stats";
import { runServer } from "./run";

export const getStats = createServerFn({ method: "GET" }).handler(() =>
  runServer(
    Effect.gen(function* () {
      // Exams whose time ran out are closed first, so they appear in the list.
      yield* Quiz.use((quiz) => quiz.openExam);
      const stats = yield* Stats.use((service) => service.get);
      const goal = yield* Goals.use((goals) => goals.today);
      yield* Milestones.use((milestones) => milestones.sync);
      const milestones = yield* Milestones.use((service) => service.list);
      return {
        ...stats,
        streak: { current: goal.streak, best: goal.bestStreak },
        milestones,
      };
    }),
  ),
);
