/**
 * Scoring of one answer. Multiple response is all or nothing, as on the exam.
 */

/** Sorted, unique, upper-case letters. */
export const normalizeSelection = (letters: ReadonlyArray<string>): ReadonlyArray<string> =>
  [
    ...new Set(
      letters.map((letter) => letter.trim().toUpperCase()).filter((letter) => letter !== ""),
    ),
  ].toSorted();

/** True when the selection equals the answer exactly. */
export const isCorrect = (
  selected: ReadonlyArray<string>,
  answer: ReadonlyArray<string>,
): boolean => {
  const left = normalizeSelection(selected);
  const right = normalizeSelection(answer);
  return left.length === right.length && left.every((letter, index) => letter === right[index]);
};
