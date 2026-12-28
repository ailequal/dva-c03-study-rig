/**
 * The daily goal and the streak..
 */
import { addDays } from "./cards";

export interface DailyGoal {
  readonly cardTarget: number;
  readonly cardsDone: number;
  readonly questionTarget: number;
  readonly questionsDone: number;
  /** From 0 to 1, for the ring. */
  readonly progress: number;
  readonly met: boolean;
}

export const dailyGoal = (input: {
  readonly cardTarget: number;
  readonly cardsDone: number;
  readonly questionTarget: number;
  readonly questionsDone: number;
}): DailyGoal => {
  const cards = Math.min(input.cardsDone, input.cardTarget);
  const questions = Math.min(input.questionsDone, input.questionTarget);
  const whole = input.cardTarget + input.questionTarget;
  return {
    ...input,
    progress: whole === 0 ? 1 : (cards + questions) / whole,
    met: input.cardsDone >= input.cardTarget && input.questionsDone >= input.questionTarget,
  };
};

/**
 * Days in a row with the goal met, ending today or yesterday. A day that is not
 * over yet does not break the streak.
 */
export const currentStreak = (metDays: ReadonlySet<string>, today: string): number => {
  let day = metDays.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (metDays.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
};

/** The longest run of consecutive days with the goal met. */
export const bestStreak = (metDays: ReadonlySet<string>): number => {
  let best = 0;
  for (const day of metDays) {
    if (metDays.has(addDays(day, -1))) {
      continue;
    }
    let length = 0;
    let current = day;
    while (metDays.has(current)) {
      length += 1;
      current = addDays(current, 1);
    }
    best = Math.max(best, length);
  }
  return best;
};
