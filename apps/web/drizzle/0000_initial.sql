CREATE TABLE `attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` text NOT NULL,
	`question_id` text NOT NULL,
	`selected` text NOT NULL,
	`correct` integer NOT NULL,
	`duration_ms` integer NOT NULL,
	`answered_at` text NOT NULL,
	`day` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `attempts_question_answered_idx` ON `attempts` (`question_id`,`answered_at`);--> statement-breakpoint
CREATE INDEX `attempts_day_idx` ON `attempts` (`day`);--> statement-breakpoint
CREATE UNIQUE INDEX `attempts_session_question_idx` ON `attempts` (`session_id`,`question_id`);--> statement-breakpoint
CREATE TABLE `card_reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`card_id` text NOT NULL,
	`session_id` text,
	`knew` integer NOT NULL,
	`reviewed_at` text NOT NULL,
	`day` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `card_reviews_day_idx` ON `card_reviews` (`day`);--> statement-breakpoint
CREATE INDEX `card_reviews_card_idx` ON `card_reviews` (`card_id`);--> statement-breakpoint
CREATE TABLE `card_state` (
	`card_id` text PRIMARY KEY NOT NULL,
	`content_hash` text NOT NULL,
	`step` integer NOT NULL,
	`due_on` text NOT NULL,
	`reviews` integer DEFAULT 0 NOT NULL,
	`lapses` integer DEFAULT 0 NOT NULL,
	`last_reviewed_at` text
);
--> statement-breakpoint
CREATE INDEX `card_state_due_on_idx` ON `card_state` (`due_on`);--> statement-breakpoint
CREATE TABLE `daily_targets` (
	`day` text PRIMARY KEY NOT NULL,
	`card_target` integer NOT NULL,
	`question_target` integer DEFAULT 10 NOT NULL,
	`met` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `exercise_tries` (
	`puzzle_id` text PRIMARY KEY NOT NULL,
	`checks` integer DEFAULT 0 NOT NULL,
	`revealed` integer DEFAULT false NOT NULL,
	`solved_at` text
);
--> statement-breakpoint
CREATE TABLE `milestones` (
	`key` text PRIMARY KEY NOT NULL,
	`reached_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `question_state` (
	`question_id` text PRIMARY KEY NOT NULL,
	`bookmarked` integer DEFAULT false NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `quick_answers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`round_id` text NOT NULL,
	`item_id` text NOT NULL,
	`choice` text,
	`correct` integer NOT NULL,
	`elapsed_ms` integer NOT NULL,
	`answered_at` text NOT NULL,
	FOREIGN KEY (`round_id`) REFERENCES `quick_rounds`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quick_answers_round_item_idx` ON `quick_answers` (`round_id`,`item_id`);--> statement-breakpoint
CREATE INDEX `quick_answers_item_idx` ON `quick_answers` (`item_id`,`answered_at`);--> statement-breakpoint
CREATE TABLE `quick_rounds` (
	`id` text PRIMARY KEY NOT NULL,
	`started_at` text NOT NULL,
	`timed` integer NOT NULL,
	`item_ids` text NOT NULL,
	`finished_at` text
);
--> statement-breakpoint
CREATE TABLE `recaps` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` text NOT NULL,
	`target_kind` text NOT NULL,
	`target` text NOT NULL,
	`questions` integer NOT NULL,
	`correct` integer NOT NULL,
	`cards` integer DEFAULT 0 NOT NULL,
	`cards_known` integer DEFAULT 0 NOT NULL,
	`done_at` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recaps_target_idx` ON `recaps` (`target_kind`,`target`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`config` text NOT NULL,
	`question_ids` text NOT NULL,
	`card_ids` text DEFAULT '[]' NOT NULL,
	`marked_ids` text NOT NULL,
	`started_at` text NOT NULL,
	`deadline_at` text,
	`finished_at` text,
	`score` real
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
