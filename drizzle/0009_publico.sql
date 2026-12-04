CREATE TABLE `content_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`message` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`review_json` text,
	`admin_note` text,
	`resolved_by` text,
	`resolved_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`resolved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `content_reports_status_idx` ON `content_reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `content_reports_target_idx` ON `content_reports` (`target_type`,`target_id`);--> statement-breakpoint
CREATE TABLE `error_events` (
	`fingerprint` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`route` text NOT NULL,
	`code` text NOT NULL,
	`message` text NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	`first_at` text NOT NULL,
	`last_at` text NOT NULL,
	`alerted_at` text,
	`resolved_at` text
);
--> statement-breakpoint
CREATE INDEX `error_events_last_idx` ON `error_events` (`last_at`);--> statement-breakpoint
CREATE TABLE `study_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`position_id` text NOT NULL,
	`version` integer NOT NULL,
	`status` text NOT NULL,
	`mode` text NOT NULL,
	`weekly_minutes` integer NOT NULL,
	`plan_json` text NOT NULL,
	`note` text,
	`approved_at` text NOT NULL,
	`archived_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `study_plans_user_idx` ON `study_plans` (`user_id`,`position_id`,`version`);--> statement-breakpoint
CREATE TABLE `user_secrets` (
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`tag` text NOT NULL,
	`key_source` text NOT NULL,
	`last4` text NOT NULL,
	`last_test_ok` integer,
	`last_test_at` text,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `name`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `editais` ADD `pdf_purged_at` text;--> statement-breakpoint
ALTER TABLE `past_exams` ADD `import_questions` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `past_exams` ADD `imported_count` integer;--> statement-breakpoint
ALTER TABLE `past_exams` ADD `answer_key` text;--> statement-breakpoint
ALTER TABLE `past_exams` ADD `import_note` text;--> statement-breakpoint
ALTER TABLE `questions` ADD `status` text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE `questions` ADD `source_label` text;--> statement-breakpoint
ALTER TABLE `questions` ADD `past_exam_id` text;--> statement-breakpoint
ALTER TABLE `users` ADD `birth_date` text;