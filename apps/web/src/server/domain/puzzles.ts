/**
 * Ordering puzzles: shuffling, checking, and when a puzzle counts as solved.
 *, "Puzzle behavior".
 */
import { createHash } from "node:crypto";

import { shuffle } from "./exam";

/** Checks after which the solution may be shown. */
export const REVEAL_AFTER_CHECKS = 3;

/**
 * An opaque, stable ID for a step, so that the browser can send an order
 * without learning the correct one from the IDs.
 */
export const stepId = (puzzleId: string, step: string): string =>
  createHash("sha256").update(`${puzzleId}\n${step}`).digest("hex").slice(0, 10);

/** A random order of the steps that is never the correct order. */
export const scramble = <A>(steps: ReadonlyArray<A>, random: () => number): ReadonlyArray<A> => {
  if (steps.length < 2) {
    return steps;
  }
  const order = shuffle(steps, random);
  if (order.every((step, index) => step === steps[index])) {
    // Rotating by one never gives the correct order.
    return [...steps.slice(1), ...steps.slice(0, 1)];
  }
  return order;
};

/** For each position of the given order, whether the step is in its correct place. */
export const checkOrder = (
  correct: ReadonlyArray<string>,
  given: ReadonlyArray<string>,
): ReadonlyArray<boolean> => given.map((id, index) => correct[index] === id);

/** True when the given order is a permutation of the correct steps. */
export const isPermutation = (
  correct: ReadonlyArray<string>,
  given: ReadonlyArray<string>,
): boolean =>
  given.length === correct.length &&
  new Set(given).size === given.length &&
  given.every((id) => correct.includes(id));
