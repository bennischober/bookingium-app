CREATE TABLE `bank_transaction` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_iban` text DEFAULT '' NOT NULL,
	`booking_date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`currency` text DEFAULT 'EUR' NOT NULL,
	`counterparty_name` text DEFAULT '' NOT NULL,
	`counterparty_iban` text DEFAULT '' NOT NULL,
	`purpose` text DEFAULT '' NOT NULL,
	`fingerprint` text NOT NULL,
	`source_file_name` text DEFAULT '' NOT NULL,
	`ignored` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bank_transaction_fingerprint_idx` ON `bank_transaction` (`fingerprint`);--> statement-breakpoint
CREATE INDEX `bank_transaction_date_idx` ON `bank_transaction` (`booking_date`);--> statement-breakpoint
CREATE TABLE `payment_allocation` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer NOT NULL,
	`invoice_id` integer,
	`receipt_id` integer,
	`amount_cents` integer NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `bank_transaction`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoice`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`receipt_id`) REFERENCES `receipt`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "payment_allocation_target_check" CHECK(("invoice_id" IS NULL) <> ("receipt_id" IS NULL)),
	CONSTRAINT "payment_allocation_amount_check" CHECK("amount_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX `payment_allocation_transaction_idx` ON `payment_allocation` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `payment_allocation_invoice_idx` ON `payment_allocation` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `payment_allocation_receipt_idx` ON `payment_allocation` (`receipt_id`);