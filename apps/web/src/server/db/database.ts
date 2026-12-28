/**
 * The progress database: SQLite through Drizzle ORM and better-sqlite3.
 *
 * better-sqlite3 is synchronous, so every query runs inside `Effect.try` and
 * fails with a typed `DatabaseError`. The layer opens the file, applies the
 * migrations, and closes the file when the server stops.
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

import SQLite from "better-sqlite3";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { Context, Effect, Layer, Schema } from "effect";

import { AppConfig } from "../config";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;
/** The handle that a transaction callback receives. It has the same query API as `Db`. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** A database operation failed. */
export class DatabaseError extends Schema.TaggedError<DatabaseError>()("DatabaseError", {
  operation: Schema.String,
  reason: Schema.String,
}) {}

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export class Database extends Context.Service<
  Database,
  {
    /** Runs one synchronous operation. */
    readonly run: <A>(operation: string, f: (db: Db) => A) => Effect.Effect<A, DatabaseError>;
    /** Runs several operations in one transaction. */
    readonly transaction: <A>(
      operation: string,
      f: (tx: Tx) => A,
    ) => Effect.Effect<A, DatabaseError>;
  }
>()("web/Database") {
  static readonly layer = Layer.effect(
    Database,
    Effect.gen(function* () {
      const config = yield* AppConfig;
      const sqlite = yield* Effect.acquireRelease(
        Effect.try({
          try: () => {
            if (config.databaseFile !== ":memory:") {
              mkdirSync(dirname(config.databaseFile), { recursive: true });
            }
            const connection = new SQLite(config.databaseFile);
            connection.pragma("journal_mode = WAL");
            connection.pragma("foreign_keys = ON");
            return connection;
          },
          catch: (error) => new DatabaseError({ operation: "open", reason: reasonOf(error) }),
        }),
        (connection) => Effect.sync(() => connection.close()),
      );
      const db = drizzle(sqlite, { schema });
      yield* Effect.try({
        try: () => migrate(db, { migrationsFolder: config.migrationsDir }),
        catch: (error) => new DatabaseError({ operation: "migrate", reason: reasonOf(error) }),
      });
      const run = <A>(operation: string, f: (database: Db) => A) =>
        Effect.try({
          try: () => f(db),
          catch: (error) => new DatabaseError({ operation, reason: reasonOf(error) }),
        });
      const transaction = <A>(operation: string, f: (tx: Tx) => A) =>
        Effect.try({
          try: () => db.transaction(f),
          catch: (error) => new DatabaseError({ operation, reason: reasonOf(error) }),
        });
      return Database.of({ run, transaction });
    }),
  );
}
