ALTER TABLE `receipt` ADD `deal_memo_id` integer REFERENCES deal_memo(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `receipt` ADD `tour` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `receipt_deal_memo_idx` ON `receipt` (`deal_memo_id`);--> statement-breakpoint
ALTER TABLE `trip` ADD `deal_memo_id` integer REFERENCES deal_memo(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `trip` ADD `tour` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `trip_deal_memo_idx` ON `trip` (`deal_memo_id`);