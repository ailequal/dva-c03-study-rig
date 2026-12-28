/**
 * Matching sets: checking a pairing., "Matching
 * behavior". Solving and showing the solution follow the ordering puzzles.
 */

export interface Pair {
  readonly left: string;
  readonly right: string;
}

/**
 * Whether the given pairs connect every left item to exactly one right item,
 * and use every right item once.
 */
export const isCompletePairing = (
  leftIds: ReadonlyArray<string>,
  rightIds: ReadonlyArray<string>,
  pairs: ReadonlyArray<Pair>,
): boolean =>
  pairs.length === leftIds.length &&
  new Set(pairs.map((pair) => pair.left)).size === pairs.length &&
  new Set(pairs.map((pair) => pair.right)).size === pairs.length &&
  pairs.every((pair) => leftIds.includes(pair.left) && rightIds.includes(pair.right));

/** The left items whose pair is wrong, in the order of `leftIds`. */
export const wrongPairs = (
  correct: ReadonlyMap<string, string>,
  leftIds: ReadonlyArray<string>,
  pairs: ReadonlyArray<Pair>,
): ReadonlyArray<string> => {
  const given = new Map(pairs.map((pair) => [pair.left, pair.right]));
  return leftIds.filter((left) => given.get(left) !== correct.get(left));
};
