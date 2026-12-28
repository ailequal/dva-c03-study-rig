/**
 * The group tiles of the objective map..
 *
 * Mastery of a group is its learned questions plus its solved exercises
 * (ordering puzzles, find-the-bug snippets), divided by its eligible questions
 * plus its exercises.
 */
import type { QuestionProgress } from "./mastery";

export type TileLevel = "not-started" | "started" | "halfway" | "strong";

/** Lowest mastery of each level above "started". */
export const HALFWAY_FROM = 0.4;
export const STRONG_FROM = 0.8;
/** A tile is flagged when its accuracy is under this share, with enough attempted questions. */
export const WARNING_BELOW = 0.6;
export const WARNING_MIN_ATTEMPTED = 5;
/** A objective with fewer questions than this shows "few questions". */
export const FEW_QUESTIONS_BELOW = 3;

export interface TileQuestion {
  readonly id: string;
  readonly groupId: string;
  readonly objective: string;
}

export interface TilePuzzle {
  readonly id: string;
  readonly groupId: string;
}

/** What the learner did with a puzzle. */
export interface PuzzleState {
  readonly checked: boolean;
  readonly solved: boolean;
}

export interface ObjectiveRow {
  readonly id: string;
  readonly questions: number;
  readonly learned: number;
  /** Share of correct last attempts among attempted questions, or null without attempts. */
  readonly accuracy: number | null;
  readonly fewQuestions: boolean;
}

export interface GroupTile {
  readonly groupId: string;
  readonly level: TileLevel;
  readonly mastery: number;
  readonly learned: number;
  readonly total: number;
  readonly puzzlesSolved: number;
  readonly puzzlesTotal: number;
  readonly attempted: number;
  readonly accuracy: number | null;
  readonly warning: boolean;
  readonly objectives: ReadonlyArray<ObjectiveRow>;
}

export const tileLevel = (attempted: number, mastery: number): TileLevel => {
  if (attempted === 0) {
    return "not-started";
  }
  if (mastery >= STRONG_FROM) {
    return "strong";
  }
  return mastery >= HALFWAY_FROM ? "halfway" : "started";
};

const summarize = (
  questions: ReadonlyArray<TileQuestion>,
  progress: ReadonlyMap<string, QuestionProgress>,
) => {
  let learned = 0;
  let attempted = 0;
  let correct = 0;
  for (const question of questions) {
    const entry = progress.get(question.id);
    if (entry === undefined || entry.lastCorrect === null) {
      continue;
    }
    attempted += 1;
    correct += entry.lastCorrect ? 1 : 0;
    learned += entry.state === "learned" ? 1 : 0;
  }
  return { learned, attempted, accuracy: attempted === 0 ? null : correct / attempted };
};

/** One tile per group, with a row per objective of the group. Eligible questions only. */
export const groupTiles = (
  groups: ReadonlyArray<{ readonly id: string; readonly objectives: ReadonlyArray<string> }>,
  questions: ReadonlyArray<TileQuestion>,
  progress: ReadonlyMap<string, QuestionProgress>,
  puzzles: ReadonlyArray<TilePuzzle> = [],
  puzzleStates: ReadonlyMap<string, PuzzleState> = new Map(),
): ReadonlyArray<GroupTile> =>
  groups.map((group) => {
    const inGroup = questions.filter((question) => question.groupId === group.id);
    const summary = summarize(inGroup, progress);
    const groupPuzzles = puzzles.filter((puzzle) => puzzle.groupId === group.id);
    const solved = groupPuzzles.filter(
      (puzzle) => puzzleStates.get(puzzle.id)?.solved === true,
    ).length;
    const checked = groupPuzzles.filter(
      (puzzle) => puzzleStates.get(puzzle.id)?.checked === true,
    ).length;
    const whole = inGroup.length + groupPuzzles.length;
    const mastery = whole === 0 ? 0 : (summary.learned + solved) / whole;
    return {
      groupId: group.id,
      level: tileLevel(summary.attempted + checked, mastery),
      mastery,
      learned: summary.learned,
      total: inGroup.length,
      puzzlesSolved: solved,
      puzzlesTotal: groupPuzzles.length,
      attempted: summary.attempted,
      accuracy: summary.accuracy,
      warning:
        summary.attempted >= WARNING_MIN_ATTEMPTED &&
        summary.accuracy !== null &&
        summary.accuracy < WARNING_BELOW,
      objectives: group.objectives.map((objective) => {
        const inObjective = inGroup.filter((question) => question.objective === objective);
        const objectiveSummary = summarize(inObjective, progress);
        return {
          id: objective,
          questions: inObjective.length,
          learned: objectiveSummary.learned,
          accuracy: objectiveSummary.accuracy,
          fewQuestions: inObjective.length < FEW_QUESTIONS_BELOW,
        };
      }),
    };
  });
