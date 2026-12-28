/**
 * Quick pick rounds: which items a round draws, and the time limit.
 *.
 */
import { shuffle } from "./exam";

/** Items in a round. */
export const ROUND_SIZE = 10;
/** Seconds per item in a timed round. The clock stops while the feedback shows. */
export const SECONDS_PER_ITEM = 15;
/** A little slack for the network, so an answer on the last second still counts. */
export const GRACE_MS = 1500;

/** The last answer to an item, in any round. */
export interface ItemHistory {
  readonly correct: boolean;
  readonly answeredAt: string;
}

/**
 * The items of a new round, in order: never answered first, then the ones
 * missed last time, then the rest by the oldest last answer. Random inside the
 * first two groups. With `onlyMissed`, only the ones missed last time.
 */
export const pickItems = (
  itemIds: ReadonlyArray<string>,
  history: ReadonlyMap<string, ItemHistory>,
  options: { readonly size: number; readonly onlyMissed: boolean },
  random: () => number,
): ReadonlyArray<string> => {
  const fresh = shuffle(
    itemIds.filter((id) => !history.has(id)),
    random,
  );
  const missed = shuffle(
    itemIds.filter((id) => history.get(id)?.correct === false),
    random,
  );
  const known = itemIds
    .filter((id) => history.get(id)?.correct === true)
    .toSorted((left, right) =>
      (history.get(left)?.answeredAt ?? "").localeCompare(history.get(right)?.answeredAt ?? ""),
    );
  const ordered = options.onlyMissed ? missed : [...fresh, ...missed, ...known];
  return ordered.slice(0, options.size);
};

/** The last answer to each item, from answers in any order. */
export const lastAnswers = (
  answers: ReadonlyArray<{ readonly itemId: string } & ItemHistory>,
): ReadonlyMap<string, ItemHistory> => {
  const last = new Map<string, ItemHistory>();
  for (const answer of answers) {
    const current = last.get(answer.itemId);
    if (current === undefined || current.answeredAt <= answer.answeredAt) {
      last.set(answer.itemId, { correct: answer.correct, answeredAt: answer.answeredAt });
    }
  }
  return last;
};

/**
 * Whether an answer came too late in a timed round: after the time limit,
 * counted from when the item was shown, plus the grace for the network.
 */
export const isLate = (elapsedMs: number, timed: boolean): boolean =>
  timed && elapsedMs > SECONDS_PER_ITEM * 1000 + GRACE_MS;
