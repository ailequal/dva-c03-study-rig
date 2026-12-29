import { describe, expect, it } from "vitest";

import { oneDecimal, percent } from "../src/format.ts";

describe("oneDecimal", () => {
  it.each([
    [0, "0.0"],
    [36.0577, "36.1"],
    [12.25, "12.2"],
    [12.75, "12.8"],
    [0.25, "0.2"],
    [99.95, "100.0"],
    [12.45, "12.4"],
    [12.35, "12.3"],
    [1.15, "1.1"],
    [7.25, "7.2"],
    [8.25, "8.2"],
  ])("formats %s as %s", (value, expected) => {
    expect(oneDecimal(value)).toBe(expected);
  });

  it("computes a percentage", () => {
    expect(percent(75, 208)).toBe("36.1");
    expect(percent(1, 4)).toBe("25.0");
  });
});
