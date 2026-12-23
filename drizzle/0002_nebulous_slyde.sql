DROP INDEX `idx_books_library`;--> statement-breakpoint
CREATE INDEX `idx_books_library_created` ON `books` (`library_id`,`created_at`);--> statement-breakpoint
DROP INDEX `idx_members_library`;--> statement-breakpoint
CREATE INDEX `idx_members_lib_user` ON `library_members` (`library_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `idx_members_user_status` ON `library_members` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_libraries_owner_personal` ON `libraries` (`owner_id`,`is_personal`);--> statement-breakpoint
CREATE INDEX `idx_loans_book` ON `loans` (`book_id`);--> statement-breakpoint
CREATE INDEX `idx_reading_notes_record_created` ON `reading_notes` (`reading_record_id`,`created_at`);