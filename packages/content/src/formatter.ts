/**
 * Formats generated files with Oxfmt, the formatter of the repository, before
 * they are written. Generated files are then identical to what `just format`
 * produces, and a rebuild without content changes writes nothing.
 */
import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";
import { CliError } from "effect/cli";
import { format } from "oxfmt";
import type { FormatConfig } from "oxfmt";

import { repositoryRoot } from "./repository.ts";

/** Oxfmt could not format a generated file. */
export class FormatError extends Schema.TaggedError<FormatError>()("FormatError", {
  path: Schema.String,
  reason: Schema.String,
}) {
  override get [CliError.userMessage](): string {
    return `Cannot format ${this.path}: ${this.reason}`;
  }
}

/** The formatter configuration of the repository root. */
export const CONFIG_FILE = ".oxfmtrc.json";

/** Keys of the configuration file that only the Oxfmt command line understands. */
const FILE_ONLY_KEYS: ReadonlySet<string> = new Set(["$schema", "ignorePatterns", "overrides"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The format options of a configuration file, without the command line only keys. */
export const formatOptions = (configText: string): FormatConfig => {
  const parsed: unknown = JSON.parse(configText);
  if (!isRecord(parsed)) {
    return {};
  }
  const options: FormatConfig = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (!FILE_ONLY_KEYS.has(key)) {
      Object.assign(options, { [key]: value });
    }
  }
  return options;
};

export class Formatter extends Context.Service<
  Formatter,
  {
    /** Formats `text` as the file at `path`, which sets the language. */
    readonly format: (path: string, text: string) => Effect.Effect<string, FormatError>;
  }
>()("@study-rig/content/Formatter") {
  /**
   * Reads the options of the configuration in `root` once. Needs the platform
   * file system. The configuration is the one of the repository, also when the
   * content root is another folder, such as the sample certification.
   */
  static readonly layerAt = (root: string) =>
    Layer.effect(
      Formatter,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const paths = yield* Path.Path;
        const configText = yield* fs
          .readFileString(paths.join(root, CONFIG_FILE))
          .pipe(Effect.catch(() => Effect.succeed("{}")));
        const options = yield* Effect.try({
          try: () => formatOptions(configText),
          catch: (error) =>
            new FormatError({ path: CONFIG_FILE, reason: `invalid JSON: ${String(error)}` }),
        });
        return Formatter.of({
          format: (path, text) =>
            Effect.tryPromise({
              try: () => format(path, text, options),
              catch: (error) => new FormatError({ path, reason: String(error) }),
            }).pipe(
              Effect.flatMap((result) => {
                const [first] = result.errors;
                return first === undefined
                  ? Effect.succeed(result.code)
                  : Effect.fail(new FormatError({ path, reason: first.message }));
              }),
            ),
        });
      }),
    );

  static readonly layer = Formatter.layerAt(repositoryRoot);
}
