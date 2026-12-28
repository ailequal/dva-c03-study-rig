import { assert, describe } from "@effect/vitest";
import { Effect } from "effect";
import { TestClock } from "effect/testing";

import type { ExamDistribution } from "../domain/exam";
import { describeIsolated } from "../testing/layer";
import { Catalog } from "./catalog";
import { ProgressStore } from "./progress";
import type { QuizConfig } from "./quiz";
import { Quiz } from "./quiz";
import { SettingsStore } from "./settings";
import { Stats } from "./stats";

// The exam simulation of the sample certification: 20 questions in 30 minutes,
// split 40/35/25 over its three domains.
const EXAM_QUESTIONS = 20;
const EXAM_MINUTES = 30;
const EXAM_DISTRIBUTION: ExamDistribution = [
  ["1", 8],
  ["2", 7],
  ["3", 5],
];

const practice = (overrides: Partial<QuizConfig> = {}): QuizConfig => ({
  mode: "practice",
  bank: "all",
  groups: [],
  objectives: [],
  filter: "all",
  snippetOnly: false,
  count: 5,
  ...overrides,
});

const at = (iso: string) => TestClock.setTime(Date.parse(iso));

/** A wrong selection for a question: the first option that is not in the answer. */
const wrongLetters = (
  options: ReadonlyArray<{ readonly letter: string }>,
  answer: ReadonlyArray<string>,
) => [options.find((option) => !answer.includes(option.letter))?.letter ?? "A"];

