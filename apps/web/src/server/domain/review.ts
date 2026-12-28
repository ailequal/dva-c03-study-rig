/**
 * Review schedule of answered questions.
 *
 * A question comes back after an interval that grows with each study day on
 * which it was answered correctly, and drops to one day after a wrong answer:
 * successive relearning. The schedule is computed from the attempts alone.
 */
import { addDays } from "./cards";
import type { AttemptRecord } from "./mastery";

/**
 * Interval in days by step, the ladder of the flashcards. A wrong answer puts
 * a question on the first step. The first correct day puts it on the second
 * one, so a question that was never wrong starts at 3 days.
 */
export const REVIEW_LADDER = [1, 3, 7, 16, 35, 75] as const;

export interface ReviewSchedule {
  readonly step: number;
  /** Study day of the last answer. */
  readonly lastDay: string;
  /** Study day on which the question is due again. */
  readonly dueOn: string;
}

const byTime = (left: AttemptRecord, right: AttemptRecord): number =>
  left.answeredAt < right.answeredAt ? -1 : left.answeredAt > right.answeredAt ? 1 : 0;

/**
 * Different study days with a correct answer, counted back from the last answer
 * up to the last wrong one. The day of that wrong answer does not count: the
 * question was relearned that day, not recalled.
 */
export const reviewStep = (attempts: ReadonlyArray<AttemptRecord>): number => {
  const ordered = attempts.toSorted(byTime);
  const days = new Set<string>();
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const attempt = ordered[index];
    if (attempt === undefined) {
      break;
    }
    if (!attempt.correct) {
      days.delete(attempt.day);
      break;
    }
    days.add(attempt.day);
  }
  return days.size;
};

/** The schedule of one question, or null when it has no answered attempt. */
export const reviewSchedule = (attempts: ReadonlyArray<AttemptRecord>): ReviewSchedule | null => {
  const last = attempts.toSorted(byTime).at(-1);
  if (last === undefined) {
    return null;
  }
  const step = reviewStep(attempts);
  const interval = REVIEW_LADDER[Math.min(step, REVIEW_LADDER.length - 1)] ?? 1;
  return { step, lastDay: last.day, dueOn: addDays(last.day, interval) };
};

/** Schedules of every question with attempts, keyed by question ID. */
export const schedulesByQuestion = (
  attempts: ReadonlyArray<AttemptRecord>,
): ReadonlyMap<string, ReviewSchedule> => {
  const grouped = new Map<string, Array<AttemptRecord>>();
  for (const attempt of attempts) {
    const list = grouped.get(attempt.questionId) ?? [];
    list.push(attempt);
    grouped.set(attempt.questionId, list);
  }
  const result = new Map<string, ReviewSchedule>();
  for (const [id, list] of grouped) {
    const schedule = reviewSchedule(list);
    if (schedule !== null) {
      result.set(id, schedule);
    }
  }
  return result;
};

/**
 * The questions due on a day, in review order: oldest due day first, then the
 * questions answered wrong last time, then by ID.
 */
export const dueQuestions = (
  schedules: ReadonlyMap<string, ReviewSchedule>,
  today: string,
  include: (questionId: string) => boolean = () => true,
): ReadonlyArray<string> =>
  [...schedules]
    .filter(([id, schedule]) => schedule.dueOn <= today && include(id))
    .toSorted(([leftId, left], [rightId, right]) => {
      if (left.dueOn !== right.dueOn) {
        return left.dueOn < right.dueOn ? -1 : 1;
      }
      if ((left.step === 0) !== (right.step === 0)) {
        return left.step === 0 ? -1 : 1;
      }
      return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
    })
    .map(([id]) => id);
