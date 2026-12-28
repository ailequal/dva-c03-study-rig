/**
 * What goes into a topic or group recap, and when a topic counts as done.
 *.
 */
import type { QuestionStateName } from "./mastery";

/** Items of one recap. */
export const RECAP_TRAP_CARDS = 4;
export const RECAP_FACT_CARDS = 3;
export const RECAP_QUESTIONS = 5;
/** Correct answers in one recap that make a topic done on a study path. */
export const DONE_CORRECT = 3;

export interface RecapCardCandidate {
  readonly id: string;
  /** Result of the last review, or null for a new card. */
  readonly lastKnew: boolean | null;
}

export interface RecapQuestionCandidate {
  readonly id: string;
  readonly state: QuestionStateName;
}

const byRank = <A>(
  items: ReadonlyArray<A>,
  rank: (item: A) => number,
  shuffle: <B>(list: ReadonlyArray<B>) => ReadonlyArray<B>,
): ReadonlyArray<A> => {
  const groups = new Map<number, Array<A>>();
  for (const item of items) {
    const key = rank(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.keys()]
    .toSorted((left, right) => left - right)
    .flatMap((key) => shuffle(groups.get(key) ?? []));
};

/** Cards not known last time first, then new cards, then the others. Random inside each group. */
export const pickCards = (
  candidates: ReadonlyArray<RecapCardCandidate>,
  count: number,
  shuffle: <B>(list: ReadonlyArray<B>) => ReadonlyArray<B>,
): ReadonlyArray<string> =>
  byRank(
    candidates,
    (card) => (card.lastKnew === false ? 0 : card.lastKnew === null ? 1 : 2),
    shuffle,
  )
    .slice(0, count)
    .map((card) => card.id);

const QUESTION_RANK: Readonly<Record<QuestionStateName, number>> = {
  learning: 0,
  new: 1,
  learned: 2,
};

/** Learning questions first, then new, then learned. Random inside each group. */
export const pickQuestions = (
  candidates: ReadonlyArray<RecapQuestionCandidate>,
  count: number,
  shuffle: <B>(list: ReadonlyArray<B>) => ReadonlyArray<B>,
): ReadonlyArray<string> =>
  byRank(candidates, (question) => QUESTION_RANK[question.state], shuffle)
    .slice(0, count)
    .map((question) => question.id);

/** A recap with fewer items than the full mix says that its topic has little content. */
export const isThin = (traps: number, facts: number, questions: number): boolean =>
  traps < RECAP_TRAP_CARDS || facts < RECAP_FACT_CARDS || questions < RECAP_QUESTIONS;

/**
 * A recap makes its topic done on a study path when it had 3 correct answers,
 * or every answer correct when it had fewer than 3 questions. A topic without
 * questions needs every card of the recap known instead.
 */
export const recapCompletesTopic = (recap: {
  readonly questions: number;
  readonly correct: number;
  readonly cards: number;
  readonly cardsKnown: number;
}): boolean => {
  if (recap.questions === 0) {
    return recap.cards > 0 && recap.cardsKnown === recap.cards;
  }
  return recap.questions >= DONE_CORRECT
    ? recap.correct >= DONE_CORRECT
    : recap.correct === recap.questions;
};

/** "Study now", the daily session.. */
export const DAILY_DUE_CARDS = 10;
export const DAILY_NEW_CARDS = 5;
export const DAILY_DUE_QUESTIONS = 10;
/** New questions fill the session up to this many questions when few are due. */
export const DAILY_MIN_QUESTIONS = 5;

/**
 * The questions of today's session: due questions first, in review order. When
 * fewer than the minimum are due, never-answered questions of the next path
 * topic, then other never-answered questions, fill the gap. A question is
 * taken once.
 */
export const pickDailyQuestions = (
  input: {
    readonly due: ReadonlyArray<string>;
    readonly pathTopic: ReadonlyArray<string>;
    readonly fresh: ReadonlyArray<string>;
  },
  shuffle: <B>(list: ReadonlyArray<B>) => ReadonlyArray<B>,
): ReadonlyArray<string> => {
  const chosen = input.due.slice(0, DAILY_DUE_QUESTIONS);
  for (const group of [input.pathTopic, input.fresh]) {
    for (const id of shuffle(group)) {
      if (chosen.length >= DAILY_MIN_QUESTIONS) {
        return chosen;
      }
      if (!chosen.includes(id)) {
        chosen.push(id);
      }
    }
  }
  return chosen;
};

/** Minutes that a session takes, about: 20 seconds per card, 90 seconds per question. */
export const dailyMinutes = (cards: number, questions: number): number =>
  Math.ceil((cards * 20 + questions * 90) / 60);
