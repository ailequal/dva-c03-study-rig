import { assert, describe } from "@effect/vitest";
import { Effect } from "effect";
import { TestClock } from "effect/testing";

import { describeIsolated } from "../testing/layer";
import { Cards } from "./cards";
import { Catalog } from "./catalog";
import { Goals } from "./goals";
import { Quiz } from "./quiz";
import { SettingsStore } from "./settings";

const on = (day: string) => TestClock.setTime(Date.parse(`${day}T12:00:00Z`));

/** Answers `count` questions in a new practice session. */
const answerQuestions = (count: number) =>
  Effect.gen(function* () {
    const quiz = yield* Quiz;
    const catalog = yield* Catalog;
    const id = yield* quiz.create({
      mode: "practice",
      bank: "all",
      groups: [],
      objectives: [],
      filter: "all",
      snippetOnly: false,
      count,
    });
    for (const question of (yield* quiz.get(id)).questions) {
      const answer = catalog.byId.get(question.id)?.answer ?? ["A"];
      yield* quiz.answer({
        sessionId: id,
        questionId: question.id,
        selected: answer,
        durationMs: 1,
      });
    }
  });

/** Stores the time zone, as the browser does on its first visit. */
const storeTimeZone = Effect.gen(function* () {
  yield* (yield* SettingsStore).update({ timeZone: "UTC" });
});

/** Meets the goal of the current day: 10 questions and every card of the queue. */
const meetGoal = Effect.gen(function* () {
  const cards = yield* Cards;
  yield* (yield* Goals).today;
  yield* answerQuestions(10);
  for (const card of (yield* cards.today).queue) {
    yield* cards.review({ cardId: card.id, knew: true });
  }
  assert.isTrue((yield* (yield* Goals).today).met);
});

describeIsolated("goals service", (it) => {
  describe("daily goal", () => {
    it.effect("stores nothing before the browser sent its time zone", () =>
      Effect.gen(function* () {
        const goals = yield* Goals;
        const settings = yield* SettingsStore;
        yield* on("2026-11-30");
        assert.isFalse(yield* settings.timeZoneStored);
        assert.strictEqual((yield* goals.today).cardTarget, 15);
        // The target is not fixed yet, so it follows the queue.
        yield* settings.update({ newCardsPerDay: 5 });
        assert.strictEqual((yield* goals.today).cardTarget, 5);
        yield* settings.update({ newCardsPerDay: 15, timeZone: "UTC" });
        assert.isTrue(yield* settings.timeZoneStored);
      }),
    );

    it.effect("fixes the card target at the first visit and fills the ring", () =>
      Effect.gen(function* () {
        const goals = yield* Goals;
        const cards = yield* Cards;
        yield* storeTimeZone;
        yield* on("2026-12-01");
        const first = yield* goals.today;
        assert.strictEqual(first.cardTarget, 15);
        assert.strictEqual(first.questionTarget, 10);
        assert.strictEqual(first.progress, 0);
        assert.isFalse(first.met);

        // A later change of the queue does not move today's target.
        const settings = yield* SettingsStore;
        yield* settings.update({ newCardsPerDay: 30 });
        for (const card of (yield* cards.today).queue.slice(0, 15)) {
          yield* cards.review({ cardId: card.id, knew: true });
        }
        yield* answerQuestions(4);
        const later = yield* goals.today;
        assert.strictEqual(later.cardTarget, 15);
        assert.strictEqual(later.cardsDone, 15);
        assert.strictEqual(later.questionsDone, 4);
        assert.closeTo(later.progress, 19 / 25, 1e-9);
        assert.isFalse(later.met);

        yield* answerQuestions(6);
        const done = yield* goals.today;
        assert.isTrue(done.met);
        assert.strictEqual(done.progress, 1);
        assert.strictEqual(done.streak, 1);
      }),
    );

    it.effect("counts the streak across days and breaks it on a missed day", () =>
      Effect.gen(function* () {
        const goals = yield* Goals;
        yield* storeTimeZone;
        yield* on("2026-12-01");
        yield* meetGoal;
        yield* on("2026-12-02");
        const open = yield* goals.today;
        assert.strictEqual(open.streak, 1, "yesterday counts while today is open");
        yield* answerQuestions(10);
        const cards = yield* Cards;
        for (const card of (yield* cards.today).queue) {
          yield* cards.review({ cardId: card.id, knew: true });
        }
        assert.strictEqual((yield* goals.today).streak, 2);

        yield* on("2026-12-03");
        yield* goals.today;
        yield* on("2026-12-04");
        const broken = yield* goals.today;
        assert.strictEqual(broken.streak, 0);
        assert.strictEqual(broken.bestStreak, 2);
      }),
    );

    it.effect("keeps past days met when the question goal changes", () =>
      Effect.gen(function* () {
        const goals = yield* Goals;
        const settings = yield* SettingsStore;
        yield* storeTimeZone;
        yield* on("2026-12-05");
        yield* meetGoal;

        yield* on("2026-12-06");
        yield* settings.update({ dailyQuestionGoal: 20 });
        const raised = yield* goals.today;
        assert.strictEqual(raised.questionTarget, 20, "today follows the setting");
        assert.strictEqual(raised.streak, 1, "yesterday keeps the goal it had");
        assert.strictEqual(raised.bestStreak, 1);
      }),
    );
  });
});
