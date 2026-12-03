-- Own events (Eigenveranstaltung): production with stages, act checks, duties and budget; acts
-- are deal_memo rows. drizzle-kit drops ON DELETE on ADD COLUMN, so it is added here by hand.
CREATE TABLE `production` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`venue_id` integer,
	`organizer_company_id` integer,
	`capacity` integer,
	`rights_society` text DEFAULT 'gema' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`archived_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`venue_id`) REFERENCES `venue`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`organizer_company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "production_rights_society_check" CHECK("rights_society" IN ('gema', 'akm', 'suisa', 'none'))
);
--> statement-breakpoint
CREATE INDEX `production_start_idx` ON `production` (`start_date`);--> statement-breakpoint
CREATE TABLE `production_act_check` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`deal_memo_id` integer NOT NULL,
	`item` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`deal_memo_id`) REFERENCES `deal_memo`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "production_act_check_item_check" CHECK("item" IN ('contract', 'deposit', 'rider', 'stage_plot', 'input_list', 'crew_list', 'arrival', 'hotel', 'setlist', 'invoice', 'withholding', 'paid'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `production_act_check_act_item_idx` ON `production_act_check` (`deal_memo_id`,`item`);--> statement-breakpoint
CREATE TABLE `production_budget_line` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`production_id` integer NOT NULL,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`planned_cents` integer DEFAULT 0 NOT NULL,
	`actual_cents` integer,
	`position` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`production_id`) REFERENCES `production`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "production_budget_line_kind_check" CHECK("kind" IN ('income', 'expense'))
);
--> statement-breakpoint
CREATE INDEX `production_budget_line_production_idx` ON `production_budget_line` (`production_id`,`position`);--> statement-breakpoint
CREATE TABLE `production_stage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`production_id` integer NOT NULL,
	`name` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`production_id`) REFERENCES `production`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `production_stage_production_idx` ON `production_stage` (`production_id`,`position`);--> statement-breakpoint
CREATE TABLE `production_task` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`production_id` integer NOT NULL,
	`title` text NOT NULL,
	`category` text DEFAULT 'other' NOT NULL,
	`due_date` text,
	`done_at` text,
	`notes` text DEFAULT '' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`production_id`) REFERENCES `production`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "production_task_category_check" CHECK("category" IN ('permit', 'safety', 'rights', 'tax', 'insurance', 'other'))
);
--> statement-breakpoint
CREATE INDEX `production_task_production_idx` ON `production_task` (`production_id`,`position`);--> statement-breakpoint
ALTER TABLE `deal_memo` ADD `production_id` integer REFERENCES production(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `deal_memo` ADD `stage_id` integer REFERENCES production_stage(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `deal_memo` ADD `set_start` text;--> statement-breakpoint
ALTER TABLE `deal_memo` ADD `set_end` text;--> statement-breakpoint
CREATE INDEX `deal_memo_production_idx` ON `deal_memo` (`production_id`);