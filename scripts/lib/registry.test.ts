import { describe, expect, it } from "vitest";

import { retryDelayMs } from "./registry.ts";

describe("retryDelayMs", () => {
  it("uses the seconds of the Retry-After header", () => {
    expect(retryDelayMs("3", 2000)).toBe(3000);
    expect(retryDelayMs("0", 2000)).toBe(0);
  });

  it("falls back when the header is missing or not a number of seconds", () => {
    expect(retryDelayMs(null, 2000)).toBe(2000);
    expect(retryDelayMs("", 2000)).toBe(2000);
    expect(retryDelayMs("Wed, 21 Oct 2026 07:28:00 GMT", 5000)).toBe(5000);
    expect(retryDelayMs("-1", 5000)).toBe(5000);
  });

  it("never waits more than one minute", () => {
    expect(retryDelayMs("3600", 2000)).toBe(60_000);
  });
});
