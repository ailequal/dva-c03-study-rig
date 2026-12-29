import { describe, expect, it } from "vitest";

import { keepsOptionOrder, optionOrder } from "./options";

const LETTERS = ["A", "B", "C", "D"];

describe("optionOrder", () => {
  it("is a permutation of the letters, the same for the same seed", () => {
    const order = optionOrder(LETTERS, "session-1:Q-001");
    expect(order.toSorted()).toEqual(LETTERS);
    expect(optionOrder(LETTERS, "session-1:Q-001")).toEqual(order);
  });

  it("changes with the seed, and does not keep A first most of the time", () => {
    const orders = Array.from({ length: 200 }, (_, index) =>
      optionOrder(LETTERS, `session-${index}:Q-001`).join(""),
    );
    expect(new Set(orders).size).toBeGreaterThan(12);
    // Each letter should come first about a quarter of the time.
    for (const letter of LETTERS) {
      const first = orders.filter((order) => order.startsWith(letter)).length;
      expect(first).toBeGreaterThan(25);
      expect(first).toBeLessThan(80);
    }
  });
});

describe("keepsOptionOrder", () => {
  it("keeps True/False questions in order", () => {
    expect(keepsOptionOrder(["True", "False"])).toBe(true);
  });

  it("keeps options that point at a position", () => {
    expect(keepsOptionOrder(["One", "Two", "All of the above"])).toBe(true);
    expect(keepsOptionOrder(["One", "Two", "None of the above"])).toBe(true);
    expect(keepsOptionOrder(["One", "The last option", "Two"])).toBe(true);
  });

  it("shuffles options that name other options by letter, since letters stay with them", () => {
    expect(keepsOptionOrder(["One", "Two", "Both A and B"])).toBe(false);
    expect(keepsOptionOrder(["One", "Option C is also correct", "Three"])).toBe(false);
  });

  it("shuffles ordinary options, also those that mention above or below", () => {
    expect(
      keepsOptionOrder([
        "Raise the integration timeout of the method above the default value",
        "Set reserved concurrency below `max_connections`",
        "Set `ConsistentRead` to `true`",
      ]),
    ).toBe(false);
  });
});
