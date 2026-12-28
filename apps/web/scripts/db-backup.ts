/**
 * Copies the progress database to `data/backups/` with SQLite's online backup,
 * so the copy is consistent even while the application is running. Restore a
 * copy with `scripts/db-restore.ts` (`just db-restore`).
 *
 * Usage: node apps/web/scripts/db-backup.ts [data folder]
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import SQLite from "better-sqlite3";

const dataDir = resolve(process.argv[2] ?? process.env["DATA_DIR"] ?? "data");
const source = join(dataDir, "progress.sqlite");

/** A path as the person who ran the command sees it: from the folder of the kit, not of the container. */
const shown = (path: string): string => relative(process.cwd(), path) || path;

if (!existsSync(source)) {
  console.error(`No progress database at ${shown(source)}. Nothing to back up.`);
  process.exit(1);
}

const stamp = new Date()
  .toISOString()
  .replaceAll(":", "-")
  .replace(/\.\d+Z$/, "Z");
const backups = join(dataDir, "backups");
mkdirSync(backups, { recursive: true });
// The name carries the version of the application, so a restore on another
// computer can use the same or a newer version.
const manifest: unknown = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"),
);
const version =
  typeof manifest === "object" &&
  manifest !== null &&
  "version" in manifest &&
  typeof manifest.version === "string"
    ? manifest.version
    : "unknown";
const target = join(backups, `progress-${stamp}-v${version}.sqlite`);

const database = new SQLite(source, { readonly: true, fileMustExist: true });
try {
  await database.backup(target);
  console.log(`Backup written to ${shown(target)}`);
  console.log(
    "To continue on another computer, copy it into data/backups/ of the same or a newer version of this repository there, and run: just db-restore data/backups/<file name>",
  );
} finally {
  database.close();
}
