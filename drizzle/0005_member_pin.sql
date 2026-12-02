ALTER TABLE `users` ADD COLUMN `pin_hash` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `pin_salt` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `pin_failed_attempts` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `pin_locked_until_ms` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `app_sessions` ADD COLUMN `active_member_id` text;
--> statement-breakpoint
ALTER TABLE `app_sessions` ADD COLUMN `active_member_expires_at_ms` integer;
