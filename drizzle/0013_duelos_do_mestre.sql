CREATE TABLE `tutor_duels` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`tutor_id` text NOT NULL,
	`subject_id` text,
	`topic` text NOT NULL,
	`question_json` text NOT NULL,
	`correct_index` integer NOT NULL,
	`chosen_index` integer,
	`correct` integer,
	`model` text,
	`prompt_version` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`answered_at` text,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tutor_id`) REFERENCES `tutors`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `tutor_duels_tutor_idx` ON `tutor_duels` (`tutor_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `tutor_duels_owner_idx` ON `tutor_duels` (`owner_id`);