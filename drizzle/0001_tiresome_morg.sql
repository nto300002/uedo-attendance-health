CREATE TABLE `guest_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`name` text NOT NULL,
	`planned` integer DEFAULT true NOT NULL,
	`attended` text DEFAULT 'unset' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `guest_entries_date_name_unique` ON `guest_entries` (`date`,`name`);