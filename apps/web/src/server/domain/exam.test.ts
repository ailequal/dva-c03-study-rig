import { describe, expect, it } from "vitest";

import type { ExamCandidate, ExamDistribution } from "./exam";
import { drawExam, examPlanOf, examSize, shuffle } from "./exam";

/** A deterministic random source for repeatable tests. */
const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
};

const pool = (perDomain: Record<string, number>): ReadonlyArray<ExamCandidate> =>
  Object.entries(perDomain).flatMap(([domain, count]) =>
    Array.from({ length: count }, (_, index) => ({ id: `D${domain}-${index}`, domain })),
  );

/**
 * 30 questions over four domains with the weights 35, 25, 25, and 15. The
 * exact shares are 10.5, 7.5, 7.5, and 4.5: the two questions left go to the
 * first two domains.
 */
const SPLIT: ExamDistribution = [
  ["1", 11],
  ["2", 8],
  ["3", 7],
  ["4", 4],
];
const TOTAL = 30;

const domains = (weights: ReadonlyArray<number>) =>
  weights.map((weight, index) => ({
    id: String(index + 1),
    level: 1,
    title: `Domain ${index + 1}`,
    isNew: false,
    weight,
    weightLabel: `${weight}%`,
  }));

const exam = (overrides: Partial<Parameters<typeof examPlanOf>[0]["exam"]> = {}) => ({
  exam: {
    simulation: true,
    questions: TOTAL,
    minutes: 45,
    passPercent: 70,
    distribution: null,
    ...overrides,
  },
});

describe("examPlanOf", () => {
  it("splits the questions over the domains by weight", () => {
    const plan = examPlanOf(exam(), { domains: domains([35, 25, 25, 15]) });
    expect(plan).toEqual({
      enabled: true,
      questions: TOTAL,
      minutes: 45,
      passScore: 0.7,
      distribution: SPLIT,
    });
  });

  it("splits evenly when the outline has no weights", () => {
    const plan = examPlanOf(exam({ questions: 10 }), { domains: domains([25, 25, 25, 25]) });
    expect(plan.distribution.map(([, count]) => count)).toEqual([3, 3, 2, 2]);
  });

  it("takes the split of the certification file when it sets one", () => {
    const plan = examPlanOf(exam({ questions: 10, distribution: { "1": 7, "3": 3 } }), {
      domains: domains([40, 30, 30]),
    });
    expect(plan.distribution).toEqual([
      ["1", 7],
      ["2", 0],
      ["3", 3],
    ]);
  });

  it("reports a simulation that the certification turns off", () => {
    expect(examPlanOf(exam({ simulation: false }), { domains: domains([100]) }).enabled).toBe(
      false,
    );
  });
});

describe("drawExam", () => {
  it("draws the questions in the proportions of the split", () => {
    const { ids, missing } = drawExam(
      SPLIT,
      pool({ "1": 60, "2": 50, "3": 40, "4": 40 }),
      new Set(),
      seeded(1),
    );
    expect(ids).toHaveLength(TOTAL);
    expect(new Set(ids).size).toBe(TOTAL);
    expect(missing).toEqual([]);
    for (const [domain, count] of SPLIT) {
      expect(ids.filter((id) => id.startsWith(`D${domain}-`))).toHaveLength(count);
    }
  });

  it("avoids the questions of the previous exam while others remain", () => {
    const candidates = pool({ "1": 25, "2": 8, "3": 7, "4": 4 });
    const previous = new Set(["D1-0", "D1-1", "D1-2", "D1-3", "D1-4", "D2-0"]);
    const { ids } = drawExam(SPLIT, candidates, previous, seeded(2));
    expect(ids.filter((id) => id.startsWith("D1-") && previous.has(id))).toEqual([]);
    // Domain 2 has exactly 8 questions, so the repeated one is still used.
    expect(ids).toContain("D2-0");
  });

  it("makes the exam shorter when a domain has too few questions", () => {
    const { ids, missing } = drawExam(
      SPLIT,
      pool({ "1": 11, "2": 8, "3": 3, "4": 4 }),
      new Set(),
      seeded(3),
    );
    expect(ids).toHaveLength(26);
    expect(missing).toEqual([["3", 4]]);
  });
});

describe("examSize", () => {
  it("is the full size for a large pool and follows the split for a small one", () => {
    expect(examSize(SPLIT, pool({ "1": 100, "2": 100, "3": 100, "4": 100 }))).toBe(TOTAL);
    // Domain 2 needs 8 and has 5; the others are full.
    expect(examSize(SPLIT, pool({ "1": 100, "2": 5, "3": 100, "4": 100 }))).toBe(TOTAL - 3);
    expect(examSize(SPLIT, [])).toBe(0);
  });
});

describe("shuffle", () => {
  it("keeps every item", () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded(4)).toSorted((left, right) => left - right)).toEqual([
      1, 2, 3, 4, 5,
    ]);
  });
});
