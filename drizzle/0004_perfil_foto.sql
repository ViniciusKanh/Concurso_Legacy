CREATE TABLE `profile_photos` (
	`user_id` text PRIMARY KEY NOT NULL,
	`mime` text NOT NULL,
	`data` blob NOT NULL,
	`bytes` integer NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `profiles` ADD `full_name` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `bio` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `city` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `state` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `occupation` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `study_field` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `avatar_display` text DEFAULT 'avatar' NOT NULL;