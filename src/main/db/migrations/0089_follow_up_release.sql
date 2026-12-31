ALTER TABLE `follow_up` ADD `release_id` integer REFERENCES release(id) ON DELETE cascade;--> statement-breakpoint
CREATE INDEX `follow_up_release_idx` ON `follow_up` (`release_id`);