CREATE TABLE `production_pass` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`production_id` integer NOT NULL,
	`deal_memo_id` integer,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`date` text,
	`issued` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`production_id`) REFERENCES `production`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`deal_memo_id`) REFERENCES `deal_memo`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "production_pass_kind_check" CHECK("kind" IN ('artist', 'crew', 'guest', 'press', 'staff'))
);
--> statement-breakpoint
CREATE INDEX `production_pass_production_idx` ON `production_pass` (`production_id`);--> statement-breakpoint
CREATE INDEX `production_pass_act_idx` ON `production_pass` (`deal_memo_id`);--> statement-breakpoint
CREATE TABLE `production_shift` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`production_id` integer NOT NULL,
	`date` text NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`area` text NOT NULL,
	`needed` integer DEFAULT 1 NOT NULL,
	`helpers` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`production_id`) REFERENCES `production`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `production_shift_production_idx` ON `production_shift` (`production_id`,`date`);--> statement-breakpoint
CREATE TABLE `production_ticket_report` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`production_id` integer NOT NULL,
	`report_date` text NOT NULL,
	`sold` integer NOT NULL,
	`revenue_cents` integer,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`production_id`) REFERENCES `production`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `production_ticket_report_day_idx` ON `production_ticket_report` (`production_id`,`report_date`);