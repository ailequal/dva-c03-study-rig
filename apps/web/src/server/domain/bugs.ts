/**
 * Find the bug: what a try does., "Find the bug
 * behavior".
 *
 * The learner has two tries. A right line on the first or second try solves
 * the snippet. A second wrong try shows the answer, and the snippet stays
 * unsolved.
 */
export const MAX_TRIES = 2;

/** The stored state of a snippet: the tries so far, and how it ended. */
export interface BugTry {
  readonly checks: number;
  readonly revealed: boolean;
  readonly solvedAt: string | null;
}

/** Whether the snippet is finished: solved, or its answer shown. */
export const isFinished = (current: BugTry): boolean =>
  current.solvedAt !== null || current.revealed;

/**
 * The state after a try on an open snippet. `now` is the time of the try.
 * A finished snippet does not change.
 */
export const afterTry = (current: BugTry, correct: boolean, now: string): BugTry => {
  if (isFinished(current)) {
    return current;
  }
  const checks = current.checks + 1;
  if (correct) {
    return { checks, revealed: false, solvedAt: now };
  }
  return { checks, revealed: checks >= MAX_TRIES, solvedAt: null };
};
