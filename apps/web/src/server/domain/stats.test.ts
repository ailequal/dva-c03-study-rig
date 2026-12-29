import { describe, expect, it } from "vitest";

import type { QuestionProgress } from "./mastery";
import { NEW_QUESTION } from "./mastery";
import type { StatsQuestion } from "./stats";
import { activity, coverage, mostMissed, readiness, groupAccuracy } from "./stats";

const DOMAINS = [
  { id: "1", weight: 30 },
  { id: "2", weight: 26 },
  { id: "3", weight: 22 },
  { id: "4", weight: 22 },
];

const question = (
  id: string,
  domain: string,
  extra: Partial<StatsQuestion> = {},
): StatsQuestion => ({
  id,
  domain,
  group: `${domain}.1`,
  eligible: true,
  background: false,
  ...extra,
});

const answered = (
  lastCorrect: boolean,
  wrong = lastCorrect ? 0 : 1,
  last = "2026-11-20T10:00:00Z",
  first: { readonly correct: boolean; readonly at: string } = { correct: lastCorrect, at: last },
): QuestionProgress => ({
  ...NEW_QUESTION,
  state: "learning",
  attempts: 1 + wrong,
  wrong,
  lastCorrect,
  lastAnsweredAt: last,
  firstCorrect: first.correct,
  firstAnsweredAt: first.at,
});

/** Ten questions per domain; in each domain the first `correct` were answered right, the rest wrong. */
const fixture = (correct: Record<string, number>) => {
  const questions: Array<StatsQuestion> = [];
  const progress = new Map<string, QuestionProgress>();
  for (const { id: domain } of DOMAINS) {
    for (let index = 0; index < 10; index += 1) {
      const id = `${domain}-${index}`;
      questions.push(question(id, domain));
      progress.set(id, answered(index < (correct[domain] ?? 0)));
    }
  }
  return { questions, progress };
};

describe("readiness", () => {
  it("weights the domain accuracies like the exam", () => {
    const { questions, progress } = fixture({ "1": 10, "2": 5, "3": 8, "4": 6 });
    const result = readiness(questions, progress, DOMAINS);
    expect(result.domains.map((domain) => domain.accuracy)).toEqual([1, 0.5, 0.8, 0.6]);
    expect(result.estimate).toBeCloseTo((30 * 1 + 26 * 0.5 + 22 * 0.8 + 22 * 0.6) / 100, 10);
  });

  it("has no estimate while a domain has fewer than 10 attempted questions", () => {
    const { questions, progress } = fixture({ "1": 10, "2": 10, "3": 10, "4": 10 });
    progress.delete("4-0");
    const result = readiness(questions, progress, DOMAINS);
    expect(result.domains[3]).toMatchObject({ attempted: 9, accuracy: null });
    expect(result.estimate).toBeNull();
  });

  it("counts the first answer, so answering known questions again does not raise it", () => {
    const { questions, progress } = fixture({ "1": 5, "2": 10, "3": 10, "4": 10 });
    // Domain 1: the five wrong first answers were later answered right.
    for (let index = 5; index < 10; index += 1) {
      progress.set(
        `1-${index}`,
        answered(true, 1, "2026-11-25T10:00:00Z", { correct: false, at: "2026-11-20T10:00:00Z" }),
      );
    }
    const result = readiness(questions, progress, DOMAINS);
    expect(result.domains[0]?.accuracy).toBe(0.5);
    expect(result.estimate).toBeCloseTo((30 * 0.5 + 26 + 22 + 22) / 100, 10);
    expect(result.lastAnswers).toBe(1);
  });

  it("uses the 40 most recent first answers of a domain", () => {
    const { questions, progress } = fixture({ "1": 10, "2": 10, "3": 10, "4": 10 });
    // Domain 2 gets 50 first answers: 10 old wrong ones, then 40 recent right ones.
    for (let index = 0; index < 50; index += 1) {
      const id = `2-extra-${index}`;
      const day = index < 10 ? "2026-11-01" : "2026-11-30";
      questions.push(question(id, "2"));
      progress.set(id, answered(index >= 10, undefined, `${day}T10:00:00Z`));
    }
    const domain = readiness(questions, progress, DOMAINS).domains[1];
    expect(domain).toMatchObject({ attempted: 40, correct: 40, accuracy: 1 });
  });

  it("counts the questions of each domain that were never answered", () => {
    const { questions, progress } = fixture({ "1": 10, "2": 10, "3": 10, "4": 10 });
    questions.push(question("3-new", "3"), question("3-legacy", "3", { eligible: false }));
    expect(readiness(questions, progress, DOMAINS).domains.map((domain) => domain.unseen)).toEqual([
      0, 0, 1, 0,
    ]);
  });

  it("ignores questions that are not eligible", () => {
    const { questions, progress } = fixture({ "1": 10, "2": 10, "3": 10, "4": 10 });
    questions.push(question("1-legacy", "1", { eligible: false }));
    progress.set("1-legacy", answered(false));
    expect(readiness(questions, progress, DOMAINS).domains[0]?.accuracy).toBe(1);
  });
});

describe("coverage", () => {
  it("counts states per domain and keeps background questions apart", () => {
    const questions = [
      question("a", "1"),
      question("b", "1"),
      question("c", "2"),
      question("bg", "none", { background: true, eligible: false }),
      question("old", "1", { eligible: false }),
    ];
    const progress = new Map<string, QuestionProgress>([
      ["a", { ...answered(true), state: "learned" }],
      ["c", answered(false)],
    ]);
    const result = coverage(questions, progress, ["1", "2"]);
    expect(result.domains).toEqual([
      { id: "1", new: 1, learning: 0, learned: 1 },
      { id: "2", new: 0, learning: 1, learned: 0 },
    ]);
    expect(result.total).toEqual({ new: 1, learning: 1, learned: 1 });
    expect(result.background).toEqual({ new: 1, learning: 0, learned: 0 });
  });
});

describe("groupAccuracy", () => {
  it("sorts the weakest group first and groups without answers last", () => {
    const questions = [question("a", "1"), question("b", "2"), question("c", "3")];
    const progress = new Map([
      ["a", answered(true)],
      ["b", answered(false)],
    ]);
    expect(
      groupAccuracy(questions, progress, ["1.1", "2.1", "3.1"]).map((group) => [
        group.id,
        group.accuracy,
      ]),
    ).toEqual([
      ["2.1", 0],
      ["1.1", 1],
      ["3.1", null],
    ]);
  });
});

describe("activity", () => {
  it("counts answers per day, with empty days", () => {
    const result = activity(
      [{ day: "2026-11-25" }, { day: "2026-11-27" }, { day: "2026-11-27" }, { day: "2026-10-01" }],
      "2026-11-27",
      3,
    );
    expect(result).toEqual([
      { day: "2026-11-25", answers: 1 },
      { day: "2026-11-26", answers: 0 },
      { day: "2026-11-27", answers: 2 },
    ]);
  });
});

describe("mostMissed", () => {
  it("orders by wrong answers, then by the most recent", () => {
    const progress = new Map<string, QuestionProgress>([
      ["a", answered(false, 1, "2026-11-20T10:00:00Z")],
      ["b", answered(false, 3)],
      ["c", answered(false, 1, "2026-11-25T10:00:00Z")],
      ["d", answered(true)],
    ]);
    expect(mostMissed(progress, 10).map((entry) => entry.id)).toEqual(["b", "c", "a"]);
    expect(mostMissed(progress, 1)).toHaveLength(1);
  });
});
