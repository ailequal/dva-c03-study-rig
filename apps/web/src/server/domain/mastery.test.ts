import { describe, expect, it } from "vitest";

import type { AttemptRecord } from "./mastery";
import { NEW_QUESTION, progressByQuestion, questionProgress } from "./mastery";

const attempt = (correct: boolean, day: string, time = "10:00"): AttemptRecord => ({
  questionId: "Q-001",
  correct,
  day,
  answeredAt: `${day}T${time}:00.000Z`,
});

describe("questionProgress", () => {
  it("is new without attempts", () => {
    expect(questionProgress([])).toEqual(NEW_QUESTION);
  });

  it("is learned after three correct answers in a row on at least two days", () => {
    const progress = questionProgress([
      attempt(true, "2026-11-20"),
      attempt(true, "2026-11-20", "11:00"),
      attempt(true, "2026-11-21"),
    ]);
    expect(progress.state).toBe("learned");
    expect(progress.correctStreak).toBe(3);
  });

  it("is not learned when the three correct answers fall on one day", () => {
    const progress = questionProgress([
      attempt(true, "2026-11-20", "09:00"),
      attempt(true, "2026-11-20", "10:00"),
      attempt(true, "2026-11-20", "11:00"),
    ]);
    expect(progress.state).toBe("learning");
  });

  it("goes back to learning after a wrong answer", () => {
    const progress = questionProgress([
      attempt(true, "2026-11-20"),
      attempt(true, "2026-11-21"),
      attempt(true, "2026-11-22"),
      attempt(false, "2026-11-23"),
    ]);
    expect(progress).toMatchObject({
      state: "learning",
      attempts: 4,
      wrong: 1,
      lastCorrect: false,
      correctStreak: 0,
    });
  });

  it("sorts attempts by time before applying the rule", () => {
    const progress = questionProgress([
      attempt(true, "2026-11-22"),
      attempt(false, "2026-11-19"),
      attempt(true, "2026-11-20"),
      attempt(true, "2026-11-21"),
    ]);
    expect(progress.state).toBe("learned");
    // The first answer is the oldest one, whatever the order of the records.
    expect(progress).toMatchObject({ firstCorrect: false, lastCorrect: true });
    expect(progress.firstAnsweredAt?.startsWith("2026-11-19")).toBe(true);
    expect(progress.lastAnsweredAt).toBe("2026-11-22T10:00:00.000Z");
  });
});

describe("progressByQuestion", () => {
  it("groups attempts by question", () => {
    const map = progressByQuestion([
      attempt(true, "2026-11-20"),
      { ...attempt(false, "2026-11-20"), questionId: "Q-002" },
    ]);
    expect(map.get("Q-001")?.lastCorrect).toBe(true);
    expect(map.get("Q-002")?.wrong).toBe(1);
    expect(map.has("Q-003")).toBe(false);
  });
});
