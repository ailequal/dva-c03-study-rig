import { createServerFn } from "@tanstack/react-start";
import { Schema } from "effect";

import { ID_PATTERNS } from "../../lib/ids";
import { Bugs } from "../services/bugs";
import { runServer } from "./run";

const BugId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.bug)));

export const listBugs = createServerFn({ method: "GET" }).handler(() =>
  runServer(Bugs.use((bugs) => bugs.list)),
);

export const getBug = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ bugId: BugId })))
  .handler(({ data }) => runServer(Bugs.use((bugs) => bugs.get(data.bugId))));

export const checkBug = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({
        bugId: BugId,
        line: Schema.Int.pipe(Schema.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
      }),
    ),
  )
  .handler(({ data }) => runServer(Bugs.use((bugs) => bugs.check(data))));

export const revealBug = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ bugId: BugId })))
  .handler(({ data }) => runServer(Bugs.use((bugs) => bugs.reveal(data.bugId))));
