import { describe, expect, it } from "vitest";

import { MAX_TRIES, afterTry, isFinished } from "./bugs";

const OPEN = { checks: 0, revealed: false, solvedAt: null };
const NOW = "2026-12-09T10:00:00.000Z";

describe("afterTry", () => {
  it("solves the snippet on a right first try", () => {
    expect(afterTry(OPEN, true, NOW)).toEqual({ checks: 1, revealed: false, solvedAt: NOW });
  });

  it("leaves one more try after a wrong first try", () => {
    const next = afterTry(OPEN, false, NOW);
    expect(next).toEqual({ checks: 1, revealed: false, solvedAt: null });
    expect(isFinished(next)).toBe(false);
  });

  it("solves on a right second try, and shows the answer after a second wrong try", () => {
    const once = afterTry(OPEN, false, NOW);
    expect(afterTry(once, true, NOW).solvedAt).toBe(NOW);
    const twice = afterTry(once, false, NOW);
    expect(twice).toEqual({ checks: MAX_TRIES, revealed: true, solvedAt: null });
    expect(isFinished(twice)).toBe(true);
  });

  it("does not change a finished snippet", () => {
    const solved = { checks: 1, revealed: false, solvedAt: NOW };
    expect(afterTry(solved, false, "later")).toBe(solved);
    const shown = { checks: 2, revealed: true, solvedAt: null };
    expect(afterTry(shown, true, "later")).toBe(shown);
  });
});
