/**
 * The tiles of the home page: one per group of the outline with its objectives, from the
 * catalog and the progress of every question..
 */
import { domainIdOf, isWithin } from "@study-rig/content";

import type { QuestionProgress } from "../domain/mastery";
import { groupTiles } from "../domain/tiles";
import type { PuzzleState, ObjectiveRow, GroupTile } from "../domain/tiles";
import type { Catalog } from "./catalog";

export interface TileView extends GroupTile {
  readonly title: string;
  readonly domainId: string;
  readonly objectives: ReadonlyArray<
    ObjectiveRow & { readonly text: string; readonly isNew: boolean }
  >;
}

export const tilesOf = (
  catalog: Catalog["Service"],
  progress: ReadonlyMap<string, QuestionProgress>,
  puzzleStates: ReadonlyMap<string, PuzzleState>,
): ReadonlyArray<TileView> => {
  const objectivesById = new Map(
    catalog.outline.objectives.map((objective) => [objective.id, objective]),
  );
  const groups = catalog.outline.groups.map((group) => ({
    id: group.id,
    objectives: catalog.outline.objectives
      .filter((objective) => isWithin(objective.id, group.id))
      .map((objective) => objective.id),
  }));
  const questions = catalog.questions.flatMap((question) =>
    question.eligible && question.groupId !== null
      ? [{ id: question.id, groupId: question.groupId, objective: question.objective }]
      : [],
  );
  // Every exercise that can be solved counts like an ordering puzzle.
  const puzzles = [...catalog.puzzles, ...catalog.bugs, ...catalog.matchingSets].map(
    (exercise) => ({
      id: exercise.id,
      groupId: exercise.groupId,
    }),
  );
  return groupTiles(groups, questions, progress, puzzles, puzzleStates).map((tile) => ({
    ...tile,
    title: catalog.outline.groups.find((group) => group.id === tile.groupId)?.title ?? tile.groupId,
    domainId: domainIdOf(tile.groupId),
    objectives: tile.objectives.map((objective) => ({
      ...objective,
      text: objectivesById.get(objective.id)?.title ?? "",
      isNew: objectivesById.get(objective.id)?.isNew ?? false,
    })),
  }));
};
