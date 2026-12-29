/**
 * The application layer for tests: the sample certification of the repository
 * and an in-memory database with the real migrations.
 */
import { fileURLToPath } from "node:url";

import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import type { Scope } from "effect";

import { AppConfig } from "../config";
import { makeAppLayer } from "../runtime";
import type { AppServices } from "../runtime";
import { Catalog } from "../services/catalog";

const repositoryRoot = fileURLToPath(new URL("../../../../../", import.meta.url));

const config = AppConfig.layerWith({
  contentRoot: `${repositoryRoot}examples/sample`,
  databaseFile: ":memory:",
  migrationsDir: `${repositoryRoot}apps/web/drizzle`,
});

/**
 * The content never changes during a test run, and rendering it takes about a
 * second. Each test file loads it once and every test reuses it.
 */
let loadedCatalog: Promise<Catalog["Service"]> | undefined;
const sharedCatalog = Layer.effect(
  Catalog,
  Effect.promise(() => {
    loadedCatalog ??= Effect.runPromise(
      Effect.gen(function* () {
        return yield* Catalog;
      }).pipe(Effect.provide(Catalog.layer.pipe(Layer.provide(config)))),
    );
    return loadedCatalog;
  }),
);

/** Every build of this layer opens a new, empty database. */
export const testAppLayer = () => makeAppLayer(config, sharedCatalog);

/**
 * The application layer on another content root, such as a folder that a test
 * wrote, with its own catalog and an empty database.
 */
export const appLayerAt = (contentRoot: string) =>
  makeAppLayer(
    AppConfig.layerWith({
      contentRoot,
      databaseFile: ":memory:",
      migrationsDir: `${repositoryRoot}apps/web/drizzle`,
    }),
  );

type IsolatedTest = (
  name: string,
  self: () => Effect.Effect<unknown, unknown, AppServices | Scope.Scope>,
) => void;

/** Registers a test that runs on its own, empty database. */
const isolatedEffect: IsolatedTest = (testName, self) =>
  it.effect(testName, () => Effect.suspend(self).pipe(Effect.provide(testAppLayer())), 60_000);

/**
 * A block of tests in which every test starts from an empty database, so the
 * order of the tests and what the others answered cannot change its result.
 */
export const describeIsolated = (
  name: string,
  body: (it: { readonly effect: IsolatedTest }) => void,
): void => {
  // oxlint-disable-next-line vitest/valid-title -- the title is the caller's string
  describe(name, () => {
    body({ effect: isolatedEffect });
  });
};
