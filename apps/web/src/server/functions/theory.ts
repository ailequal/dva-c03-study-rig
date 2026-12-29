import { createServerFn } from "@tanstack/react-start";
import { Effect, Schema } from "effect";

import { ID_PATTERNS } from "../../lib/ids";

import { Catalog } from "../services/catalog";
import { ProgressStore } from "../services/progress";
import { runServer } from "./run";

const Slug = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.slug)));

/** A theory page rendered to HTML, and whether it is due for a check against the primary source. */
export const getTheory = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ category: Slug, topic: Slug })))
  .handler(({ data }) =>
    runServer(
      Effect.gen(function* () {
        const page = yield* Catalog.use((catalog) =>
          catalog.theory(`${data.category}/${data.topic}`),
        );
        const { day } = yield* ProgressStore.use((store) => store.now);
        return { ...page, recheckDue: day >= page.dueOn };
      }),
    ),
  );
