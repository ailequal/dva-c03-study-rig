import { Layer, ManagedRuntime } from "effect";

import { AppConfig } from "./config";
import { Database } from "./db/database";
import { AppInfo } from "./services/app-info";
import { Bugs } from "./services/bugs";
import { Cards } from "./services/cards";
import { Catalog } from "./services/catalog";
import { Goals } from "./services/goals";
import { Matching } from "./services/matching";
import { Milestones } from "./services/milestones";
import { ProgressStore } from "./services/progress";
import { Puzzles } from "./services/puzzles";
import { Quiz } from "./services/quiz";
import { Recaps } from "./services/recaps";
import { Rounds } from "./services/rounds";
import { SettingsStore } from "./services/settings";
import { Stats } from "./services/stats";

/**
 * Every service the server needs, built in dependency order:
 * configuration, then the database and the catalog, then the stores, then the
 * services that the server functions call.
 */
export const makeAppLayer = (
  config: Layer.Layer<AppConfig, unknown>,
  catalog: Layer.Layer<Catalog, unknown, AppConfig> = Catalog.layer,
) => {
  const infrastructure = Layer.mergeAll(Database.layer, catalog).pipe(Layer.provideMerge(config));
  const settings = SettingsStore.layer.pipe(Layer.provideMerge(infrastructure));
  const progress = ProgressStore.layer.pipe(Layer.provideMerge(settings));
  const core = Layer.mergeAll(
    AppInfo.layer,
    Bugs.layer,
    Cards.layer,
    Matching.layer,
    Puzzles.layer,
    Quiz.layer,
    Rounds.layer,
    Stats.layer,
  ).pipe(Layer.provideMerge(progress));
  const goals = Goals.layer.pipe(Layer.provideMerge(core));
  return Layer.mergeAll(Milestones.layer, Recaps.layer).pipe(Layer.provideMerge(goals));
};

/** The services that server functions may use. */
export type AppServices = Layer.Success<ReturnType<typeof makeAppLayer>>;

/** Shared so that layers are built once, however many times they are used. */
const memoMap = Layer.makeMemoMapUnsafe();

/**
 * The single runtime of the server. Server functions and server routes run
 * their Effect programs through it. The layers are built on first use.
 */
export const runtime = ManagedRuntime.make(makeAppLayer(AppConfig.layer), { memoMap });
