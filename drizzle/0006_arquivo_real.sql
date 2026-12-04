CREATE TABLE `editais` (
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
	`is_current` integer NOT NULL,
	`position_hint` text,
	`model` text,
	`prompt_version` text,
	`extraction_json` text,
	`reviewed_at` text,
	`error` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`extract_started_at` text,
	`approved_at` text,
	`approved_position_index` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `editais_owner_idx` ON `editais` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `editais_position_idx` ON `editais` (`position_id`);--> statement-breakpoint
CREATE TABLE `edital_chunks` (
	`edital_id` text NOT NULL,
	`idx` integer NOT NULL,
	`data` blob NOT NULL,
	`bytes` integer NOT NULL,
	PRIMARY KEY(`edital_id`, `idx`),
	FOREIGN KEY (`edital_id`) REFERENCES `editais`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `syllabus_subjects` (
	`id` text PRIMARY KEY NOT NULL,
	`position_id` text NOT NULL,
	`edital_id` text,
	`name` text NOT NULL,
	`weight` real,
	`questions` integer,
	`page` integer,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`edital_id`) REFERENCES `editais`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `syllabus_subjects_position_idx` ON `syllabus_subjects` (`position_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `syllabus_topics` (
	`id` text PRIMARY KEY NOT NULL,
	`subject_id` text NOT NULL,
	`label` text NOT NULL,
	`page` integer,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `syllabus_topics_subject_idx` ON `syllabus_topics` (`subject_id`,`sort_order`);