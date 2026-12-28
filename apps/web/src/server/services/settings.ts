/**
 * Learner settings..
 *
 * Each setting is one row with a JSON value. A missing or invalid value falls
 * back to its default, so an older database keeps working.
 */
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";

import { Database } from "../db/database";
import type { DatabaseError } from "../db/database";
import { settings as settingsTable } from "../db/schema";
import { isValidTimeZone } from "../domain/day";

const intBetween = (minimum: number, maximum: number) =>
  Schema.Int.pipe(Schema.check(Schema.isBetween({ minimum, maximum })));

const TimeZone = Schema.String.pipe(
  Schema.check(
    Schema.makeFilter((value: string) => isValidTimeZone(value) || "Expected an IANA time zone"),
  ),
);

/** The value of a bank choice that takes every question bank. */
export const ALL_BANKS = "all";

/** A bank choice: `all`, or the prefix of one question bank of the certification. */
export const BankChoice = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^(all|[A-Z][A-Z0-9]{0,7})$/)),
);

/** Whether a question of bank `bank` belongs to a bank choice. An unknown choice takes every bank. */
export const inBankChoice = (
  choice: string,
  known: ReadonlyArray<{ readonly prefix: string }>,
  bank: string,
): boolean =>
  choice === ALL_BANKS || !known.some((entry) => entry.prefix === choice) || choice === bank;
export const THEMES = ["system", "light", "dark"] as const;

export const Settings = Schema.Struct({
  /** New flashcards per day. */
  newCardsPerDay: intBetween(0, 50),
  /** Cap of due flashcards in one day. */
  maxDueCards: intBetween(10, 500),
  /** Questions to answer for the daily goal. */
  dailyQuestionGoal: intBetween(1, 100),
  /** Whether background questions appear in practice sessions. */
  includeBackground: Schema.Boolean,
  /** Bank preselected in the quiz setup. */
  defaultBank: BankChoice,
  /** Whether quiz sessions and recaps show the options in a shuffled order. */
  shuffleOptions: Schema.Boolean,
  /** Study path shown on the home screen. */
  activePath: Schema.NullOr(Schema.String),
  theme: Schema.Literals(THEMES),
  /** Hour at which a new study day begins. */
  dayStartHour: intBetween(0, 12),
  /** Time zone of the learner's browser, for study days. */
  timeZone: TimeZone,
});
export type Settings = typeof Settings.Type;

export const SettingsPatch = Schema.Struct({
  newCardsPerDay: Schema.optional(Settings.fields.newCardsPerDay),
  maxDueCards: Schema.optional(Settings.fields.maxDueCards),
  dailyQuestionGoal: Schema.optional(Settings.fields.dailyQuestionGoal),
  includeBackground: Schema.optional(Settings.fields.includeBackground),
  defaultBank: Schema.optional(Settings.fields.defaultBank),
  shuffleOptions: Schema.optional(Settings.fields.shuffleOptions),
  activePath: Schema.optional(Settings.fields.activePath),
  theme: Schema.optional(Settings.fields.theme),
  dayStartHour: Schema.optional(Settings.fields.dayStartHour),
  timeZone: Schema.optional(Settings.fields.timeZone),
});
export type SettingsPatch = typeof SettingsPatch.Type;

export const DEFAULT_SETTINGS: Settings = {
  newCardsPerDay: 15,
  maxDueCards: 60,
  dailyQuestionGoal: 10,
  includeBackground: false,
  defaultBank: ALL_BANKS,
  shuffleOptions: true,
  activePath: null,
  theme: "system",
  dayStartHour: 4,
  timeZone: "UTC",
};

/** Merges stored values over the defaults, keeping a default where the stored value is invalid. */
export const mergeSettings = (
  stored: ReadonlyArray<{ readonly key: string; readonly value: unknown }>,
): Settings => {
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const { key, value } of stored) {
    const field = Object.entries(Settings.fields).find(([name]) => name === key)?.[1];
    if (field !== undefined) {
      if (Schema.decodeUnknownOption(field)(value)._tag === "Some") {
        merged[key] = value;
      }
    }
  }
  return Schema.decodeUnknownSync(Settings)(merged);
};

export class SettingsStore extends Context.Service<
  SettingsStore,
  {
    readonly get: Effect.Effect<Settings, DatabaseError>;
    readonly update: (patch: SettingsPatch) => Effect.Effect<Settings, DatabaseError>;
    /** True once the browser has sent its time zone; until then study days use UTC. */
    readonly timeZoneStored: Effect.Effect<boolean, DatabaseError>;
  }
>()("web/SettingsStore") {
  static readonly layer = Layer.effect(
    SettingsStore,
    Effect.gen(function* () {
      const database = yield* Database;
      const get = database
        .run("read settings", (db) => db.select().from(settingsTable).all())
        .pipe(Effect.map(mergeSettings));
      const update = (patch: SettingsPatch) =>
        database
          .transaction("update settings", (db) => {
            for (const [key, value] of Object.entries(patch)) {
              if (value !== undefined) {
                db.insert(settingsTable)
                  .values({ key, value })
                  .onConflictDoUpdate({ target: settingsTable.key, set: { value } })
                  .run();
              }
            }
          })
          .pipe(Effect.andThen(get));
      const timeZoneStored = database
        .run("read the stored time zone", (db) =>
          db.select().from(settingsTable).where(eq(settingsTable.key, "timeZone")).get(),
        )
        .pipe(Effect.map((row) => row !== undefined));
      return SettingsStore.of({ get, update, timeZoneStored });
    }),
  );
}
