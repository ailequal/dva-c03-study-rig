/**
 * Where the server finds the content, the database, and the migrations.
 *
 * Every value can be set with an environment variable. Without one, the server
 * looks for the content from the working directory upward: the first folder
 * with a certification file, or else the first one with a `content` folder.
 */
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { layout } from "@study-rig/content";
import { Config, Context, Effect, Layer, Option, Schema } from "effect";

/** The content or the migrations could not be found. */
export class ConfigError extends Schema.TaggedError<ConfigError>()("ConfigError", {
  reason: Schema.String,
}) {}

export interface AppConfigValues {
  /** Folder that holds `content/`. Paths of the content toolkit are relative to it. */
  readonly contentRoot: string;
  /** SQLite file with the learner's progress, or `:memory:`. */
  readonly databaseFile: string;
  /** Folder with the SQL migrations that Drizzle generated. */
  readonly migrationsDir: string;
}

/** The first folder, from `start` upward, for which `test` is true. */
const findUpward = (start: string, test: (folder: string) => boolean): string | undefined => {
  let folder = resolve(start);
  for (;;) {
    if (test(folder)) {
      return folder;
    }
    const parent = dirname(folder);
    if (parent === folder) {
      return undefined;
    }
    folder = parent;
  }
};

/** The folder of the study content, inside the content root. */
const CONTENT_FOLDER = "content";

const optionalString = (name: string) => Config.option(Config.String(name));

export class AppConfig extends Context.Service<AppConfig, AppConfigValues>()("web/AppConfig") {
  /** Reads `CONTENT_ROOT`, `DATA_DIR`, and `MIGRATIONS_DIR`, with defaults found from the working directory. */
  static readonly layer = Layer.effect(
    AppConfig,
    Effect.gen(function* () {
      const cwd = process.cwd();
      const contentRoot = Option.match(yield* optionalString("CONTENT_ROOT"), {
        // A relative path counts from the working directory.
        onSome: (value) => resolve(cwd, value),
        onNone: () =>
          findUpward(cwd, (folder) => existsSync(join(folder, layout.certification))) ??
          findUpward(cwd, (folder) => existsSync(join(folder, CONTENT_FOLDER))),
      });
      if (contentRoot === undefined) {
        return yield* new ConfigError({
          reason: `no ${CONTENT_FOLDER} folder found from ${cwd} upward; set CONTENT_ROOT`,
        });
      }
      const dataDir = Option.getOrElse(yield* optionalString("DATA_DIR"), () =>
        join(contentRoot, "data"),
      );
      const migrationsDir = Option.getOrElse(yield* optionalString("MIGRATIONS_DIR"), () =>
        [join(cwd, "drizzle"), join(contentRoot, "apps/web/drizzle")].find((folder) =>
          existsSync(join(folder, "meta/_journal.json")),
        ),
      );
      if (migrationsDir === undefined) {
        return yield* new ConfigError({ reason: "no migrations folder found; set MIGRATIONS_DIR" });
      }
      return AppConfig.of({
        contentRoot,
        databaseFile: join(dataDir, "progress.sqlite"),
        migrationsDir,
      });
    }),
  );

  static readonly layerWith = (values: AppConfigValues) =>
    Layer.succeed(AppConfig, AppConfig.of(values));
}
