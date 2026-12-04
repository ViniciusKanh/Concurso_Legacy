CREATE TABLE `attempt_answers` (
	`attempt_id` text NOT NULL,
	`question_id` text NOT NULL,
	`chosen_index` integer,
	`flagged` integer DEFAULT false NOT NULL,
	`correct` integer,
	`answered_at` text,
	PRIMARY KEY(`attempt_id`, `question_id`),
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `attempt_answers_q_idx` ON `attempt_answers` (`question_id`);--> statement-breakpoint
CREATE TABLE `attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`lesson_id` text,
	`subject_id` text,
	`title` text NOT NULL,
	`question_ids_json` text NOT NULL,
	`time_limit_sec` integer,
	`penalty` integer DEFAULT false NOT NULL,
	`started_at` text NOT NULL,
	`submitted_at` text,
	`duration_sec` integer,
	`correct` integer,
	`wrong` integer,
	`blank` integer,
	`total` integer NOT NULL,
	`score_pct` real,
	`net_score` real,
	`reward_json` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `attempts_user_idx` ON `attempts` (`user_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `attempts_lesson_idx` ON `attempts` (`lesson_id`);--> statement-breakpoint
CREATE TABLE `board_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`position_id` text NOT NULL,
	`board` text NOT NULL,
	`status` text NOT NULL,
	`report_json` text,
	`sources_json` text DEFAULT '[]' NOT NULL,
	`queries_json` text DEFAULT '[]' NOT NULL,
	`model` text,
	`prompt_version` text,
	`started_at` text NOT NULL,
	`error` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `board_reports_owner_idx` ON `board_reports` (`owner_id`,`position_id`);--> statement-breakpoint
CREATE TABLE `course_modules` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`subject_id` text NOT NULL,
	`title` text NOT NULL,
	`summary` text,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `course_modules_subject_idx` ON `course_modules` (`subject_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `course_subjects` (
	`subject_id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`status` text NOT NULL,
	`started_at` text,
	`error` text,
	`model` text,
	`prompt_version` text,
	`warnings_json` text DEFAULT '[]' NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `flashcards` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	`subject_id` text NOT NULL,
	`front` text NOT NULL,
	`back` text NOT NULL,
	`interval_days` integer DEFAULT 0 NOT NULL,
	`ease` real DEFAULT 2.5 NOT NULL,
	`reps` integer DEFAULT 0 NOT NULL,
	`lapses` integer DEFAULT 0 NOT NULL,
	`due_on` text NOT NULL,
	`last_reviewed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `flashcards_user_due_idx` ON `flashcards` (`user_id`,`due_on`);--> statement-breakpoint
CREATE INDEX `flashcards_lesson_idx` ON `flashcards` (`lesson_id`);--> statement-breakpoint
CREATE TABLE `lesson_progress` (
	`user_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	`steps_json` text DEFAULT '[]' NOT NULL,
	`completed_at` text,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `lesson_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `lesson_videos` (
	`id` text PRIMARY KEY NOT NULL,
	`lesson_id` text NOT NULL,
	`video_id` text NOT NULL,
	`title` text NOT NULL,
	`channel_title` text NOT NULL,
	`duration_seconds` integer,
	`published_at` text,
	`thumbnail_url` text,
	`sort_order` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_videos_uq` ON `lesson_videos` (`lesson_id`,`video_id`);--> statement-breakpoint
CREATE TABLE `lessons` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`subject_id` text NOT NULL,
	`module_id` text NOT NULL,
	`sort_order` integer NOT NULL,
	`title` text NOT NULL,
	`topics_json` text DEFAULT '[]' NOT NULL,
	`objectives_json` text DEFAULT '[]' NOT NULL,
	`prerequisites_json` text DEFAULT '[]' NOT NULL,
	`plan_json` text DEFAULT '[]' NOT NULL,
	`duration_min` integer NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`content_json` text,
	`version` integer DEFAULT 0 NOT NULL,
	`model` text,
	`prompt_version` text,
	`gen_started_at` text,
	`generated_at` text,
	`error` text,
	`quiz_status` text DEFAULT 'none' NOT NULL,
	`quiz_started_at` text,
	`quiz_error` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`module_id`) REFERENCES `course_modules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `lessons_module_idx` ON `lessons` (`module_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `lessons_subject_idx` ON `lessons` (`subject_id`);--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`subject_id` text NOT NULL,
	`lesson_id` text,
	`topic` text,
	`stem` text NOT NULL,
	`options_json` text NOT NULL,
	`correct_index` integer NOT NULL,
	`explanation` text NOT NULL,
	`distractors_json` text DEFAULT '[]' NOT NULL,
	`exam_tip` text,
	`difficulty` text NOT NULL,
	`origin` text NOT NULL,
	`model` text,
	`prompt_version` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `questions_owner_subject_idx` ON `questions` (`owner_id`,`subject_id`);--> statement-breakpoint
CREATE INDEX `questions_lesson_idx` ON `questions` (`lesson_id`);--> statement-breakpoint
CREATE TABLE `wallet_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`source_event_id` text NOT NULL,
	`coins` integer DEFAULT 0 NOT NULL,
	`crystals` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_event_id`) REFERENCES `progress_events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wallet_events_uq` ON `wallet_events` (`user_id`,`source_event_id`);