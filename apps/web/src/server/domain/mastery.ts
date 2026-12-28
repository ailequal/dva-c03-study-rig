/**
 * The state of a question for the learner..
 */

export type QuestionStateName = "new" | "learning" | "learned";

export interface AttemptRecord {
  readonly questionId: string;
  readonly correct: boolean;
  readonly day: string;
  readonly answeredAt: string;
}

export interface QuestionProgress {
  readonly state: QuestionStateName;
  readonly attempts: number;
  readonly wrong: number;
  /** Result of the last attempt, or null without attempts. */
  readonly lastCorrect: boolean | null;
  readonly lastAnsweredAt: string | null;
  /** Result of the first attempt, before the learner had seen the question, or null without attempts. */
  readonly firstCorrect: boolean | null;
  readonly firstAnsweredAt: string | null;
  /** Correct answers in a row, counted back from the last attempt. */
  readonly correctStreak: number;
}

/** Attempts that make a question learned: the last ones must be correct, on at least `LEARNED_DAYS` days. */
export const LEARNED_STREAK = 3;
export const LEARNED_DAYS = 2;

const byTime = (left: AttemptRecord, right: AttemptRecord): number =>
  left.answeredAt < right.answeredAt ? -1 : left.answeredAt > right.answeredAt ? 1 : 0;

/** The progress of one question from its attempts, in any order. */
export const questionProgress = (attempts: ReadonlyArray<AttemptRecord>): QuestionProgress => {
  const ordered = attempts.toSorted(byTime);
  const first = ordered.at(0);
  const last = ordered.at(-1);
  let correctStreak = 0;
  for (let index = ordered.length - 1; index >= 0 && ordered[index]?.correct === true; index -= 1) {
    correctStreak += 1;
  }
  const recent = ordered.slice(-LEARNED_STREAK);
  const learned =
    recent.length === LEARNED_STREAK &&
    recent.every((attempt) => attempt.correct) &&
    new Set(recent.map((attempt) => attempt.day)).size >= LEARNED_DAYS;
  return {
    state: last === undefined ? "new" : learned ? "learned" : "learning",
    attempts: ordered.length,
    wrong: ordered.filter((attempt) => !attempt.correct).length,
    lastCorrect: last === undefined ? null : last.correct,
    lastAnsweredAt: last === undefined ? null : last.answeredAt,
    firstCorrect: first === undefined ? null : first.correct,
    firstAnsweredAt: first === undefined ? null : first.answeredAt,
    correctStreak,
  };
};

/** Progress of every question that has attempts, keyed by question ID. */
export const progressByQuestion = (
  attempts: ReadonlyArray<AttemptRecord>,
): ReadonlyMap<string, QuestionProgress> => {
  const grouped = new Map<string, Array<AttemptRecord>>();
  for (const attempt of attempts) {
    const list = grouped.get(attempt.questionId) ?? [];
    list.push(attempt);
    grouped.set(attempt.questionId, list);
  }
  return new Map([...grouped].map(([id, list]) => [id, questionProgress(list)]));
};

export const NEW_QUESTION: QuestionProgress = {
  state: "new",
  attempts: 0,
  wrong: 0,
  lastCorrect: null,
  lastAnsweredAt: null,
  firstCorrect: null,
  firstAnsweredAt: null,
  correctStreak: 0,
};
