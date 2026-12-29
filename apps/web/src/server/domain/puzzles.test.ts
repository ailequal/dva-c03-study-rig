import { describe, expect, it } from "vitest";

import { seededRandom } from "./exam";
import { NEW_QUESTION } from "./mastery";
import { checkOrder, isPermutation, scramble, stepId } from "./puzzles";
import { groupTiles } from "./tiles";

describe("scramble", () => {
  it("never returns the correct order, for many seeds and sizes", () => {
    for (let size = 2; size <= 8; size += 1) {
      const steps = Array.from({ length: size }, (_, index) => `s${index}`);
      for (let seed = 0; seed < 200; seed += 1) {
        const order = scramble(steps, seededRandom(seed / 200));
        expect(order).not.toEqual(steps);
        expect([...order].toSorted()).toEqual([...steps].toSorted());
      }
    }
  });

  it("rotates when the shuffle gives the correct order", () => {
    expect(scramble(["a", "b", "c"], () => 0.999)).not.toEqual(["a", "b", "c"]);
  });
});

describe("checkOrder and isPermutation", () => {
  it("marks each position as in place or not", () => {
    expect(checkOrder(["a", "b", "c", "d"], ["a", "c", "b", "d"])).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });

  it("accepts only an order that uses every step once", () => {
    expect(isPermutation(["a", "b", "c"], ["c", "a", "b"])).toBe(true);
    expect(isPermutation(["a", "b", "c"], ["a", "a", "b"])).toBe(false);
    expect(isPermutation(["a", "b", "c"], ["a", "b"])).toBe(false);
    expect(isPermutation(["a", "b", "c"], ["a", "b", "x"])).toBe(false);
  });
});

describe("stepId", () => {
  it("is stable, opaque, and different per puzzle", () => {
    expect(stepId("ORD-001", "`Init`")).toMatch(/^[0-9a-f]{10}$/);
    expect(stepId("ORD-001", "`Init`")).toBe(stepId("ORD-001", "`Init`"));
    expect(stepId("ORD-001", "`Init`")).not.toBe(stepId("ORD-002", "`Init`"));
  });
});

describe("mastery with puzzles", () => {
  const groups = [{ id: "1.1", objectives: ["1.1.1"] }];
  const questions = [
    { id: "q1", groupId: "1.1", objective: "1.1.1" },
    { id: "q2", groupId: "1.1", objective: "1.1.1" },
    { id: "q3", groupId: "1.1", objective: "1.1.1" },
  ];
  const learned = new Map([
    ["q1", { ...NEW_QUESTION, state: "learned" as const, attempts: 3, lastCorrect: true }],
  ]);
  const puzzles = [{ id: "ORD-001", groupId: "1.1" }];

  it("adds solved puzzles to the learned questions and puzzles to the total", () => {
    const [tile] = groupTiles(
      groups,
      questions,
      learned,
      puzzles,
      new Map([["ORD-001", { checked: true, solved: true }]]),
    );
    expect(tile?.mastery).toBe(2 / 4);
    expect(tile).toMatchObject({ puzzlesSolved: 1, puzzlesTotal: 1, level: "halfway" });
  });

  it("starts a group with a checked puzzle alone", () => {
    const [tile] = groupTiles(
      groups,
      questions,
      new Map(),
      puzzles,
      new Map([["ORD-001", { checked: true, solved: false }]]),
    );
    expect(tile?.level).toBe("started");
    expect(tile?.mastery).toBe(0);
  });
});
