ALTER TABLE `books` ADD `is_translation` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `books` ADD `original_title` text;--> statement-breakpoint
ALTER TABLE `books` ADD `original_author` text;