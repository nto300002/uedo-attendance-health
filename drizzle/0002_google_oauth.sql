CREATE TABLE IF NOT EXISTS `app_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`email` text NOT NULL,
	`display_name` text NOT NULL,
	`last_activity_ms` integer NOT NULL,
	`created_at_ms` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `app_sessions_user_id_idx` ON `app_sessions` (`user_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `oauth_states` (
	`state_hash` text PRIMARY KEY NOT NULL,
	`browser_token_hash` text NOT NULL,
	`nonce` text NOT NULL,
	`code_verifier` text NOT NULL,
	`return_to` text NOT NULL,
	`expires_at_ms` integer NOT NULL,
	`created_at_ms` integer NOT NULL
);
