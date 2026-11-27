CREATE TABLE `entries` (
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`planned` integer DEFAULT false NOT NULL,
	`attended` text DEFAULT 'unset' NOT NULL,
	`health` text DEFAULT '' NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `date`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text DEFAULT 'participant' NOT NULL,
	`created_at` text NOT NULL
);
