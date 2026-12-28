import { describe, expect, it } from "vitest";

import { bestStreak, currentStreak, dailyGoal } from "./goal";
import type { QuestionProgress } from "./mastery";
import { NEW_QUESTION } from "./mastery";
import { reachedMilestones } from "./milestones";
import type { MilestoneFacts } from "./milestones";
import {
  dailyMinutes,
  isThin,
  pickCards,
  pickDailyQuestions,
  pickQuestions,
  recapCompletesTopic,
} from "./recap";
import { groupTiles, tileLevel } from "./tiles";

const progress = (overrides: Partial<QuestionProgress>): QuestionProgress => ({
  ...NEW_QUESTION,
  attempts: 1,
  lastAnsweredAt: "2026-11-27T10:00:00.000Z",
  ...overrides,
});
const identity = <B>(list: ReadonlyArray<B>): ReadonlyArray<B> => list;

const wrong = (ids: ReadonlyArray<string>) =>
  new Map(ids.map((id) => [id, progress({ state: "learning", lastCorrect: false })]));

describe("tileLevel", () => {
  it("uses the thresholds of 40% and 80%", () => {
    expect(tileLevel(0, 0)).toBe("not-started");
    expect(tileLevel(1, 0)).toBe("started");
    expect(tileLevel(5, 0.399)).toBe("started");
    expect(tileLevel(5, 0.4)).toBe("halfway");
    expect(tileLevel(5, 0.799)).toBe("halfway");
    expect(tileLevel(5, 0.8)).toBe("strong");
    expect(tileLevel(5, 1)).toBe("strong");
  });
});

describe("groupTiles", () => {
  const questions = [
    { id: "q1", groupId: "1.1", objective: "1.1.1" },
    { id: "q2", groupId: "1.1", objective: "1.1.1" },
    { id: "q3", groupId: "1.1", objective: "1.1.1" },
    { id: "q4", groupId: "1.1", objective: "1.1.2" },
    { id: "q5", groupId: "1.1", objective: "1.1.2" },
    { id: "q6", groupId: "1.2", objective: "1.2.1" },
  ];
  const groups = [
    { id: "1.1", objectives: ["1.1.1", "1.1.2"] },
    { id: "1.2", objectives: ["1.2.1"] },
    { id: "1.3", objectives: ["1.3.1"] },
  ];

  it("counts learned questions, accuracy, and levels per group and objective", () => {
    const map = new Map([
      ["q1", progress({ state: "learned", lastCorrect: true })],
      ["q2", progress({ state: "learned", lastCorrect: true })],
      ["q3", progress({ state: "learning", lastCorrect: false })],
    ]);
    const [first, second, third] = groupTiles(groups, questions, map);
    expect(first).toMatchObject({
      learned: 2,
      total: 5,
      attempted: 3,
      level: "halfway",
      warning: false,
    });
    expect(first?.accuracy).toBeCloseTo(2 / 3);
    expect(first?.objectives).toEqual([
      { id: "1.1.1", questions: 3, learned: 2, accuracy: 2 / 3, fewQuestions: false },
      { id: "1.1.2", questions: 2, learned: 0, accuracy: null, fewQuestions: true },
    ]);
    expect(second?.level).toBe("not-started");
    expect(third).toMatchObject({ total: 0, level: "not-started" });
  });

  it("warns under 60% accuracy only from 5 attempted questions", () => {
    expect(groupTiles(groups, questions, wrong(["q1", "q2", "q3", "q4"]))[0]?.warning).toBe(false);
    expect(groupTiles(groups, questions, wrong(["q1", "q2", "q3", "q4", "q5"]))[0]?.warning).toBe(
      true,
    );
  });
});

describe("dailyGoal", () => {
  it("caps each part at its target and is met when both are reached", () => {
    expect(
      dailyGoal({ cardTarget: 20, cardsDone: 30, questionTarget: 10, questionsDone: 5 }),
    ).toMatchObject({
      progress: 25 / 30,
      met: false,
    });
    expect(
      dailyGoal({ cardTarget: 20, cardsDone: 20, questionTarget: 10, questionsDone: 12 }).met,
    ).toBe(true);
  });

  it("counts a day without cards on questions alone", () => {
    expect(
      dailyGoal({ cardTarget: 0, cardsDone: 0, questionTarget: 10, questionsDone: 10 }),
    ).toMatchObject({
      progress: 1,
      met: true,
    });
  });
});

describe("streaks", () => {
  const days = new Set(["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-25", "2026-11-26"]);

  it("ends today or yesterday, so an unfinished day does not break it", () => {
    expect(currentStreak(days, "2026-11-26")).toBe(2);
    expect(currentStreak(days, "2026-11-27")).toBe(2);
    expect(currentStreak(new Set([...days, "2026-11-27"]), "2026-11-27")).toBe(3);
  });

  it("is broken by a missed day", () => {
    expect(currentStreak(days, "2026-11-28")).toBe(0);
    expect(currentStreak(new Set(), "2026-11-28")).toBe(0);
  });

  it("crosses month ends and keeps the best run", () => {
    expect(currentStreak(new Set(["2026-11-30", "2026-12-01"]), "2026-12-01")).toBe(2);
    expect(bestStreak(days)).toBe(3);
    expect(bestStreak(new Set())).toBe(0);
  });
});

