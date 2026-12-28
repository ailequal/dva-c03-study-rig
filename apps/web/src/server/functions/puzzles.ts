import { createServerFn } from "@tanstack/react-start";
import { Schema } from "effect";

import { ID_PATTERNS } from "../../lib/ids";
import { Puzzles } from "../services/puzzles";
import { runServer } from "./run";

const PuzzleId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.puzzle)));
const StepId = Schema.String.pipe(Schema.check(Schema.isPattern(/^[0-9a-f]{10}$/)));

export const listPuzzles = createServerFn({ method: "GET" }).handler(() =>
  runServer(Puzzles.use((puzzles) => puzzles.list)),
);

export const getPuzzle = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ puzzleId: PuzzleId })))
  .handler(({ data }) => runServer(Puzzles.use((puzzles) => puzzles.get(data.puzzleId))));

export const checkPuzzle = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({
        puzzleId: PuzzleId,
        order: Schema.Array(StepId).pipe(Schema.check(Schema.isMaxLength(8))),
      }),
    ),
  )
  .handler(({ data }) => runServer(Puzzles.use((puzzles) => puzzles.check(data))));

export const revealPuzzle = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ puzzleId: PuzzleId })))
  .handler(({ data }) => runServer(Puzzles.use((puzzles) => puzzles.reveal(data.puzzleId))));
