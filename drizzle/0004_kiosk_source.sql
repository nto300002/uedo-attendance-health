ALTER TABLE `entries` ADD COLUMN `health_source` text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE `entries`
SET `health_source` = 'personal'
WHERE `health_source` = '' AND (`health_score` IS NOT NULL OR `wants_interview` = 1);
