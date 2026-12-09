-- Company kind 'corporate' (corporate/gala clients, a Verteiler source). The CHECK change
-- rebuilds the company table, which drops its triggers: recreated below as in 0044.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_company` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'company' NOT NULL,
	`notes` text,
	`bank_id` integer,
	`vat_id` text DEFAULT '' NOT NULL,
	`tax_number` text DEFAULT '' NOT NULL,
	`commercial_register_no` text DEFAULT '' NOT NULL,
	`register_court` text DEFAULT '' NOT NULL,
	`logo_path` text DEFAULT '' NOT NULL,
	`signature_path` text DEFAULT '' NOT NULL,
	`ksk_number` text DEFAULT '' NOT NULL,
	`legal_form` text DEFAULT '' NOT NULL,
	`vat_regime` text DEFAULT 'regular' NOT NULL,
	`representatives` text DEFAULT '' NOT NULL,
	`customer_number` integer,
	`is_default_for_invoicing` integer DEFAULT false NOT NULL,
	`address_id` integer,
	`contact_id` integer,
	`invoice_contact_person_id` integer,
	`parent_company_id` integer,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`bank_id`) REFERENCES `bank`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`address_id`) REFERENCES `address`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`contact_id`) REFERENCES `contact`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`invoice_contact_person_id`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`parent_company_id`) REFERENCES `company`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "company_kind_check" CHECK("kind" IN ('company', 'media', 'corporate')),
	CONSTRAINT "company_legal_form_check" CHECK("legal_form" IN ('', 'gmbh', 'ug', 'ag', 'gmbh_co_kg', 'kg', 'ohg', 'gbr', 'ev', 'sole_trader', 'other')),
	CONSTRAINT "company_vat_regime_check" CHECK("vat_regime" IN ('regular', 'small_business'))
);
--> statement-breakpoint
INSERT INTO `__new_company`("id", "name", "kind", "notes", "bank_id", "vat_id", "tax_number", "commercial_register_no", "register_court", "logo_path", "signature_path", "ksk_number", "legal_form", "vat_regime", "representatives", "customer_number", "is_default_for_invoicing", "address_id", "contact_id", "invoice_contact_person_id", "parent_company_id", "created_at", "updated_at") SELECT "id", "name", "kind", "notes", "bank_id", "vat_id", "tax_number", "commercial_register_no", "register_court", "logo_path", "signature_path", "ksk_number", "legal_form", "vat_regime", "representatives", "customer_number", "is_default_for_invoicing", "address_id", "contact_id", "invoice_contact_person_id", "parent_company_id", "created_at", "updated_at" FROM `company`;--> statement-breakpoint
DROP TABLE `company`;--> statement-breakpoint
ALTER TABLE `__new_company` RENAME TO `company`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `company_name_idx` ON `company` (`name`);--> statement-breakpoint
CREATE INDEX `company_parent_idx` ON `company` (`parent_company_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `company_customer_number_idx` ON `company` (`customer_number`);--> statement-breakpoint
CREATE UNIQUE INDEX `company_default_for_invoicing_idx` ON `company` (`is_default_for_invoicing`) WHERE "is_default_for_invoicing" = 1;--> statement-breakpoint
CREATE TRIGGER `document_owner_company_deleted` AFTER DELETE ON `company` BEGIN
	DELETE FROM `document` WHERE `owner_type` = 'company' AND `owner_id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER `mail_link_company_deleted` AFTER DELETE ON `company` BEGIN
  DELETE FROM `mail_link` WHERE `entity_type` = 'company' AND `entity_id` = OLD.`id`;
END;
