CREATE TABLE `tutor_assignments` (
	`subject_id` text PRIMARY KEY NOT NULL,
	`tutor_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`reused` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`subject_id`) REFERENCES `syllabus_subjects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tutor_id`) REFERENCES `tutors`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tutor_assign_tutor_idx` ON `tutor_assignments` (`tutor_id`);--> statement-breakpoint
CREATE INDEX `tutor_assign_owner_idx` ON `tutor_assignments` (`owner_id`);--> statement-breakpoint
CREATE TABLE `tutors` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`epithet` text NOT NULL,
	`specialty` text NOT NULL,
	`persona_json` text NOT NULL,
	`avatar_json` text NOT NULL,
	`model` text,
	`prompt_version` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tutors_owner_idx` ON `tutors` (`owner_id`);--> statement-breakpoint
-- Conversas com Mestres (D024). Aditiva: conversas existentes ficam com tutor_id nulo (Oráculo).
ALTER TABLE `oracle_conversations` ADD `tutor_id` text REFERENCES tutors(id) ON DELETE cascade;--> statement-breakpoint
CREATE INDEX `oracle_conv_tutor_idx` ON `oracle_conversations` (`tutor_id`,`updated_at`);