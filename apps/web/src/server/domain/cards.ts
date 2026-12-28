/**
 * Flashcard scheduling..
 *
 * A card climbs an interval ladder one step per "knew it" and falls back to the
 * first step on "did not know it". Days are study days as `YYYY-MM-DD`.
 */

/** Interval in days of each step, from step 1 to step 6. */
export const LADDER = [1, 3, 7, 16, 35, 75] as const;
export const TOP_STEP = LADDER.length;
/** A card counts as learned from this step upward. */
export const LEARNED_STEP = 4;

export type CardStateName = "new" | "learning" | "learned";

export interface CardSchedule {
  readonly step: number;
  readonly dueOn: string;
  readonly reviews: number;
  readonly lapses: number;
}

/** A study day plus a number of days. */
export const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const intervalOf = (step: number): number => LADDER[Math.min(Math.max(step, 1), TOP_STEP) - 1] ?? 1;

/**
 * The schedule after one review. `current` is undefined for a new card.
 *
 * A card climbs at most one step per study day: a second "knew it" on the same
 * day keeps the schedule, while "did not know it" still sends the card back to
 * step 1..
 */
export const nextSchedule = (
  current: CardSchedule | undefined,
  knew: boolean,
  today: string,
  reviewedToday = false,
): CardSchedule => {
  if (reviewedToday && knew && current !== undefined) {
    return { ...current, reviews: current.reviews + 1 };
  }
  const step = knew && current !== undefined ? Math.min(current.step + 1, TOP_STEP) : 1;
  return {
    step,
    dueOn: addDays(today, intervalOf(step)),
    reviews: (current?.reviews ?? 0) + 1,
    // Forgetting a card that was already scheduled is a lapse. A new card cannot lapse.
    lapses: (current?.lapses ?? 0) + (!knew && current !== undefined && !reviewedToday ? 1 : 0),
  };
};

export const cardStateName = (schedule: CardSchedule | undefined): CardStateName =>
  schedule === undefined ? "new" : schedule.step >= LEARNED_STEP ? "learned" : "learning";

export interface QueueInput {
  /** Every current card ID, in the order in which new cards are introduced. */
  readonly order: ReadonlyArray<string>;
  /** Due day per scheduled card. Cards without an entry are new. */
  readonly dueOn: ReadonlyMap<string, string>;
  readonly today: string;
  /** Reviews already done today: of cards that were due, and of cards seen for the first time. */
  readonly reviewedToday: { readonly due: number; readonly new: number };
  readonly newPerDay: number;
  readonly maxDue: number;
}

export interface Queue {
  /** Due cards, oldest due day first, within today's cap. */
  readonly due: ReadonlyArray<string>;
  /** New cards, within today's limit. */
  readonly fresh: ReadonlyArray<string>;
  /** Every due card, also those beyond the cap. */
  readonly dueTotal: number;
  /** Cards never reviewed. */
  readonly unseen: number;
}

/** Today's review queue: due cards first, then new cards up to the daily limit. */
export const buildQueue = (input: QueueInput): Queue => {
  const position = new Map(input.order.map((id, index) => [id, index]));
  const due = input.order
    .filter((id) => {
      const day = input.dueOn.get(id);
      return day !== undefined && day <= input.today;
    })
    .toSorted((left, right) => {
      const leftDay = input.dueOn.get(left) ?? "";
      const rightDay = input.dueOn.get(right) ?? "";
      if (leftDay !== rightDay) {
        return leftDay < rightDay ? -1 : 1;
      }
      return (position.get(left) ?? 0) - (position.get(right) ?? 0);
    });
  const unseen = input.order.filter((id) => !input.dueOn.has(id));
  return {
    due: due.slice(0, Math.max(0, input.maxDue - input.reviewedToday.due)),
    fresh: unseen.slice(0, Math.max(0, input.newPerDay - input.reviewedToday.new)),
    dueTotal: due.length,
    unseen: unseen.length,
  };
};
