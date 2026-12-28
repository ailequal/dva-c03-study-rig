import { describe, expect, it } from "vitest";

import type { AttemptRecord } from "./mastery";
import { dueQuestions, reviewSchedule, reviewStep, schedulesByQuestion } from "./review";

const attempt = (
  correct: boolean,
  day: string,
  time = "10:00",
  questionId = "Q-001",
): AttemptRecord => ({
  questionId,
  correct,
  day,
  answeredAt: `${day}T${time}:00.000Z`,
});

describe("reviewStep", () => {
  it("is 0 when the last answer is wrong", () => {
    expect(reviewStep([attempt(true, "2026-11-20"), attempt(false, "2026-11-21")])).toBe(0);
  });

  it("counts different days with a correct answer, not answers", () => {
    expect(
      reviewStep([
        attempt(true, "2026-11-20", "09:00"),
        attempt(true, "2026-11-20", "10:00"),
        attempt(true, "2026-11-21"),
      ]),
    ).toBe(2);
  });

  it("does not count a day on which the question was answered wrong, then right", () => {
    expect(reviewStep([attempt(false, "2026-11-20", "09:00"), attempt(true, "2026-11-20")])).toBe(
      0,
    );
    expect(
      reviewStep([
        attempt(false, "2026-11-20", "09:00"),
        attempt(true, "2026-11-20"),
        attempt(true, "2026-11-23"),
      ]),
    ).toBe(1);
  });

  it("stops at the last wrong answer", () => {
    expect(
      reviewStep([
        attempt(true, "2026-11-01"),
        attempt(true, "2026-11-02"),
        attempt(false, "2026-11-05"),
        attempt(true, "2026-11-06"),
      ]),
    ).toBe(1);
  });
});

describe("reviewSchedule", () => {
  it("has no schedule without attempts", () => {
    expect(reviewSchedule([])).toBeNull();
  });

  it("is due the next day after a wrong answer", () => {
    expect(reviewSchedule([attempt(false, "2026-11-20")])).toEqual({
      step: 0,
      lastDay: "2026-11-20",
      dueOn: "2026-11-21",
    });
  });

  it("climbs the ladder 3, 7, 16, 35, then stays at 75 days", () => {
    const days = ["2026-01-01", "2026-01-04", "2026-01-11", "2026-01-27", "2026-03-03"];
    const intervals = days.map((_, index) => {
      const schedule = reviewSchedule(days.slice(0, index + 1).map((day) => attempt(true, day)));
      return schedule?.dueOn;
    });
    expect(intervals).toEqual([
      "2026-01-04",
      "2026-01-11",
      "2026-01-27",
      "2026-03-03",
      "2026-05-17",
    ]);
    const top = reviewSchedule(
      [...days, "2026-05-17", "2026-08-01"].map((day) => attempt(true, day)),
    );
    expect(top).toEqual({ step: 7, lastDay: "2026-08-01", dueOn: "2026-10-15" });
  });

  it("orders attempts by time, whatever their input order", () => {
    expect(reviewSchedule([attempt(false, "2026-11-21"), attempt(true, "2026-11-20")])?.step).toBe(
      0,
    );
  });
});

describe("dueQuestions", () => {
  const schedules = schedulesByQuestion([
    attempt(true, "2026-11-10", "10:00", "Q-003"),
    attempt(false, "2026-11-12", "10:00", "Q-002"),
    attempt(true, "2026-11-12", "10:00", "Q-001"),
    attempt(true, "2026-11-10", "10:00", "OLD-009"),
    attempt(true, "2026-11-20", "10:00", "Q-010"),
  ]);

  it("lists the due questions, oldest due day first, wrong answers first on a day", () => {
    // Q-003 and OLD-009 are due on 11-13, Q-002 (wrong) on 11-13 too, Q-001 on 11-15.
    expect(dueQuestions(schedules, "2026-11-15")).toEqual(["Q-002", "OLD-009", "Q-003", "Q-001"]);
  });

  it("leaves out questions that are not due yet, or that are excluded", () => {
    expect(dueQuestions(schedules, "2026-11-13", (id) => id !== "OLD-009")).toEqual([
      "Q-002",
      "Q-003",
    ]);
  });
});
