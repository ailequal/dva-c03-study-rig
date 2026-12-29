import { describe, expect, it } from "vitest";

import { daysEndingWith, isValidTimeZone, studyDay } from "./day";

describe("studyDay", () => {
  it("uses the local date of the time zone", () => {
    expect(studyDay(new Date("2026-11-27T10:00:00Z"), "Europe/Rome", 4)).toBe("2026-11-27");
    // 15:00 UTC is 05:00 of the next day at UTC+14.
    expect(studyDay(new Date("2026-11-27T15:00:00Z"), "Pacific/Kiritimati", 4)).toBe("2026-11-28");
  });

  it("counts a late-night answer for the day before until the start hour", () => {
    // 03:30 in Rome is 02:30 UTC in November.
    expect(studyDay(new Date("2026-11-27T02:30:00Z"), "Europe/Rome", 4)).toBe("2026-11-26");
    // 04:30 in Rome is 03:30 UTC.
    expect(studyDay(new Date("2026-11-27T03:30:00Z"), "Europe/Rome", 4)).toBe("2026-11-27");
    expect(studyDay(new Date("2026-11-27T02:30:00Z"), "Europe/Rome", 0)).toBe("2026-11-27");
  });

  it("follows the clock on the days of a daylight saving change", () => {
    // 2026-03-29 in Rome: 02:00 jumps to 03:00. 04:30 local is 02:30 UTC.
    expect(studyDay(new Date("2026-03-29T02:30:00Z"), "Europe/Rome", 4)).toBe("2026-03-29");
    // 03:30 local is 01:30 UTC, before the start hour.
    expect(studyDay(new Date("2026-03-29T01:30:00Z"), "Europe/Rome", 4)).toBe("2026-03-28");
    // 2026-10-25 in Rome: 03:00 goes back to 02:00. 03:30 local, after the change, is 02:30 UTC.
    expect(studyDay(new Date("2026-10-25T02:30:00Z"), "Europe/Rome", 4)).toBe("2026-10-24");
    // 04:00 local is 03:00 UTC.
    expect(studyDay(new Date("2026-10-25T03:00:00Z"), "Europe/Rome", 4)).toBe("2026-10-25");
  });

  it("goes back across a month and a year boundary", () => {
    expect(studyDay(new Date("2027-01-01T01:00:00Z"), "Europe/Rome", 4)).toBe("2026-12-31");
  });
});

describe("isValidTimeZone", () => {
  it("accepts IANA names and rejects others", () => {
    expect(isValidTimeZone("Europe/Rome")).toBe(true);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
  });
});

describe("daysEndingWith", () => {
  it("lists the days oldest first, across a month boundary", () => {
    expect(daysEndingWith("2026-12-02", 4)).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });
});
