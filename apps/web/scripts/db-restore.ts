/**
 * Replaces the progress database with a backup, for example one made on
 * another computer with `just db-backup`.
 *
 * Before it changes anything, it checks that the file is a progress database
 * that this version of the application can open: the backup must not hold
 * database migrations that this version does not know. An older backup is
 * fine, because the application applies the missing migrations at start.
 * The current progress, if any, is first saved to `backups/`.
 *
 * Stop the application before a restore. `just db-restore` does that.
 *
 * Usage: node apps/web/scripts/db-restore.ts <data folder> <backup file>
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import SQLite from "better-sqlite3";

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const [dataArgument, backupArgument] = process.argv.slice(2);
if (dataArgument === undefined || backupArgument === undefined) {
  fail("Usage: node apps/web/scripts/db-restore.ts <data folder> <backup file>");
}
const dataDir = resolve(dataArgument ?? "");
const backup = resolve(backupArgument ?? "");
const target = join(dataDir, "progress.sqlite");

/** A path as the person who ran the command sees it: from the folder of the kit, not of the container. */
const shown = (path: string): string => relative(process.cwd(), path) || path;

// Opening a backup can leave write-ahead files next to it. They are removed at the end,
// unless they were there before.
const sidecars = ["-wal", "-shm"]
  .map((suffix) => `${backup}${suffix}`)
  .filter((path) => !existsSync(path));

if (!existsSync(backup)) {
  fail(
    `No file at ${shown(backup)}. Put the backup inside this repository, for example in data/backups/.`,
  );
}

/** Migrations that this version of the application knows. */
const journal: unknown = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "drizzle", "meta", "_journal.json"), "utf8"),
);
const known =
  typeof journal === "object" &&
  journal !== null &&
  "entries" in journal &&
  Array.isArray(journal.entries)
    ? journal.entries.length
    : fail("The migration journal of the application cannot be read.");

/** Opens the backup read-only, or stops with a message when it is not an SQLite database. */
const openBackup = (): SQLite.Database => {
  try {
    const database = new SQLite(backup, { readonly: true, fileMustExist: true });
    database.pragma("schema_version");
    return database;
  } catch {
    return fail(`${shown(backup)} is not an SQLite database. Use a file made by just db-backup.`);
  }
};

// Check the backup without changing it.
const source = openBackup();
try {
  const integrity = source.pragma("integrity_check", { simple: true });
  if (integrity !== "ok") {
    fail(`${shown(backup)} is damaged: ${String(integrity)}`);
  }
  const tables = new Set(
    source
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .pluck()
      .all()
      .filter((name): name is string => typeof name === "string"),
  );
  if (!tables.has("__drizzle_migrations") || !tables.has("attempts")) {
    fail(`${shown(backup)} is not a progress database of this application.`);
  }
  const count: unknown = source.prepare("SELECT count(*) FROM __drizzle_migrations").pluck().get();
  const applied = typeof count === "number" ? count : 0;
  if (applied > known) {
    fail(
      `${shown(backup)} was made by a newer version of the application (${applied} database migrations, this version knows ${known}). Update this repository to the same or a newer version first.`,
    );
  }

  // Keep the current progress before replacing it.
  if (existsSync(target)) {
    const stamp = new Date()
      .toISOString()
      .replaceAll(":", "-")
      .replace(/\.\d+Z$/, "Z");
    const backups = join(dataDir, "backups");
    mkdirSync(backups, { recursive: true });
    const saved = join(backups, `progress-${stamp}-before-restore.sqlite`);
    try {
      const current = new SQLite(target, { readonly: true, fileMustExist: true });
      try {
        await current.backup(saved);
      } finally {
        current.close();
      }
      console.log(`Current progress saved to ${shown(saved)}`);
    } catch {
      // A database that SQLite cannot read is the case that most needs a restore: keep the file as it is.
      const damaged = join(backups, `progress-${stamp}-before-restore-damaged.sqlite`);
      rmSync(saved, { force: true });
      copyFileSync(target, damaged);
      console.log(
        `The current progress cannot be read as a database. Its file is kept at ${shown(damaged)}`,
      );
    }
  }

  // Write the new database next to the old one first, so a failed copy leaves the old one in place.
  const staged = `${target}.restoring`;
  rmSync(staged, { force: true });
  await source.backup(staged);
  // The write-ahead log files belong to the old database and must not survive it.
  for (const suffix of ["-wal", "-shm"]) {
    rmSync(`${target}${suffix}`, { force: true });
  }
  renameSync(staged, target);
  console.log(
    `Progress restored from ${shown(backup)}${applied < known ? " (an older version: the application updates it at start)" : ""}.`,
  );
} finally {
  source.close();
  for (const path of sidecars) {
    rmSync(path, { force: true });
  }
}
