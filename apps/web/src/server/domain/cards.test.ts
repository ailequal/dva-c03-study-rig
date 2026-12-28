import { describe, expect, it } from "vitest";

import { LADDER, addDays, buildQueue, cardStateName, nextSchedule } from "./cards";
import type { CardSchedule } from "./cards";

describe("addDays", () => {
  it("crosses months, years, and leap days", () => {
    expect(addDays("2026-11-27", 1)).toBe("2026-11-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-11-27", 75)).toBe("2027-02-10");
  });
});

describe("nextSchedule", () => {
  const today = "2026-11-27";

  it("climbs at most one step per study day", () => {
    const first = nextSchedule({ step: 2, dueOn: today, reviews: 4, lapses: 0 }, true, today);
    expect(first.step).toBe(3);
    // A second "knew it" on the same day keeps the schedule and only counts the review.
    expect(nextSchedule(first, true, today, true)).toEqual({ ...first, reviews: 6 });
    // "Did not know it" on the same day still sends the card back, without a second lapse.
    const failed = nextSchedule(first, false, today, true);
    expect(failed).toEqual({ step: 1, dueOn: "2026-11-28", reviews: 6, lapses: 0 });
  });

  it("starts a new card that was known at step 1, due the next day", () => {
    expect(nextSchedule(undefined, true, today)).toEqual({
      step: 1,
      dueOn: "2026-11-28",
      reviews: 1,
      lapses: 0,
    });
  });

  it("climbs the whole ladder one step per known review and stays at the top", () => {
    let schedule: CardSchedule | undefined;
    const intervals: Array<number> = [];
    for (let review = 0; review < 8; review += 1) {
      schedule = nextSchedule(schedule, true, today);
      intervals.push(
        (Date.parse(`${schedule.dueOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
      );
    }
    expect(intervals).toEqual([...LADDER, 75, 75]);
    expect(schedule?.step).toBe(6);
    expect(schedule?.reviews).toBe(8);
  });

  it("sends a forgotten card back to step 1, due the next day, and counts a lapse", () => {
    const learned: CardSchedule = { step: 5, dueOn: today, reviews: 5, lapses: 0 };
    expect(nextSchedule(learned, false, today)).toEqual({
      step: 1,
      dueOn: "2026-11-28",
      reviews: 6,
      lapses: 1,
    });
  });

  it("does not count a lapse for a new card that was not known", () => {
    expect(nextSchedule(undefined, false, today).lapses).toBe(0);
  });
});

const at = (step: number): CardSchedule => ({ step, dueOn: "x", reviews: 1, lapses: 0 });

describe("cardStateName", () => {
  it("is learned from step 4 upward", () => {
    expect(cardStateName(undefined)).toBe("new");
    expect(cardStateName(at(3))).toBe("learning");
    expect(cardStateName(at(4))).toBe("learned");
    expect(cardStateName(at(6))).toBe("learned");
  });
});

describe("buildQueue", () => {
  const order = Array.from({ length: 100 }, (_, index) => `card-${index}`);
  const base = {
    order,
    today: "2026-11-27",
    reviewedToday: { due: 0, new: 0 },
    newPerDay: 15,
    maxDue: 60,
  };

  it("puts due cards first, oldest due day first, and leaves out cards due later", () => {
    const dueOn = new Map([
      ["card-5", "2026-11-27"],
      ["card-1", "2026-11-20"],
      ["card-9", "2026-11-28"],
      ["card-3", "2026-11-20"],
    ]);
    const queue = buildQueue({ ...base, dueOn });
    expect(queue.due).toEqual(["card-1", "card-3", "card-5"]);
    expect(queue.dueTotal).toBe(3);
  });

  it("adds new cards in the given order up to the daily limit", () => {
    const queue = buildQueue({ ...base, dueOn: new Map([["card-0", "2026-12-01"]]) });
    expect(queue.fresh).toHaveLength(15);
    expect(queue.fresh[0]).toBe("card-1");
    expect(queue.unseen).toBe(99);
  });

  it("counts new cards already seen today against the daily limit", () => {
    const queue = buildQueue({ ...base, dueOn: new Map(), reviewedToday: { due: 0, new: 12 } });
    expect(queue.fresh).toHaveLength(3);
    expect(
      buildQueue({ ...base, dueOn: new Map(), reviewedToday: { due: 0, new: 20 } }).fresh,
    ).toEqual([]);
  });

  it("caps the due cards and keeps the rest due", () => {
    const dueOn = new Map(order.slice(0, 80).map((id) => [id, "2026-11-26"]));
    const queue = buildQueue({ ...base, dueOn, reviewedToday: { due: 10, new: 0 } });
    expect(queue.due).toHaveLength(50);
    expect(queue.dueTotal).toBe(80);
  });

  it("allows zero new cards per day", () => {
    expect(buildQueue({ ...base, dueOn: new Map(), newPerDay: 0 }).fresh).toEqual([]);
  });
});
