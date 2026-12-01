ALTER TABLE `entries` ADD COLUMN `health_score` integer;
--> statement-breakpoint
ALTER TABLE `entries` ADD COLUMN `symptom_category` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `entries` ADD COLUMN `symptom_detail` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `entries` ADD COLUMN `wants_interview` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE `entries`
SET `health_score` = CASE `health`
  WHEN 'とても良い' THEN 5
  WHEN '良い' THEN 4
  WHEN 'ふつう' THEN 3
  WHEN 'やや不調' THEN 3
  WHEN '少し悪い' THEN 2
  WHEN '悪い' THEN 1
  WHEN 'とても悪い' THEN 1
  ELSE NULL
END
WHERE `health_score` IS NULL AND `health` != '';
