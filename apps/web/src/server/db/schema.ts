/**
 * Tables of the local progress database..
 *
 * The database holds only what the learner did. Content lives in Markdown and
 * is referenced by its stable IDs. Times are UTC ISO 8601 text. A `day` column
 * holds the local study day as `YYYY-MM-DD`.
 */
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const SESSION_KINDS = ["practice", "exam", "mistakes", "review", "recap"] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

/** One quiz, recap, or exam run. */
export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  kind: text("kind", { enum: SESSION_KINDS }).notNull(),
  /** The quiz configuration or the recap target, as JSON. */
  config: text("config", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  /** Question IDs in the order shown. */
  questionIds: text("question_ids", { mode: "json" }).$type<ReadonlyArray<string>>().notNull(),
  /** Flashcard IDs of a recap, in the order shown. Empty for other sessions. */
  cardIds: text("card_ids", { mode: "json" }).$type<ReadonlyArray<string>>().notNull().default([]),
  /** Questions marked for review in an exam. */
  markedIds: text("marked_ids", { mode: "json" })
    .$type<ReadonlyArray<string>>()
    .notNull()
    .$defaultFn(() => []),
  startedAt: text("started_at").notNull(),
  /** Only for exams. */
  deadlineAt: text("deadline_at"),
  /** Null while the session is open. */
  finishedAt: text("finished_at"),
  /** Share of correct answers, from 0 to 1. Null while the session is open. */
  score: real("score"),
});

/** One answer to one question. */
export const attempts = sqliteTable(
  "attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    /** Selected letters, sorted and joined by commas. Empty when unanswered. */
    selected: text("selected").notNull(),
    correct: integer("correct", { mode: "boolean" }).notNull(),
    durationMs: integer("duration_ms").notNull(),
    answeredAt: text("answered_at").notNull(),
    day: text("day").notNull(),
  },
  (table) => [
    index("attempts_question_answered_idx").on(table.questionId, table.answeredAt),
    index("attempts_day_idx").on(table.day),
    uniqueIndex("attempts_session_question_idx").on(table.sessionId, table.questionId),
  ],
);

/** Bookmark and personal note of a question. */
export const questionState = sqliteTable("question_state", {
  questionId: text("question_id").primaryKey(),
  bookmarked: integer("bookmarked", { mode: "boolean" }).notNull().default(false),
  note: text("note").notNull().default(""),
  updatedAt: text("updated_at").notNull(),
});

/** The schedule of one flashcard. A card without a row is new. */
export const cardState = sqliteTable(
  "card_state",
  {
    cardId: text("card_id").primaryKey(),
    /** Hash of the card text at the last review. A different hash means the card was edited. */
    contentHash: text("content_hash").notNull(),
    /** Step on the interval ladder, 1 to 6. */
    step: integer("step").notNull(),
    /** Study day on which the card is due. */
    dueOn: text("due_on").notNull(),
    reviews: integer("reviews").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    lastReviewedAt: text("last_reviewed_at"),
  },
  (table) => [index("card_state_due_on_idx").on(table.dueOn)],
);

/** One review of one flashcard. */
export const cardReviews = sqliteTable(
  "card_reviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cardId: text("card_id").notNull(),
    /** The recap in which the card was reviewed. Null for the daily review. */
    sessionId: text("session_id").references(() => sessions.id, { onDelete: "set null" }),
    knew: integer("knew", { mode: "boolean" }).notNull(),
    reviewedAt: text("reviewed_at").notNull(),
    day: text("day").notNull(),
  },
  (table) => [
    index("card_reviews_day_idx").on(table.day),
    index("card_reviews_card_idx").on(table.cardId),
  ],
);

/** A recap of a topic or a group, or the daily "Study now" session (target: the study day). */
export const RECAP_TARGETS = ["topic", "group", "daily"] as const;
export type RecapTargetKind = (typeof RECAP_TARGETS)[number];

/** One finished recap of a topic or a group. */
export const recaps = sqliteTable(
  "recaps",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    targetKind: text("target_kind", { enum: RECAP_TARGETS }).notNull(),
    /** Topic key, such as `branching/merge`, or the ID of a group, such as `1.2`. */
    target: text("target").notNull(),
    questions: integer("questions").notNull(),
    correct: integer("correct").notNull(),
    /** Cards of the recap, and the cards rated "knew it". */
    cards: integer("cards").notNull().default(0),
    cardsKnown: integer("cards_known").notNull().default(0),
    doneAt: text("done_at").notNull(),
  },
  (table) => [index("recaps_target_idx").on(table.targetKind, table.target)],
);

/**
 * The targets of a study day. The card target is fixed at the first visit of
 * the day; the question target follows the setting until the day is over, so
 * a later change of the setting does not judge past days again.
 */
export const dailyTargets = sqliteTable("daily_targets", {
  day: text("day").primaryKey(),
  cardTarget: integer("card_target").notNull(),
  /** Days stored before this column existed take the default goal of 10. */
  questionTarget: integer("question_target").notNull().default(10),
  met: integer("met", { mode: "boolean" }).notNull().default(false),
});

/**
 * The tries of one exercise: an ordering puzzle, a find-the-bug snippet, or a
 * matching set, keyed by its ID. An exercise without a row was never checked.
 */
export const exerciseTries = sqliteTable("exercise_tries", {
  puzzleId: text("puzzle_id").primaryKey(),
  /** Number of checks so far. */
  checks: integer("checks").notNull().default(0),
  /** The solution was shown. A puzzle solved after that does not count as solved. */
  revealed: integer("revealed", { mode: "boolean" }).notNull().default(false),
  /** Null until solved. */
  solvedAt: text("solved_at"),
});

/** A quick pick round: the items it drew, in the order shown. */
export const quickRounds = sqliteTable("quick_rounds", {
  id: text("id").primaryKey(),
  startedAt: text("started_at").notNull(),
  /** Each item has a time limit. */
  timed: integer("timed", { mode: "boolean" }).notNull(),
  itemIds: text("item_ids", { mode: "json" }).$type<ReadonlyArray<string>>().notNull(),
  /** Null until every item is answered or the round is ended early. */
  finishedAt: text("finished_at"),
});

/** One answer in a quick pick round. */
export const quickAnswers = sqliteTable(
  "quick_answers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    roundId: text("round_id")
      .notNull()
      .references(() => quickRounds.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    /** The chosen letter, or null when the time ran out. */
    choice: text("choice"),
    correct: integer("correct", { mode: "boolean" }).notNull(),
    elapsedMs: integer("elapsed_ms").notNull(),
    answeredAt: text("answered_at").notNull(),
  },
  (table) => [
    uniqueIndex("quick_answers_round_item_idx").on(table.roundId, table.itemId),
    index("quick_answers_item_idx").on(table.itemId, table.answeredAt),
  ],
);

/** One-time markers. */
export const milestones = sqliteTable("milestones", {
  key: text("key").primaryKey(),
  reachedAt: text("reached_at").notNull(),
});

/** Learner settings as JSON values. */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).$type<unknown>().notNull(),
});