describeIsolated("quiz service", (it) => {
  describe("catalog", () => {
    it.effect("loads both banks and renders the questions", () =>
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        assert.deepStrictEqual(catalog.banks, [{ prefix: "Q", title: "Sample bank" }]);
        assert.isAbove(catalog.questions.length, 40);
        const question = catalog.byId.get("Q-001");
        assert.isDefined(question);
        assert.include(question?.stemHtml ?? "", "<p>");
        assert.strictEqual(question?.topic?.key, "basics/three-areas");
        assert.strictEqual(catalog.outline.domains.length, 3);
      }),
    );

    it.effect("renders a theory page and rejects an unknown one", () =>
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        const page = yield* catalog.theory("basics/commits");
        assert.strictEqual(page.title, "Commits and history");
        assert.include(page.html, '<h2 id="');
        assert.isAbove(page.sections.length, 3);
        assert.isTrue(page.sections.every((section) => page.html.includes(`id="${section.id}"`)));
        const error = yield* Effect.flip(catalog.theory("basics/nothing"));
        assert.strictEqual(error._tag, "TheoryNotFound");
      }),
    );
  });

  describe("practice", () => {
    it.effect("hides the answer until the question is answered, then locks it", () =>
      Effect.gen(function* () {
        yield* at("2026-11-27T10:00:00Z");
        const quiz = yield* Quiz;
        const catalog = yield* Catalog;
        const id = yield* quiz.create(practice({ count: 3 }));
        const view = yield* quiz.get(id);
        assert.strictEqual(view.questions.length, 3);
        const first = view.questions[0]!;
        assert.notProperty(first, "answer");
        assert.notProperty(first, "explanationHtml");
        const answer = catalog.byId.get(first.id)!.answer;

        const result = yield* quiz.answer({
          sessionId: id,
          questionId: first.id,
          selected: [...answer],
          durationMs: 5000,
        });
        assert.isTrue(result.feedback?.correct);
        assert.deepStrictEqual(result.feedback?.answer, answer);

        const again = yield* Effect.flip(
          quiz.answer({ sessionId: id, questionId: first.id, selected: ["A"], durationMs: 1 }),
        );
        assert.strictEqual(again._tag, "AnswerLocked");
        const empty = yield* Effect.flip(
          quiz.answer({
            sessionId: id,
            questionId: view.questions[1]!.id,
            selected: [],
            durationMs: 1,
          }),
        );
        assert.strictEqual(empty._tag, "EmptyAnswer");
        const outside = yield* Effect.flip(
          quiz.answer({ sessionId: id, questionId: "Q-999", selected: ["A"], durationMs: 1 }),
        );
        assert.strictEqual(outside._tag, "QuestionNotInSession");

        const reloaded = yield* quiz.get(id);
        assert.isTrue(reloaded.feedback[first.id]?.correct);
        assert.deepStrictEqual(reloaded.answers[first.id], answer);

        const finished = yield* quiz.finish(id);
        assert.strictEqual(finished.answered, 1);
        assert.strictEqual(finished.correct, 1);
        assert.strictEqual(finished.score, 1);
        const late = yield* Effect.flip(
          quiz.answer({
            sessionId: id,
            questionId: view.questions[1]!.id,
            selected: ["A"],
            durationMs: 1,
          }),
        );
        assert.strictEqual(late._tag, "SessionFinished");
      }),
    );

    it.effect("selects by bank, group, and snippet, and reports when nothing matches", () =>
      Effect.gen(function* () {
        const quiz = yield* Quiz;
        const catalog = yield* Catalog;
        const id = yield* quiz.create(practice({ bank: "Q", groups: ["2.2"], count: 50 }));
        const view = yield* quiz.get(id);
        assert.isAbove(view.questions.length, 0);
        assert.isTrue(
          view.questions.every((question) => question.bank === "Q" && question.groupId === "2.2"),
        );
        const snippets = yield* quiz.get(
          yield* quiz.create(practice({ snippetOnly: true, count: 200 })),
        );
        assert.isTrue(
          snippets.questions.every(
            (question) => catalog.byId.get(question.id)?.hasSnippet === true,
          ),
        );
        // A bank that the certification does not have means every bank.
        assert.isAbove(yield* quiz.count(practice({ bank: "OLD", groups: ["2.2"] })), 0);
        const none = yield* Effect.flip(quiz.create(practice({ groups: ["9.9"] })));
        assert.strictEqual(none._tag, "NoMatchingQuestions");
      }),
    );

    it.effect("filters new, wrong, and bookmarked questions, and feeds the mistakes review", () =>
      Effect.gen(function* () {
        yield* at("2026-11-27T11:00:00Z");
        const quiz = yield* Quiz;
        const catalog = yield* Catalog;
        const progress = yield* ProgressStore;
        const newBefore = yield* quiz.count(practice({ filter: "new", count: 200 }));
        const id = yield* quiz.create(practice({ filter: "new", count: 1 }));
        const question = (yield* quiz.get(id)).questions[0]!;
        const catalogQuestion = catalog.byId.get(question.id)!;
        yield* quiz.answer({
          sessionId: id,
          questionId: question.id,
          selected: wrongLetters(catalogQuestion.options, catalogQuestion.answer),
          durationMs: 1000,
        });
        assert.strictEqual(
          yield* quiz.count(practice({ filter: "new", count: 200 })),
          newBefore - 1,
        );

        const mistakes = yield* quiz.get(
          yield* quiz.create(practice({ mode: "mistakes", count: 200 })),
        );
        assert.include(
          mistakes.questions.map((entry) => entry.id),
          question.id,
        );
        assert.isAbove(yield* quiz.count(practice({ filter: "wrong", count: 200 })), 0);

        yield* progress.setBookmark(question.id, true);
        yield* progress.saveNote(question.id, "Read the theory page again.");
        assert.strictEqual(yield* quiz.count(practice({ filter: "bookmarked", count: 200 })), 1);
        assert.deepStrictEqual(yield* progress.mark(question.id), {
          bookmarked: true,
          note: "Read the theory page again.",
        });
      }),
    );

    it.effect("includes background questions only when the setting allows it", () =>
      Effect.gen(function* () {
        const quiz = yield* Quiz;
        const settings = yield* SettingsStore;
        const without = yield* quiz.count(practice({ count: 200 }));
        yield* settings.update({ includeBackground: true });
        const withBackground = yield* quiz.count(practice({ count: 200 }));
        yield* settings.update({ includeBackground: false });
        assert.isAbove(withBackground, without);
      }),
    );
  });

  describe("exam simulation", () => {
    it.effect(
      "draws the questions in the split of the certification, gives no feedback, and scores unanswered as wrong",
      () =>
        Effect.gen(function* () {
          yield* at("2026-11-28T09:00:00Z");
          const quiz = yield* Quiz;
          const catalog = yield* Catalog;
          const id = yield* quiz.create(practice({ mode: "exam" }));
          const view = yield* quiz.get(id);
          assert.strictEqual(view.questions.length, EXAM_QUESTIONS);
          assert.strictEqual(
            Date.parse(view.deadlineAt ?? "") - Date.parse(view.startedAt),
            EXAM_MINUTES * 60_000,
          );
          for (const [domain, count] of EXAM_DISTRIBUTION) {
            assert.strictEqual(
              view.questions.filter((question) => question.domainId === domain).length,
              count,
            );
          }

          const first = view.questions[0]!;
          const answer = catalog.byId.get(first.id)!.answer;
          const saved = yield* quiz.answer({
            sessionId: id,
            questionId: first.id,
            selected: ["A"],
            durationMs: 1,
          });
          assert.isNull(saved.feedback);
          yield* quiz.answer({
            sessionId: id,
            questionId: first.id,
            selected: [...answer],
            durationMs: 1,
          });
          yield* quiz.setMarked({ sessionId: id, questionId: view.questions[1]!.id, marked: true });
          const during = yield* quiz.get(id);
          assert.deepStrictEqual(during.feedback, {});
          assert.deepStrictEqual(during.answers[first.id], answer);
          assert.deepStrictEqual(during.marked, [view.questions[1]!.id]);
          const open = yield* Effect.flip(quiz.result(id));
          assert.strictEqual(open._tag, "SessionOpen");

          const result = yield* quiz.finish(id);
          assert.strictEqual(result.total, EXAM_QUESTIONS);
          assert.strictEqual(result.answered, 1);
          assert.strictEqual(result.correct, 1);
          assert.closeTo(result.score, 1 / EXAM_QUESTIONS, 1e-9);
          assert.deepStrictEqual(
            result.domains.map((domain) => domain.total),
            EXAM_DISTRIBUTION.map(([, count]) => count),
          );
        }),
    );

    it.effect("draws an exam of unseen questions only, and refuses one that cannot be full", () =>
      Effect.gen(function* () {
        yield* at("2026-11-28T09:00:00Z");
        const quiz = yield* Quiz;
        const catalog = yield* Catalog;
        const answerAll = (groups: ReadonlyArray<string>, count: number) =>
          Effect.gen(function* () {
            const id = yield* quiz.create(practice({ groups: [...groups], count }));
            for (const question of (yield* quiz.get(id)).questions) {
              yield* quiz.answer({
                sessionId: id,
                questionId: question.id,
                selected: [...catalog.byId.get(question.id)!.answer],
                durationMs: 1,
              });
            }
            return (yield* quiz.get(id)).questions.map((question) => question.id);
          });

        // A few answered questions stay out of the unseen exam.
        const seen = new Set(yield* answerAll(["1.1"], 5));
        const unseen = practice({ mode: "exam", filter: "new" });
        assert.strictEqual(yield* quiz.count(unseen), EXAM_QUESTIONS);
        const exam = yield* quiz.get(yield* quiz.create(unseen));
        assert.strictEqual(exam.questions.length, EXAM_QUESTIONS);
        assert.isFalse(exam.questions.some((question) => seen.has(question.id)));
        yield* quiz.finish(exam.id);

        // With every domain 3 question answered, a full unseen exam is not possible.
        yield* answerAll(["3.1", "3.2"], 200);
        const domain3 = EXAM_DISTRIBUTION.find(([domain]) => domain === "3")![1];
        assert.strictEqual(yield* quiz.count(unseen), EXAM_QUESTIONS - domain3);
        const error = yield* Effect.flip(quiz.create(unseen));
        assert.strictEqual(error._tag, "NotEnoughUnseen");
        assert.include(
          error._tag === "NotEnoughUnseen" ? error.reason : "",
          `domain 3 is ${domain3} short`,
        );
        // A regular exam still works.
        assert.strictEqual(yield* quiz.count(practice({ mode: "exam" })), EXAM_QUESTIONS);
      }),
    );

    it.effect("closes an exam whose time ran out", () =>
      Effect.gen(function* () {
        yield* at("2026-11-29T09:00:00Z");
        const quiz = yield* Quiz;
        const id = yield* quiz.create(practice({ mode: "exam" }));
        yield* TestClock.adjust(`${EXAM_MINUTES + 2} minutes`);
        const view = yield* quiz.get(id);
        assert.isNotNull(view.finishedAt);
        const result = yield* quiz.result(id);
        assert.strictEqual(result.correct, 0);
      }),
    );

    it.effect("finds an exam left open, and closes it at its deadline once time ran out", () =>
      Effect.gen(function* () {
        yield* at("2026-11-30T09:00:00Z");
        const quiz = yield* Quiz;
        const id = yield* quiz.create(practice({ mode: "exam" }));
        const open = yield* quiz.openExam;
        assert.strictEqual(open?.id, id);

        // The learner left the page and comes back days later.
        yield* at("2026-12-04T18:00:00Z");
        assert.isNull(yield* quiz.openExam);
        const result = yield* quiz.result(id);
        assert.strictEqual(result.finishedAt, open?.deadlineAt);
      }),
    );

    it.effect("ends an exam at its deadline when the page finishes it later", () =>
      Effect.gen(function* () {
        yield* at("2026-11-30T09:00:00Z");
        const quiz = yield* Quiz;
        const id = yield* quiz.create(practice({ mode: "exam" }));
        const view = yield* quiz.get(id);

        // The computer slept with the exam page open, and the page's timer fires hours late.
        yield* at("2026-11-30T15:00:00Z");
        const result = yield* quiz.finish(id);
        assert.strictEqual(result.finishedAt, view.deadlineAt);
      }),
    );
  });

  describe("progress and stats", () => {
    it.effect("marks a question learned after three correct answers on two days", () =>
      Effect.gen(function* () {
        const quiz = yield* Quiz;
        const catalog = yield* Catalog;
        const progress = yield* ProgressStore;
        const question = catalog.byId.get("Q-040")!;
        const answerOnce = (iso: string) =>
          Effect.gen(function* () {
            yield* at(iso);
            const sessionId = yield* quiz.create(
              practice({ bank: "Q", groups: ["3.2"], count: 200 }),
            );
            yield* quiz.answer({
              sessionId,
              questionId: question.id,
              selected: [...question.answer],
              durationMs: 1,
            });
          });
        yield* answerOnce("2026-12-01T10:00:00Z");
        yield* answerOnce("2026-12-01T11:00:00Z");
        assert.strictEqual((yield* progress.progress).get(question.id)?.state, "learning");
        yield* answerOnce("2026-12-02T10:00:00Z");
        assert.strictEqual((yield* progress.progress).get(question.id)?.state, "learned");
        const history = yield* progress.history(question.id);
        assert.strictEqual(history.length, 3);
        assert.isTrue(history.every((entry) => entry.correct && entry.kind === "practice"));
      }),
    );

    it.effect("reports activity, exams, and the most missed questions", () =>
      Effect.gen(function* () {
        const quiz = yield* Quiz;
        const catalog = yield* Catalog;
        // Two exams finished without an answer.
        for (const day of ["2026-11-28T09:00:00Z", "2026-11-29T09:00:00Z"]) {
          yield* at(day);
          yield* quiz.finish(yield* quiz.create(practice({ mode: "exam" })));
        }
        // One wrong answer on the day of the report.
        yield* at("2026-12-02T10:00:00Z");
        const session = yield* quiz.create(practice({ count: 1 }));
        const question = (yield* quiz.get(session)).questions[0]!;
        yield* quiz.answer({
          sessionId: session,
          questionId: question.id,
          selected: wrongLetters(question.options, catalog.byId.get(question.id)!.answer),
          durationMs: 1,
        });

        yield* at("2026-12-02T20:00:00Z");
        const stats = yield* (yield* Stats).get;
        assert.strictEqual(stats.activity.length, 30);
        assert.strictEqual(stats.activity.at(-1)?.day, "2026-12-02");
        assert.isAtLeast(stats.activity.at(-1)?.answers ?? 0, 1);
        assert.isAtLeast(stats.exams.length, 2);
        assert.isAbove(stats.mostMissed.length, 0);
        assert.strictEqual(stats.groups.length, 6);
        // The two exams were left unanswered. An unanswered question is wrong for the
        // exam score, but it is not an answer: it gives no accuracy, so the domains
        // still lack the answers that an estimate needs.
        assert.isNull(stats.readiness.estimate);
        assert.isBelow(stats.totals.answers, 2 * EXAM_QUESTIONS);
      }),
    );
  });

  describe("due questions", () => {
    it.effect("brings a wrong answer back the next day, then after 3 days", () =>
      Effect.gen(function* () {
        const quiz = yield* Quiz;
        const catalog = yield* Catalog;
        yield* at("2027-06-01T10:00:00Z");
        const first = yield* quiz.create(practice({ count: 1 }));
        const question = (yield* quiz.get(first)).questions[0]!;
        const answer = catalog.byId.get(question.id)!.answer;
        yield* quiz.answer({
          sessionId: first,
          questionId: question.id,
          selected: wrongLetters(question.options, answer),
          durationMs: 1,
        });

        const wrong = (yield* quiz.schedules).get(question.id);
        assert.deepStrictEqual(wrong, { step: 0, lastDay: "2027-06-01", dueOn: "2027-06-02" });
        assert.notInclude(yield* quiz.due, question.id);
        assert.isAtLeast((yield* quiz.reviewSummary).dueTomorrow, 1);

        yield* at("2027-06-02T10:00:00Z");
        assert.include(yield* quiz.due, question.id);
        const review = yield* quiz.create(practice({ mode: "review", count: 200 }));
        const session = yield* quiz.get(review);
        assert.strictEqual(session.kind, "review");
        assert.include(
          session.questions.map((entry) => entry.id),
          question.id,
        );
        const result = yield* quiz.answer({
          sessionId: review,
          questionId: question.id,
          selected: [...answer],
          durationMs: 1,
        });
        assert.isTrue(result.feedback?.correct);

        const right = (yield* quiz.schedules).get(question.id);
        assert.deepStrictEqual(right, { step: 1, lastDay: "2027-06-02", dueOn: "2027-06-05" });
        assert.notInclude(yield* quiz.due, question.id);
        assert.strictEqual((yield* quiz.reviewSummary).nextDueOn !== null, true);
      }),
    );

    it.effect("has nothing to start when no question is due", () =>
      Effect.gen(function* () {
        const quiz = yield* Quiz;
        // Far in the past: no answer exists yet, so nothing is due.
        yield* at("2020-01-01T10:00:00Z");
        assert.strictEqual(yield* quiz.count(practice({ mode: "review" })), 0);
        const error = yield* Effect.flip(quiz.create(practice({ mode: "review" })));
        assert.strictEqual(error._tag, "NoMatchingQuestions");
      }),
    );
  });

  describe("shuffled options", () => {
    it.effect("shows the options in a fixed order per session, with their letters", () =>
      Effect.gen(function* () {
        const quiz = yield* Quiz;
        const catalog = yield* Catalog;
        const settings = yield* SettingsStore;
        yield* at("2027-07-01T10:00:00Z");
        const id = yield* quiz.create(practice({ bank: "Q", count: 20 }));
        const first = yield* quiz.get(id);
        const again = yield* quiz.get(id);
        assert.deepStrictEqual(
          again.questions.map((question) => question.options),
          first.questions.map((question) => question.options),
        );
        // Every option keeps its letter and its text.
        for (const question of first.questions) {
          const original = catalog.byId.get(question.id)!.options;
          assert.deepStrictEqual(
            question.options.toSorted((left, right) => left.letter.localeCompare(right.letter)),
            [...original],
          );
        }
        // Over 20 questions, at least one order differs from A, B, C, D.
        assert.isTrue(
          first.questions.some(
            (question) =>
              question.options.map((option) => option.letter).join("") !==
              catalog.byId
                .get(question.id)!
                .options.map((option) => option.letter)
                .join(""),
          ),
        );

        yield* settings.update({ shuffleOptions: false });
        const plain = yield* quiz.get(id);
        for (const question of plain.questions) {
          assert.deepStrictEqual(question.options, catalog.byId.get(question.id)!.options);
        }
        yield* settings.update({ shuffleOptions: true });
      }),
    );
  });
});
