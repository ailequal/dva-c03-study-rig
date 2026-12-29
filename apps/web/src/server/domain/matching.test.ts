import { describe, expect, it } from "vitest";

import { isCompletePairing, wrongPairs } from "./matching";

const LEFT = ["l1", "l2", "l3", "l4"];
const RIGHT = ["r1", "r2", "r3", "r4"];
const CORRECT = new Map(LEFT.map((left, index) => [left, RIGHT[index] ?? ""]));
const pairing = (rights: ReadonlyArray<string>) =>
  LEFT.map((left, index) => ({ left, right: rights[index] ?? "" }));

describe("isCompletePairing", () => {
  it("accepts every left item paired with a different right item", () => {
    expect(isCompletePairing(LEFT, RIGHT, pairing(["r2", "r1", "r4", "r3"]))).toBe(true);
  });

  it("refuses a missing pair, a right item used twice, or an unknown item", () => {
    expect(isCompletePairing(LEFT, RIGHT, pairing(["r1", "r2", "r3"]).slice(0, 3))).toBe(false);
    expect(isCompletePairing(LEFT, RIGHT, pairing(["r1", "r1", "r3", "r4"]))).toBe(false);
    expect(isCompletePairing(LEFT, RIGHT, pairing(["r1", "r2", "r3", "rx"]))).toBe(false);
  });
});

describe("wrongPairs", () => {
  it("names the left items whose pair is wrong, in left order", () => {
    expect(wrongPairs(CORRECT, LEFT, pairing(RIGHT))).toEqual([]);
    expect(wrongPairs(CORRECT, LEFT, pairing(["r1", "r3", "r2", "r4"]))).toEqual(["l2", "l3"]);
  });
});
