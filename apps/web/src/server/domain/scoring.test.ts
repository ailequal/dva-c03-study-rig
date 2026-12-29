import { describe, expect, it } from "vitest";

import { isCorrect, normalizeSelection } from "./scoring";

describe("isCorrect", () => {
  it("accepts the exact answer in any order", () => {
    expect(isCorrect(["B"], ["B"])).toBe(true);
    expect(isCorrect(["D", "a"], ["A", "D"])).toBe(true);
  });

  it("scores multiple response all or nothing", () => {
    expect(isCorrect(["A"], ["A", "D"])).toBe(false);
    expect(isCorrect(["A", "C", "D"], ["A", "D"])).toBe(false);
    expect(isCorrect([], ["A"])).toBe(false);
  });

  it("normalizes a selection", () => {
    expect(normalizeSelection(["c", " a ", "C", ""])).toEqual(["A", "C"]);
  });
});