describe("recap selection", () => {
  it("takes cards not known last time first, then new cards, then the others", () => {
    const cards = [
      { id: "known", lastKnew: true },
      { id: "new-1", lastKnew: null },
      { id: "missed", lastKnew: false },
      { id: "new-2", lastKnew: null },
    ];
    expect(pickCards(cards, 3, identity)).toEqual(["missed", "new-1", "new-2"]);
  });

  it("takes learning questions first, then new, then learned", () => {
    const questions = [
      { id: "learned", state: "learned" as const },
      { id: "new", state: "new" as const },
      { id: "learning", state: "learning" as const },
    ];
    expect(pickQuestions(questions, 5, identity)).toEqual(["learning", "new", "learned"]);
  });

  it("uses what a thin topic has and says that it is thin", () => {
    expect(pickCards([{ id: "only", lastKnew: null }], 4, identity)).toEqual(["only"]);
    expect(isThin(1, 3, 5)).toBe(true);
    expect(isThin(4, 3, 2)).toBe(true);
    expect(isThin(4, 3, 5)).toBe(false);
  });

  it("completes a topic with 3 correct answers, or all of them when there are fewer", () => {
    const cards = { cards: 7, cardsKnown: 0 };
    expect(recapCompletesTopic({ questions: 5, correct: 3, ...cards })).toBe(true);
    expect(recapCompletesTopic({ questions: 5, correct: 2, ...cards })).toBe(false);
    expect(recapCompletesTopic({ questions: 2, correct: 2, ...cards })).toBe(true);
    expect(recapCompletesTopic({ questions: 2, correct: 1, ...cards })).toBe(false);
    // Without questions, every card must be known: ending the recap at once is not enough.
    expect(recapCompletesTopic({ questions: 0, correct: 0, cards: 7, cardsKnown: 0 })).toBe(false);
    expect(recapCompletesTopic({ questions: 0, correct: 0, cards: 7, cardsKnown: 6 })).toBe(false);
    expect(recapCompletesTopic({ questions: 0, correct: 0, cards: 7, cardsKnown: 7 })).toBe(true);
    expect(recapCompletesTopic({ questions: 0, correct: 0, cards: 0, cardsKnown: 0 })).toBe(false);
  });
});

describe("reachedMilestones", () => {
  const none: MilestoneFacts = {
    finishedSessions: 0,
    finishedExams: 0,
    bestExamScore: null,
    passScore: 0.7,
    answers: 0,
    learnedQuestions: 0,
    learnedCards: 0,
    bestStreak: 0,
    tiles: [
      { groupId: "1.1", level: "not-started" },
      { groupId: "2.1", level: "not-started" },
    ],
  };

  it("reaches nothing without activity", () => {
    expect(reachedMilestones(none).size).toBe(0);
  });

  it("reaches each milestone at its threshold", () => {
    const reached = reachedMilestones({
      finishedSessions: 1,
      finishedExams: 1,
      bestExamScore: 0.7,
      passScore: 0.7,
      answers: 100,
      learnedQuestions: 100,
      learnedCards: 250,
      bestStreak: 7,
      tiles: [
        { groupId: "1.1", level: "strong" },
        { groupId: "2.1", level: "started" },
      ],
    });
    expect([...reached].toSorted()).toEqual([
      "all-groups-started",
      "cards-learned-250",
      "domain-strong",
      "exam-passed",
      "first-exam",
      "first-session",
      "questions-100",
      "questions-learned-100",
      "streak-7",
    ]);
  });

  it("does not pass an exam below the pass mark", () => {
    expect(
      reachedMilestones({ ...none, finishedExams: 1, bestExamScore: 0.69 }).has("exam-passed"),
    ).toBe(false);
  });
});

const keepOrder = <B>(list: ReadonlyArray<B>): ReadonlyArray<B> => list;

describe("pickDailyQuestions", () => {
  it("takes up to 10 due questions and adds nothing when at least 5 are due", () => {
    const due = Array.from({ length: 12 }, (_, index) => `Q-${String(index + 1).padStart(3, "0")}`);
    expect(
      pickDailyQuestions({ due, pathTopic: ["OLD-001"], fresh: ["OLD-002"] }, keepOrder),
    ).toEqual(due.slice(0, 10));
    expect(
      pickDailyQuestions({ due: due.slice(0, 5), pathTopic: ["OLD-001"], fresh: [] }, keepOrder),
    ).toEqual(due.slice(0, 5));
  });

  it("fills up to 5 from the path topic first, then from new questions, without repeats", () => {
    expect(
      pickDailyQuestions(
        {
          due: ["Q-001"],
          pathTopic: ["Q-001", "Q-002", "Q-003"],
          fresh: ["Q-003", "Q-004", "Q-005", "Q-006"],
        },
        keepOrder,
      ),
    ).toEqual(["Q-001", "Q-002", "Q-003", "Q-004", "Q-005"]);
  });

  it("returns what exists when there is not enough", () => {
    expect(pickDailyQuestions({ due: [], pathTopic: [], fresh: ["Q-009"] }, keepOrder)).toEqual([
      "Q-009",
    ]);
  });
});

describe("dailyMinutes", () => {
  it("counts 20 seconds per card and 90 seconds per question, rounded up", () => {
    expect(dailyMinutes(15, 5)).toBe(13);
    expect(dailyMinutes(1, 0)).toBe(1);
    expect(dailyMinutes(0, 0)).toBe(0);
  });
});
