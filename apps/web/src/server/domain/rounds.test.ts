import { describe, expect, it } from "vitest";

import { seededRandom } from "./exam";
import { GRACE_MS, SECONDS_PER_ITEM, isLate, lastAnswers, pickItems } from "./rounds";

const IDS = ["QP-001", "QP-002", "QP-003", "QP-004", "QP-005", "QP-006"];
const history = new Map([
  ["QP-001", { correct: true, answeredAt: "2026-12-09T10:00:00Z" }],
  ["QP-002", { correct: false, answeredAt: "2026-12-09T11:00:00Z" }],
  ["QP-003", { correct: true, answeredAt: "2026-12-08T10:00:00Z" }],
  ["QP-004", { correct: false, answeredAt: "2026-12-07T10:00:00Z" }],
]);

describe("pickItems", () => {
  it("takes never answered items first, then missed, then the least recent", () => {
    const picked = pickItems(IDS, history, { size: 6, onlyMissed: false }, seededRandom(1));
    expect(new Set(picked.slice(0, 2))).toEqual(new Set(["QP-005", "QP-006"]));
    expect(new Set(picked.slice(2, 4))).toEqual(new Set(["QP-002", "QP-004"]));
    expect(picked.slice(4)).toEqual(["QP-003", "QP-001"]);
  });

  it("cuts to the round size and can take only missed items", () => {
    expect(pickItems(IDS, history, { size: 3, onlyMissed: false }, seededRandom(2))).toHaveLength(
      3,
    );
    expect(
      new Set(pickItems(IDS, history, { size: 10, onlyMissed: true }, seededRandom(3))),
    ).toEqual(new Set(["QP-002", "QP-004"]));
    expect(pickItems(IDS, new Map(), { size: 10, onlyMissed: true }, seededRandom(4))).toEqual([]);
  });
});

describe("lastAnswers", () => {
  it("keeps the latest answer of each item", () => {
    const last = lastAnswers([
      { itemId: "QP-001", correct: false, answeredAt: "2026-12-09T10:00:00Z" },
      { itemId: "QP-001", correct: true, answeredAt: "2026-12-09T12:00:00Z" },
      { itemId: "QP-001", correct: false, answeredAt: "2026-12-09T11:00:00Z" },
    ]);
    expect(last.get("QP-001")).toEqual({ correct: true, answeredAt: "2026-12-09T12:00:00Z" });
  });
});

describe("isLate", () => {
  it("allows the time limit plus the grace, and never in an untimed round", () => {
    const limit = SECONDS_PER_ITEM * 1000 + GRACE_MS;
    expect(isLate(limit, true)).toBe(false);
    expect(isLate(limit + 1, true)).toBe(true);
    expect(isLate(10 * limit, false)).toBe(false);
  });
});
