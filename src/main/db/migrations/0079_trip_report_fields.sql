ALTER TABLE `trip` ADD `origin` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `trip` ADD `day_rates` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `trip` ADD `exchange_rates` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `trip` ADD `advance_cents` integer DEFAULT 0 NOT NULL;