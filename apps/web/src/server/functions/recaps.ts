import { createServerFn } from "@tanstack/react-start";
import { Effect, Schema } from "effect";

import { ID_PATTERNS } from "../../lib/ids";
import { Catalog } from "../services/catalog";
import { Recaps, RecapTarget } from "../services/recaps";
import { SettingsStore } from "../services/settings";
import { runServer } from "./run";

const SessionId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.session)));
const PathId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.path)));
const Target = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^([a-z0-9-]+\/[a-z0-9-]+|\d+(\.\d+)*)$/)),
);

/** Topics, groups, and study paths, with when each was last recapped. */
export const getRecapChooser = createServerFn({ method: "GET" }).handler(() =>
  runServer(
    Effect.gen(function* () {
      const chooser = yield* Recaps.use((recaps) => recaps.chooser);
      const { categories } = yield* Catalog;
      return {
        ...chooser,
        categories: categories
          .filter((category) => chooser.topics.some((topic) => topic.category === category.id))
          .map((category) => ({ id: category.id, title: category.title })),
      };
    }),
  ),
);

export const startRecap = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(Schema.Struct({ kind: RecapTarget.fields.kind, target: Target })),
  )
  .handler(({ data }) => runServer(Recaps.use((recaps) => recaps.start(data))));

/** Starts today's "Study now" session from what is due. */
export const startDailyStudy = createServerFn({ method: "POST" }).handler(() =>
  runServer(Recaps.use((recaps) => recaps.startDaily)),
);

export const getRecap = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ sessionId: SessionId })))
  .handler(({ data }) => runServer(Recaps.use((recaps) => recaps.get(data.sessionId))));

export const reviewRecapCard = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({
        sessionId: SessionId,
        cardId: Schema.String.pipe(Schema.check(Schema.isPattern(/^[0-9a-f]{12}$/))),
        knew: Schema.Boolean,
      }),
    ),
  )
  .handler(({ data }) => runServer(Recaps.use((recaps) => recaps.reviewCard(data))));

export const finishRecap = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ sessionId: SessionId })))
  .handler(({ data }) => runServer(Recaps.use((recaps) => recaps.finish(data.sessionId))));

export const getRecapResult = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ sessionId: SessionId })))
  .handler(({ data }) => runServer(Recaps.use((recaps) => recaps.result(data.sessionId))));

export const listPaths = createServerFn({ method: "GET" }).handler(() =>
  runServer(Recaps.use((recaps) => recaps.paths)),
);

export const getPath = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ pathId: PathId })))
  .handler(({ data }) => runServer(Recaps.use((recaps) => recaps.path(data.pathId))));

/** Chooses the path shown on the home page, or none. */
export const setActivePath = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ pathId: Schema.NullOr(PathId) })))
  .handler(({ data }) =>
    runServer(SettingsStore.use((store) => store.update({ activePath: data.pathId }))).then(
      (settings) => ({ activePath: settings.activePath }),
    ),
  );
