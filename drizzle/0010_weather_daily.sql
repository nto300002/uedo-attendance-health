CREATE TABLE IF NOT EXISTS `weather_daily` (
	`date` text PRIMARY KEY NOT NULL,
	`weather_code` integer NOT NULL,
	`temp_max` real,
	`temp_min` real,
	`pressure_hpa` integer,
	`fetched_at` text NOT NULL
);
