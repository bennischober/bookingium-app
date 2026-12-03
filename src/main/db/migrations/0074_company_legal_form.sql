-- Legal form, VAT regime and representatives of a company (own companies use them on invoices).
-- Written by hand: drizzle-kit rebuilds the company table for the CHECKs, which would drop the
-- document owner trigger; ADD COLUMN with a column CHECK keeps the table and its triggers.
ALTER TABLE `company` ADD `legal_form` text DEFAULT '' NOT NULL CONSTRAINT "company_legal_form_check" CHECK("legal_form" IN ('', 'gmbh', 'ug', 'ag', 'gmbh_co_kg', 'kg', 'ohg', 'gbr', 'ev', 'sole_trader', 'other'));--> statement-breakpoint
ALTER TABLE `company` ADD `vat_regime` text DEFAULT 'regular' NOT NULL CONSTRAINT "company_vat_regime_check" CHECK("vat_regime" IN ('regular', 'small_business'));--> statement-breakpoint
ALTER TABLE `company` ADD `representatives` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `invoice_party_snapshot` ADD `legal_form` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `invoice_party_snapshot` ADD `vat_regime` text DEFAULT 'regular' NOT NULL;--> statement-breakpoint
ALTER TABLE `invoice_party_snapshot` ADD `representatives` text DEFAULT '' NOT NULL;
