import { assert, describe } from "@effect/vitest";
import { Effect } from "effect";
import { TestClock } from "effect/testing";

import { RECAP_FACT_CARDS, RECAP_QUESTIONS, RECAP_TRAP_CARDS } from "../domain/recap";
import { describeIsolated } from "../testing/layer";
import { Cards } from "./cards";
import { Catalog } from "./catalog";
import { Milestones } from "./milestones";
import { Quiz } from "./quiz";
import { Recaps } from "./recaps";

const on = (iso: string) => TestClock.setTime(Date.parse(iso));

/** Answers a question of a session correctly or not. */
const answer = (sessionId: string, questionId: string, correct: boolean) =>
  Effect.gen(function* () {
    const catalog = yield* Catalog;
    const quiz = yield* Quiz;
    const question = catalog.byId.get(questionId);
    const right = question?.answer ?? ["A"];
    const wrong = [
      question?.options.find((option) => !right.includes(option.letter))?.letter ?? "A",
    ];
    return yield* quiz.answer({
      sessionId,
      questionId,
      selected: correct ? right : wrong,
      durationMs: 1000,
    });
  });

describeIsolated("recaps service", (it) => {
  describe("topic recap", () => {
    it.effect("mixes trap cards, fact cards, and questions of the topic", () =>
      Effect.gen(function* () {
        yield* on("2026-12-01T10:00:00Z");
        const recaps = yield* Recaps;
        const catalog = yield* Catalog;
        const id = yield* recaps.start({ kind: "topic", target: "basics/commits" });
        const view = yield* recaps.get(id);
        assert.strictEqual(view.target.title, "Commits and history");
        assert.isFalse(view.thin);
        assert.deepStrictEqual(
          view.cards.map((card) => card.type),
          [...Array(RECAP_TRAP_CARDS).fill("trap"), ...Array(RECAP_FACT_CARDS).fill("fact")],
        );
        assert.isTrue(view.cards.every((card) => card.topic === "basics/commits"));
        assert.strictEqual(view.session.questions.length, RECAP_QUESTIONS);
        for (const question of view.session.questions) {
          assert.strictEqual(catalog.byId.get(question.id)?.topic?.key, "basics/commits");
        }
        assert.deepStrictEqual(view.session.feedback, {});
      }),
    );

    it.effect("reviews its cards once, finishes, and makes the topic done on the paths", () =>
      Effect.gen(function* () {
        yield* on("2026-12-01T11:00:00Z");
        const recaps = yield* Recaps;
        const id = yield* recaps.start({ kind: "topic", target: "basics/commits" });
        const view = yield* recaps.get(id);
        const [missed, ...rest] = view.cards;
        yield* recaps.reviewCard({ sessionId: id, cardId: missed?.id ?? "", knew: false });
        for (const card of rest) {
          yield* recaps.reviewCard({ sessionId: id, cardId: card.id, knew: true });
        }
        const again = yield* Effect.flip(
          recaps.reviewCard({ sessionId: id, cardId: missed?.id ?? "", knew: true }),
        );
        assert.strictEqual(again._tag, "CardAlreadyReviewed");
        const foreign = yield* Effect.flip(
          recaps.reviewCard({ sessionId: id, cardId: "000000000000", knew: true }),
        );
        assert.strictEqual(foreign._tag, "CardNotInRecap");

        const questions = view.session.questions;
        for (const [index, question] of questions.entries()) {
          yield* answer(id, question.id, index < 3);
        }
        const result = yield* recaps.finish(id);
        assert.strictEqual(result.questions, 5);
        assert.strictEqual(result.correct, 3);
        assert.strictEqual(result.cardsKnown, view.cards.length - 1);
        assert.deepStrictEqual(
          result.missedCards.map((card) => card.id),
          [missed?.id],
        );
        assert.strictEqual(result.missedQuestions.length, 2);
        assert.isTrue(result.completesTopic ?? false);

        const twice = yield* recaps.finish(id);
        assert.strictEqual(twice.correct, 3);
        const closed = yield* Effect.flip(
          recaps.reviewCard({ sessionId: id, cardId: rest[0]?.id ?? "", knew: true }),
        );
        assert.strictEqual(closed._tag, "RecapFinished");

        const chooser = yield* recaps.chooser;
        const commits = chooser.topics.find((topic) => topic.key === "basics/commits");
        assert.isTrue(commits?.done ?? false);
        assert.strictEqual(commits?.lastRecappedAt, "2026-12-01T11:00:00.000Z");

        const path = yield* recaps.path("outline");
        assert.strictEqual(path.done, 1);
        assert.notStrictEqual(path.next?.key, "basics/commits");
        const commitsOnPath = path.stages
          .flatMap((stage) => stage.topics)
          .find((topic) => topic.key === "basics/commits");
        assert.isTrue(commitsOnPath?.done ?? false);

        // The card not known comes first in the next recap of the topic.
        const next = yield* recaps.get(
          yield* recaps.start({ kind: "topic", target: "basics/commits" }),
        );
        assert.strictEqual(next.cards[0]?.id, missed?.id);
      }),
    );

    it.effect("stores a recap whose session was finished without its record", () =>
      Effect.gen(function* () {
        yield* on("2026-12-01T12:00:00Z");
        const recaps = yield* Recaps;
        const quiz = yield* Quiz;
        const id = yield* recaps.start({ kind: "topic", target: "basics/commits" });
        const view = yield* recaps.get(id);
        for (const question of view.session.questions) {
          yield* answer(id, question.id, true);
        }
        // The session is finished, and the write of the recap record did not happen.
        yield* quiz.finish(id);
        const before = (yield* recaps.chooser).topics.find(
          (topic) => topic.key === "basics/commits",
        );
        assert.isFalse(before?.done ?? false);

        yield* recaps.finish(id);
        yield* recaps.finish(id);
        const after = (yield* recaps.chooser).topics.find(
          (topic) => topic.key === "basics/commits",
        );
        assert.isTrue(after?.done ?? false);
        assert.strictEqual(after?.lastRecappedAt, "2026-12-01T12:00:00.000Z");
      }),
    );

    it.effect("does not count the steps not reached as mistakes when it ends early", () =>
      Effect.gen(function* () {
        yield* on("2026-12-03T10:00:00Z");
        const recaps = yield* Recaps;
        const id = yield* recaps.start({ kind: "topic", target: "basics/commits" });
        const view = yield* recaps.get(id);
        const [first, second] = view.cards;
        yield* recaps.reviewCard({ sessionId: id, cardId: first?.id ?? "", knew: true });
        yield* recaps.reviewCard({ sessionId: id, cardId: second?.id ?? "", knew: false });
        const [question] = view.session.questions;
        yield* answer(id, question?.id ?? "", false);

        const result = yield* recaps.finish(id);
        assert.strictEqual(result.cardsReviewed, 2);
        assert.strictEqual(result.cardsKnown, 1);
        assert.strictEqual(result.answered, 1);
        assert.strictEqual(result.correct, 0);
        assert.deepStrictEqual(
          result.missedCards.map((card) => card.id),
          [second?.id],
        );
        assert.deepStrictEqual(
          result.missedQuestions.map((entry) => entry.id),
          [question?.id],
        );
        assert.isFalse(result.completesTopic ?? true);
      }),
    );

    it.effect("does not make the topic done with fewer than 3 correct answers", () =>
      Effect.gen(function* () {
        yield* on("2026-12-02T10:00:00Z");
        const recaps = yield* Recaps;
        const id = yield* recaps.start({ kind: "topic", target: "branching/branches" });
        const view = yield* recaps.get(id);
        for (const [index, question] of view.session.questions.entries()) {
          yield* answer(id, question.id, index < 2);
        }
        const result = yield* recaps.finish(id);
        assert.isFalse(result.completesTopic ?? true);
        const chooser = yield* recaps.chooser;
        const branches = chooser.topics.find((topic) => topic.key === "branching/branches");
        assert.isFalse(branches?.done ?? true);
        assert.isNotNull(branches?.lastRecappedAt ?? null);
      }),
    );
  });

  describe("group recap and errors", () => {
    it.effect("takes questions of the group and cards of the topics that serve it", () =>
      Effect.gen(function* () {
        const recaps = yield* Recaps;
        const catalog = yield* Catalog;
        const view = yield* recaps.get(yield* recaps.start({ kind: "group", target: "2.2" }));
        assert.strictEqual(view.target.title.startsWith("Task 2.2:"), true);
        for (const question of view.session.questions) {
          assert.strictEqual(catalog.byId.get(question.id)?.groupId, "2.2");
        }
        const serving = new Set(
          catalog.topics
            .filter((topic) => topic.objectives.some((objective) => objective.startsWith("2.2.")))
            .map((topic) => topic.key),
        );
        assert.isTrue(view.cards.every((card) => serving.has(card.topic)));
      }),
    );

    it.effect("rejects an unknown topic and an unknown path", () =>
      Effect.gen(function* () {
        const recaps = yield* Recaps;
        const unknown = yield* Effect.flip(
          recaps.start({ kind: "topic", target: "basics/nothing" }),
        );
        assert.strictEqual(unknown._tag, "RecapTargetNotFound");
        const group = yield* Effect.flip(recaps.start({ kind: "group", target: "9.9" }));
        assert.strictEqual(group._tag, "RecapTargetNotFound");
        const path = yield* Effect.flip(recaps.path("nothing"));
        assert.strictEqual(path._tag, "PathNotFound");
      }),
    );
  });

  describe("milestones", () => {
    it.effect("stores the first finished session once, with its date", () =>
      Effect.gen(function* () {
        yield* on("2026-12-03T10:00:00Z");
        const quiz = yield* Quiz;
        const session = yield* quiz.create({
          mode: "practice",
          bank: "all",
          groups: [],
          objectives: [],
          filter: "all",
          snippetOnly: false,
          count: 1,
        });
        yield* quiz.finish(session);
        const milestones = yield* Milestones;
        yield* milestones.sync;
        const first = (yield* milestones.list).find((entry) => entry.key === "first-session");
        assert.strictEqual(first?.reachedAt, "2026-12-03T10:00:00.000Z");
        yield* on("2026-12-04T10:00:00Z");
        yield* milestones.sync;
        const later = (yield* milestones.list).find((entry) => entry.key === "first-session");
        assert.strictEqual(later?.reachedAt, "2026-12-03T10:00:00.000Z");
        const exam = (yield* milestones.list).find((entry) => entry.key === "first-exam");
        assert.isNull(exam?.reachedAt ?? null);
      }),
    );
  });

  describe("study now", () => {
    it.effect("starts with the due questions and fills from the plan, as the home page says", () =>
      Effect.gen(function* () {
        yield* on("2027-02-01T10:00:00Z");
        const recaps = yield* Recaps;
        const quiz = yield* Quiz;
        const plan = yield* recaps.dailyPlan;
        assert.isAbove(plan.cards, 0);
        assert.isAtMost(plan.cards, 15);
        assert.isAtLeast(plan.questions, 5);
        assert.isAtMost(plan.questions, 10);
        assert.strictEqual(plan.minutes, Math.ceil((plan.cards * 20 + plan.questions * 90) / 60));

        const due = yield* quiz.due;
        const id = yield* recaps.startDaily;
        const view = yield* recaps.get(id);
        assert.strictEqual(view.target.kind, "daily");
        assert.strictEqual(view.target.title, "Today's study");
        assert.isFalse(view.thin);
        assert.strictEqual(view.cards.length, plan.cards);
        const questions = view.session.questions.map((question) => question.id);
        assert.strictEqual(questions.length, plan.questions);
        // The due questions come first, in review order.
        assert.deepStrictEqual(
          questions.slice(0, Math.min(due.length, 10)),
          due.slice(0, Math.min(due.length, 10)),
        );

        const result = yield* recaps.finish(id);
        assert.strictEqual(result.target.kind, "daily");
        assert.isNull(result.completesTopic);
      }),
    );

    it.effect("climbs a card one step per day, even when it is reviewed twice", () =>
      Effect.gen(function* () {
        yield* on("2027-03-01T10:00:00Z");
        const cards = yield* Cards;
        const card = (yield* cards.today).queue.find((entry) => entry.state === "new")!;
        const first = yield* cards.review({ cardId: card.id, knew: true });
        const second = yield* cards.review({ cardId: card.id, knew: true });
        assert.strictEqual(first.step, 1);
        assert.strictEqual(second.step, 1);
        assert.strictEqual(second.dueOn, first.dueOn);
        yield* on("2027-03-02T10:00:00Z");
        const next = yield* cards.review({ cardId: card.id, knew: true });
        assert.strictEqual(next.step, 2);
      }),
    );
  });
});
