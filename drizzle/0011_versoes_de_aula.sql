CREATE TABLE `lesson_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`lesson_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`version` integer NOT NULL,
	`level` text,
	`content_json` text NOT NULL,
	`model` text,
	`prompt_version` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_versions_uq` ON `lesson_versions` (`lesson_id`,`version`);--> statement-breakpoint
-- Backfill: a versão atual de cada aula já escrita entra no histórico (nenhum conteúdo é alterado).
INSERT OR IGNORE INTO `lesson_versions` (`id`, `lesson_id`, `owner_id`, `version`, `level`, `content_json`, `model`, `prompt_version`, `created_at`)
SELECT lower(hex(randomblob(16))), `id`, `owner_id`, `version`, `level`, `content_json`, `model`, `prompt_version`, coalesce(`generated_at`, `updated_at`)
FROM `lessons` WHERE `content_json` IS NOT NULL;
