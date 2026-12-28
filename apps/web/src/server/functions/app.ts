import { createServerFn } from "@tanstack/react-start";
import { Effect, Schema } from "effect";

import { AppInfo } from "../services/app-info";
import { Catalog } from "../services/catalog";
import { Goals } from "../services/goals";
import { Milestones } from "../services/milestones";
import { Settings, SettingsStore } from "../services/settings";
import { runServer } from "./run";

/** What every page needs: the kit and its certification, the theme, the time zone, and the daily goal. */
export const getShell = createServerFn({ method: "GET" }).handler(() =>
  runServer(
    Effect.gen(function* () {
      const info = yield* AppInfo.use((service) => service.get);
      const store = yield* SettingsStore;
      const settings = yield* store.get;
      const timeZoneStored = yield* store.timeZoneStored;
      const goal = yield* Goals.use((goals) => goals.today);
      yield* Milestones.use((milestones) => milestones.sync);
      return {
        goal,
        kit: info,
        theme: settings.theme,
        timeZone: settings.timeZone,
        timeZoneStored,
      };
    }),
  ),
);

/** A topic and an outline item of this certification, as examples for the tutor page. */
export const getTutorExamples = createServerFn({ method: "GET" }).handler(() =>
  runServer(
    Effect.map(Catalog, (catalog) => ({
      topic: catalog.topics[0]?.title ?? null,
      group: catalog.outline.groups[0]?.id ?? null,
    })),
  ),
);

/** Stores the time zone of the browser, so study days follow the learner's clock. */
export const syncTimeZone = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ timeZone: Settings.fields.timeZone })))
  .handler(({ data }) =>
    runServer(SettingsStore.use((store) => store.update({ timeZone: data.timeZone }))).then(() => ({
      ok: true as const,
    })),
  );
