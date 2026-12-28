import { createServerFn } from "@tanstack/react-start";
import { Schema } from "effect";

import { ID_PATTERNS } from "../../lib/ids";
import { Matching } from "../services/matching";
import { runServer } from "./run";

const SetId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.matching)));
const ItemId = Schema.String.pipe(Schema.check(Schema.isPattern(/^[0-9a-f]{10}$/)));

export const listMatchingSets = createServerFn({ method: "GET" }).handler(() =>
  runServer(Matching.use((matching) => matching.list)),
);

export const getMatchingSet = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ setId: SetId })))
  .handler(({ data }) => runServer(Matching.use((matching) => matching.get(data.setId))));

export const checkMatchingSet = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({
        setId: SetId,
        pairs: Schema.Array(Schema.Struct({ left: ItemId, right: ItemId })).pipe(
          Schema.check(Schema.isMaxLength(6)),
        ),
      }),
    ),
  )
  .handler(({ data }) => runServer(Matching.use((matching) => matching.check(data))));

export const revealMatchingSet = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ setId: SetId })))
  .handler(({ data }) => runServer(Matching.use((matching) => matching.reveal(data.setId))));
