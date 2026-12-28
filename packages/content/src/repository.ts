/**
 * Reads and writes the content files of the repository.
 */
import { fileURLToPath } from "node:url";

import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";
import { CliError } from "effect/cli";

import { layout } from "./layout.ts";

/** A content file could not be read. */
export class ContentReadError extends Schema.TaggedError<ContentReadError>()("ContentReadError", {
  path: Schema.String,
  reason: Schema.String,
}) {
  override get [CliError.userMessage](): string {
    return `Cannot read ${this.path}: ${this.reason}`;
  }
}

/** A generated file could not be written. */
export class ContentWriteError extends Schema.TaggedError<ContentWriteError>()(
  "ContentWriteError",
  {
    path: Schema.String,
    reason: Schema.String,
  },
) {
  override get [CliError.userMessage](): string {
    return `Cannot write ${this.path}: ${this.reason}`;
  }
}

/**
 * Folders that never hold content and are skipped when indexing the repository.
 * Inside `content/` no name is skipped, so a theory category may be called
 * `data` or `temp`.
 */
const SKIPPED_FOLDERS: ReadonlySet<string> = new Set([
  ".git",
  "node_modules",
  ".output",
  ".nitro",
  ".tanstack",
  "dist",
  "coverage",
  "playwright-report",
  "test-results",
  "data",
  "temp",
]);

/** The folder of a content root that holds the content. */
const CONTENT_FOLDER = "content";

/** The repository root, two levels above this package. */
export const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));

export class ContentRepository extends Context.Service<
  ContentRepository,
  {
    /** Absolute path of the repository root. */
    readonly root: string;
    /** Reads a file. `path` is relative to the root. */
    readonly read: (path: string) => Effect.Effect<string, ContentReadError>;
    /** Writes a file, only when its content changes. Returns true when it wrote. */
    readonly write: (path: string, text: string) => Effect.Effect<boolean, ContentWriteError>;
    /**
     * Every file and folder of the repository, relative to the root, without the
     * skipped folders. Folders have no trailing slash.
     */
    readonly paths: Effect.Effect<ReadonlySet<string>, ContentReadError>;
    /** The Markdown files that the checks read, sorted. */
    readonly markdownFiles: Effect.Effect<ReadonlyArray<string>, ContentReadError>;
  }
>()("@study-rig/content/ContentRepository") {
  /** A repository rooted at `root`. Needs the platform file system. */
  static readonly layerAt = (root: string) =>
    Layer.effect(
      ContentRepository,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const absolute = (relative: string): string => path.join(root, relative);

        const read = (relative: string) =>
          fs
            .readFileString(absolute(relative))
            .pipe(
              Effect.mapError(
                (error) => new ContentReadError({ path: relative, reason: error.message }),
              ),
            );

        const write = (relative: string, text: string) =>
          Effect.gen(function* () {
            const current = yield* fs
              .readFileString(absolute(relative))
              .pipe(Effect.catch(() => Effect.succeed(undefined)));
            if (current === text) {
              return false;
            }
            yield* fs.makeDirectory(path.dirname(absolute(relative)), { recursive: true });
            yield* fs.writeFileString(absolute(relative), text);
            return true;
          }).pipe(
            Effect.mapError(
              (error) => new ContentWriteError({ path: relative, reason: error.message }),
            ),
          );

        const listing = Effect.gen(function* () {
          const found = new Set<string>();
          const walk = (relative: string): Effect.Effect<void, ContentReadError> =>
            Effect.gen(function* () {
              const entries = yield* fs
                .readDirectoryEntries(absolute(relative))
                .pipe(
                  Effect.mapError(
                    (error) =>
                      new ContentReadError({ path: relative || ".", reason: error.message }),
                  ),
                );
              for (const entry of entries) {
                const child = relative === "" ? entry.name : `${relative}/${entry.name}`;
                if (entry.type === "Directory") {
                  if (SKIPPED_FOLDERS.has(entry.name) && !child.startsWith(`${CONTENT_FOLDER}/`)) {
                    continue;
                  }
                  found.add(child);
                  yield* walk(child);
                } else {
                  found.add(child);
                }
              }
            });
          yield* walk("");
          const result: ReadonlySet<string> = found;
          return result;
        });
        const paths = yield* Effect.cached(listing);

        const markdownFiles = Effect.map(paths, (all) =>
          [...all]
            .filter(
              (file) =>
                file.endsWith(".md") &&
                layout.markdownRoots.some(
                  (rootEntry) => file === rootEntry || file.startsWith(`${rootEntry}/`),
                ),
            )
            .toSorted(),
        );

        return ContentRepository.of({ root, read, write, paths, markdownFiles });
      }),
    );
}
