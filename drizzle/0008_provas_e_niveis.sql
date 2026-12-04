CREATE TABLE `lesson_readings` (
	`id` text PRIMARY KEY NOT NULL,
	`lesson_id` text NOT NULL,
	`source` text NOT NULL,
	`title` text NOT NULL,
	`extract` text NOT NULL,
	`url` text NOT NULL,
	`sort_order` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `lesson_readings_lesson_idx` ON `lesson_readings` (`lesson_id`);--> statement-breakpoint
CREATE TABLE `past_exam_chunks` (
	`exam_id` text NOT NULL,
	`idx` integer NOT NULL,
	`data` blob NOT NULL,
	`bytes` integer NOT NULL,
	PRIMARY KEY(`exam_id`, `idx`),
	FOREIGN KEY (`exam_id`) REFERENCES `past_exams`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `past_exams` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`position_id` text NOT NULL,
	`source` text NOT NULL,
	`source_url` text,
	`file_name` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`total_chunks` integer NOT NULL,
	`status` text NOT NULL,
	`year` integer,
	`board` text,
	`agency` text,
	`position_name` text,
	`question_count` integer,
	`model` text,
	`prompt_version` text,
	`error` text,
	`started_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `past_exams_owner_idx` ON `past_exams` (`owner_id`,`position_id`);--> statement-breakpoint
CREATE TABLE `past_questions` (
	`id` text PRIMARY KEY NOT NULL,
	`exam_id` text NOT NULL,
	`number` integer,
	`subject_id` text,
	`subject_name` text NOT NULL,
	`topic` text NOT NULL,
	`difficulty` text NOT NULL,
	`annulled` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`exam_id`) REFERENCES `past_exams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `past_questions_exam_idx` ON `past_questions` (`exam_id`);--> statement-breakpoint
CREATE INDEX `past_questions_subject_idx` ON `past_questions` (`subject_id`);--> statement-breakpoint
ALTER TABLE `lessons` ADD `level` text;