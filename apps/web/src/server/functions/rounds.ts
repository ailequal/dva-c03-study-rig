import { createServerFn } from "@tanstack/react-start";
import { Schema } from "effect";

import { ID_PATTERNS } from "../../lib/ids";
import { Rounds } from "../services/rounds";
import { runServer } from "./run";

const RoundId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.session)));
const ItemId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.quickPickItem)));

export const getRoundsOverview = createServerFn({ method: "GET" }).handler(() =>
  runServer(Rounds.use((rounds) => rounds.overview)),
);

export const startRound = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(Schema.Struct({ timed: Schema.Boolean, onlyMissed: Schema.Boolean })),
  )
  .handler(({ data }) => runServer(Rounds.use((rounds) => rounds.start(data))));

export const getRound = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ roundId: RoundId })))
  .handler(({ data }) => runServer(Rounds.use((rounds) => rounds.get(data.roundId))));

export const answerRoundItem = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({
        roundId: RoundId,
        itemId: ItemId,
        choice: Schema.NullOr(Schema.Literals(["A", "B", "C", "D"])),
        elapsedMs: Schema.Number.pipe(
          Schema.check(Schema.isBetween({ minimum: 0, maximum: 86_400_000 })),
        ),
      }),
    ),
  )
  .handler(({ data }) => runServer(Rounds.use((rounds) => rounds.answer(data))));

export const finishRound = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ roundId: RoundId })))
  .handler(({ data }) => runServer(Rounds.use((rounds) => rounds.finish(data.roundId))));
