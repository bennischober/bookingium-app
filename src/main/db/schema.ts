import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  check,
  type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { DOCUMENT_OWNER_TYPES } from '../api/schemas/document.schema'
import { CompanyKind, LegalForm, VatRegime } from '../api/schemas/company.schema'
import { VenueKind } from '../api/schemas/venue.schema'
import { ExternalBookingKind, ExternalBookingStatus } from '../api/schemas/external_booking.schema'
import { DealMemoStatus } from '../api/schemas/deal_memo.schema'
import { AdvancingStatus } from '../api/schemas/advancing.schema'
import { EventStep, TourPaperKind } from '../api/schemas/event_step.schema'
import {
  ActCheck,
  BudgetKind,
  PassKind,
  RightsSociety,
  TaskCategory
} from '../api/schemas/production.schema'
import {
  MarketingActionKind,
  MarketingActionStatus,
  MarketingCategory,
  MarketingPayer,
  MarketingPriority,
  MarketingQuality,
  MarketingStatus
} from '../api/schemas/marketing.schema'
import {
  InvoiceEmailKind,
  InvoiceKind,
  InvoiceNumberFormat,
  InvoiceRecipientKind,
  InvoiceStatus,
  InvoiceTaxCode
} from '../api/schemas/invoice.schema'
import { DocumentEmailKind, DocumentEmailLang } from '../api/schemas/mailTemplate.schema'
import { DatevCategory, DatevTransferStatus } from '../api/schemas/datev.schema'
// Sync (src/main/sync): ids from this computer's range while sync is on, SQLite's otherwise
import { nextRowId } from '../sync/ids'
import { StaffGrantAccess, StaffGrantEntity } from '../api/schemas/staff.schema'
import { BandAgreementKind } from '../api/schemas/band_agreement.schema'
import { ReleaseFormat, ReleaseType, WorkRole } from '../api/schemas/release.schema'

/**
 * #151: a CHECK that a text column holds one of a zod enum's values, so the database and
 * the router accept the same set. NULL passes (SQLite CHECKs only reject false). The column
 * is named bare on purpose: drizzle-kit rebuilds a table as `__new_<table>`, and a
 * table-qualified name would not resolve there.
 */
function oneOf(name: string, column: string, values: readonly string[]) {
  return check(name, sql.raw(`"${column}" IN (${values.map((v) => `'${v}'`).join(', ')})`))
}

/** #151: at most one of the record columns is set (follow_up, appointment) */
function atMostOne(name: string, columns: readonly string[]) {
  return check(name, sql.raw(`${columns.map((c) => `("${c}" IS NOT NULL)`).join(' + ')} <= 1`))
}

// ========================================
// Normalized Reference Tables
// ========================================

// Address table (singular form following SQL best practices)
export const address = sqliteTable(
  'address',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    street: text('street').default('').notNull(),
    street_number: text('street_number').default('').notNull(),
    address_suffix: text('address_suffix').default(''),
    zip_code: text('zip_code').default('').notNull(),
    city: text('city').default('').notNull(),
    state: text('state').default('').notNull(),
    country: text('country').default('').notNull(),
    country_code: text('country_code', { length: 2 }).default('').notNull() // ISO 3166-1 alpha-2
  },
  (table) => [
    index('address_city_idx').on(table.city),
    index('address_country_idx').on(table.country)
  ]
)

// Contact table
export const contact = sqliteTable(
  'contact',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    email: text('email').default('').notNull(),
    phone: text('phone'),
    mobile_phone: text('mobile_phone'),
    homepage: text('homepage'),
    // Werbewiderspruch: never put this address on a mailing list (§ 7 UWG)
    no_advertising: integer('no_advertising', { mode: 'boolean' }).default(false).notNull()
  },
  (table) => [index('contact_email_idx').on(table.email)]
)

// A contact's further email addresses. contact.email stays the primary one
// (invoices, mailing lists, forms); these only link mail to the contact's record.
export const contact_email = sqliteTable(
  'contact_email',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    contact_id: integer('contact_id')
      .notNull()
      .references(() => contact.id, { onDelete: 'cascade' }),
    // Lower-cased and trimmed on write
    email: text('email').notNull(),
    // Order in the form
    position: integer('position').default(0).notNull()
  },
  (table) => [
    index('contact_email_email_idx').on(table.email),
    uniqueIndex('contact_email_contact_email_idx').on(table.contact_id, table.email)
  ]
)

// Bank table
export const bank = sqliteTable(
  'bank',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    bank_name: text('bank_name').default('').notNull(),
    account_holder: text('account_holder').default('').notNull(),
    iban: text('iban', { length: 34 }).default('').notNull(), // Max IBAN length
    bic: text('bic', { length: 11 }).default('').notNull() // BIC is 8 or 11 chars
  },
  (table) => [index('bank_iban_idx').on(table.iban)]
)

// ========================================
// Main Tables
// ========================================

// Person table
export const person = sqliteTable(
  'person',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    first_name: text('first_name').notNull(),
    last_name: text('last_name').notNull(),
    birthday: text('birthday'), // ISO 8601 format: YYYY-MM-DD
    notes: text('notes'),
    contact_id: integer('contact_id').references(() => contact.id, { onDelete: 'set null' }),
    address_id: integer('address_id').references(() => address.id, { onDelete: 'set null' }),
    // Kundennummer, given on the first issued invoice to this customer (or entered, e.g. from
    // DATEV); one number space across companies, bands and persons
    customer_number: integer('customer_number'),
    // Image of the signature, printed on the person's travel expense reports and on the
    // contracts of the company they sign for (company.signatory_person_id)
    signature_path: text('signature_path').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('person_name_idx').on(table.first_name, table.last_name),
    uniqueIndex('person_customer_number_idx').on(table.customer_number)
  ]
)

// Company table
export const company = sqliteTable(
  'company',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    // 'company', 'media' (radio stations and the like) or 'corporate' (gala clients): Verteiler sources (#80)
    kind: text('kind').default('company').notNull(),
    notes: text('notes'),
    bank_id: integer('bank_id').references(() => bank.id, { onDelete: 'set null' }),
    vat_id: text('vat_id').default('').notNull(), // USt-IdNr. with country prefix (#153)
    tax_number: text('tax_number').default('').notNull(),
    commercial_register_no: text('commercial_register_no').default('').notNull(),
    register_court: text('register_court').default('').notNull(),
    logo_path: text('logo_path').default('').notNull(),
    signature_path: text('signature_path').default('').notNull(),
    // Who signs for the company: contracts carry this person's signature instead of signature_path
    signatory_person_id: integer('signatory_person_id').references(() => person.id, {
      onDelete: 'set null'
    }),
    ksk_number: text('ksk_number').default('').notNull(),
    // Own companies: the legal form (LegalForm, '' = not given) and the VAT regime (VatRegime);
    // with the address's country they decide the invoice's legal lines and default VAT
    legal_form: text('legal_form').default('').notNull(),
    vat_regime: text('vat_regime').default('regular').notNull(),
    // Who represents it, printed on invoices: Geschäftsführer, Vorstand, Inhaber/in (free text)
    representatives: text('representatives').default('').notNull(),
    // Kundennummer, given on the first issued invoice to this customer (or entered, e.g. from
    // DATEV); one number space across companies, bands and persons
    customer_number: integer('customer_number'),
    is_default_for_invoicing: integer('is_default_for_invoicing', { mode: 'boolean' })
      .default(false)
      .notNull(),
    address_id: integer('address_id').references(() => address.id, { onDelete: 'set null' }),
    contact_id: integer('contact_id').references(() => contact.id, { onDelete: 'set null' }),
    // Contact person printed into e-invoices (seller contact, BG-6)
    invoice_contact_person_id: integer('invoice_contact_person_id').references(() => person.id, {
      onDelete: 'set null'
    }),
    // "Gehört zu": the parent company of a branch or subsidiary; each stays its own legal entity
    parent_company_id: integer('parent_company_id').references((): AnySQLiteColumn => company.id, {
      onDelete: 'set null'
    }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('company_name_idx').on(table.name),
    index('company_parent_idx').on(table.parent_company_id),
    uniqueIndex('company_customer_number_idx').on(table.customer_number),
    // One company issues invoices by default
    uniqueIndex('company_default_for_invoicing_idx')
      .on(table.is_default_for_invoicing)
      .where(sql.raw('"is_default_for_invoicing" = 1')),
    oneOf('company_kind_check', 'kind', CompanyKind.options),
    oneOf('company_legal_form_check', 'legal_form', LegalForm.options),
    oneOf('company_vat_regime_check', 'vat_regime', VatRegime.options)
  ]
)

// Company member junction table
export const company_member = sqliteTable(
  'company_member',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    company_id: integer('company_id')
      .notNull()
      .references(() => company.id, { onDelete: 'cascade' }),
    person_id: integer('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    role: text('role'),
    notes: text('notes')
  },
  (table) => [
    index('company_member_company_idx').on(table.company_id),
    index('company_member_person_idx').on(table.person_id),
    uniqueIndex('company_member_unique_idx').on(table.company_id, table.person_id)
  ]
)

// Band table
export const band = sqliteTable(
  'band',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    founded: text('founded'), // ISO 8601 format: YYYY-MM-DD
    notes: text('notes').default('').notNull(),
    // Kundennummer of older invoices; an invoice to a band now goes to the band's company, which
    // holds the number. One number space across companies, bands and persons
    customer_number: integer('customer_number'),
    company_id: integer('company_id')
      .notNull()
      .references(() => company.id),
    // Technischer Leiter (TL) - technical director, contract contact person
    responsible_person_id: integer('responsible_person_id').references(() => person.id, {
      onDelete: 'set null'
    }),
    // Management company that represents the band in contracts ("vertreten
    // durch"); events can override it
    management_company_id: integer('management_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    // §50a EStG: the band lives abroad, so the promoter withholds tax from its fee
    foreign_tax_resident: integer('foreign_tax_resident', { mode: 'boolean' })
      .default(false)
      .notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('band_name_idx').on(table.name),
    index('band_company_idx').on(table.company_id),
    uniqueIndex('band_customer_number_idx').on(table.customer_number)
  ]
)

// Band member junction table
export const band_member = sqliteTable(
  'band_member',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    person_id: integer('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    role: text('role'),
    notes: text('notes')
  },
  (table) => [
    index('band_member_band_idx').on(table.band_id),
    index('band_member_person_idx').on(table.person_id),
    uniqueIndex('band_member_unique_idx').on(table.band_id, table.person_id)
  ]
)

// Venue table
export const venue = sqliteTable(
  'venue',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    // 'venue' (club, hall, theatre, ...) or 'festival'
    kind: text('kind').default('venue').notNull(),
    capacity: integer('capacity'),
    // #245: lower end of a capacity range ("500–1000"); null for a single number in `capacity`
    capacity_min: integer('capacity_min'),
    notes: text('notes').default('').notNull(),
    // Radius clause (Gebietsschutz) this venue usually demands, #102: km around it and weeks
    // before/after the show. Null = the global default for the kind (Einstellungen).
    radius_km: integer('radius_km'),
    radius_weeks_before: integer('radius_weeks_before'),
    radius_weeks_after: integer('radius_weeks_after'),
    address_id: integer('address_id').references(() => address.id, { onDelete: 'set null' }),
    // owner, but not required
    company_id: integer('company_id').references(() => company.id, { onDelete: 'set null' }),
    contact_id: integer('contact_id').references(() => contact.id, { onDelete: 'set null' }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('venue_name_idx').on(table.name),
    index('venue_company_idx').on(table.company_id),
    oneOf('venue_kind_check', 'kind', VenueKind.options)
  ]
)

// Venue member junction table
export const venue_member = sqliteTable(
  'venue_member',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    venue_id: integer('venue_id')
      .notNull()
      .references(() => venue.id, { onDelete: 'cascade' }),
    person_id: integer('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    role: text('role'),
    notes: text('notes')
  },
  (table) => [
    index('venue_member_venue_idx').on(table.venue_id),
    index('venue_member_person_idx').on(table.person_id),
    uniqueIndex('venue_member_unique_idx').on(table.venue_id, table.person_id)
  ]
)

// #152: genre tags of venues, media companies and bands (the Verteiler's genre filter).
// A name exists once, whatever its case; a genre no record uses any more is deleted
// (repositories/genres.ts), so this is the list of known genres the forms suggest.
export const genre = sqliteTable(
  'genre',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  // NOCASE folds ASCII only; the repository also matches names with toLocaleLowerCase
  (table) => [uniqueIndex('genre_name_idx').on(sql`${table.name} COLLATE NOCASE`)]
)

// One row per tag of a record; position keeps the order the tags were entered in
export const venue_genre = sqliteTable(
  'venue_genre',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    venue_id: integer('venue_id')
      .notNull()
      .references(() => venue.id, { onDelete: 'cascade' }),
    genre_id: integer('genre_id')
      .notNull()
      .references(() => genre.id, { onDelete: 'cascade' }),
    position: integer('position').default(0).notNull()
  },
  (table) => [
    uniqueIndex('venue_genre_unique_idx').on(table.venue_id, table.genre_id),
    index('venue_genre_genre_idx').on(table.genre_id)
  ]
)

export const company_genre = sqliteTable(
  'company_genre',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    company_id: integer('company_id')
      .notNull()
      .references(() => company.id, { onDelete: 'cascade' }),
    genre_id: integer('genre_id')
      .notNull()
      .references(() => genre.id, { onDelete: 'cascade' }),
    position: integer('position').default(0).notNull()
  },
  (table) => [
    uniqueIndex('company_genre_unique_idx').on(table.company_id, table.genre_id),
    index('company_genre_genre_idx').on(table.genre_id)
  ]
)

export const band_genre = sqliteTable(
  'band_genre',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    genre_id: integer('genre_id')
      .notNull()
      .references(() => genre.id, { onDelete: 'cascade' }),
    position: integer('position').default(0).notNull()
  },
  (table) => [
    uniqueIndex('band_genre_unique_idx').on(table.band_id, table.genre_id),
    index('band_genre_genre_idx').on(table.genre_id)
  ]
)

// Hotel table
export const hotel = sqliteTable(
  'hotel',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    notes: text('notes'),
    contact_id: integer('contact_id').references(() => contact.id, { onDelete: 'set null' }),
    address_id: integer('address_id').references(() => address.id, { onDelete: 'set null' }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [index('hotel_name_idx').on(table.name)]
)

// Deal memo table
export const deal_memo = sqliteTable(
  'deal_memo',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    deal: text('deal').notNull().default(''), // financial deal terms, e.g. "70/30"
    date: text('date').notNull(), // ISO 8601 format: YYYY-MM-DD
    ticket_price_vvk_cents: integer('ticket_price_vvk_cents'),
    ticket_price_ak_cents: integer('ticket_price_ak_cents'),
    posters: text('posters').default('').notNull(),
    status: text('status').default('pending').notNull(),
    notes: text('notes').default('').notNull(),
    amount_of_people: integer('amount_of_people').default(0),
    room_information: text('room_information').default(''),
    performance_duration: text('performance_duration').default(''),
    performance_time: text('performance_time').default(''),
    performance_information: text('performance_information').default(''),
    guarantee_cents: integer('guarantee_cents'),
    guarantee_vat_rate: real('guarantee_vat_rate'),
    contract_notes: text('contract_notes').default(''),
    // Radius clause of this contract, #102; null = the venue's, then the global default
    radius_km: integer('radius_km'),
    radius_weeks_before: integer('radius_weeks_before'),
    radius_weeks_after: integer('radius_weeks_after'),
    lopro_person_id: integer('lopro_person_id').references(() => person.id, {
      onDelete: 'set null'
    }),
    lopro_company_id: integer('lopro_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    invoice_company_id: integer('invoice_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    // Contract "vertreten durch" (the management/agency acting for the band)
    // for this event only; null = the band's management company, then the
    // default own company
    representing_company_id: integer('representing_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id),
    venue_id: integer('venue_id').references(() => venue.id, { onDelete: 'set null' }),
    hotel_id: integer('hotel_id').references(() => hotel.id, { onDelete: 'set null' }),
    /**
     * D3: an archived event is out of every working view but still there - its itinerary,
     * follow-ups, documents, mails and the link from its invoices all survive. Null means
     * active. A timestamp rather than a boolean, so "when" stays answerable.
     */
    archived_at: text('archived_at'),
    // The tour the event belongs to ("Frühjahr 2027"), '' for none; the map and the event list
    // filter by it, the tour import sets it
    tour: text('tour').default('').notNull(),
    // #201: when the contract went out (set when bookingum sent its mail, or by hand) and when
    // it came back signed; a contract sent but not back is an open point
    contract_sent_at: text('contract_sent_at'), // YYYY-MM-DD
    contract_returned_at: text('contract_returned_at'), // YYYY-MM-DD
    // A held date (Option): until when the promoter holds it and its rank (1 = first option);
    // null = no option. Only meaningful while the event is pending
    option_until: text('option_until'), // YYYY-MM-DD
    option_rank: integer('option_rank'),
    // An act of our own event (production): we are the promoter. Its stage and set times
    // (HH:MM) place it in the timetable; null = not an own event / not placed yet
    production_id: integer('production_id').references((): AnySQLiteColumn => production.id, {
      onDelete: 'set null'
    }),
    stage_id: integer('stage_id').references((): AnySQLiteColumn => production_stage.id, {
      onDelete: 'set null'
    }),
    set_start: text('set_start'),
    set_end: text('set_end'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('deal_memo_name_idx').on(table.name),
    index('deal_memo_date_idx').on(table.date),
    index('deal_memo_band_idx').on(table.band_id),
    index('deal_memo_venue_idx').on(table.venue_id),
    index('deal_memo_invoice_company_idx').on(table.invoice_company_id),
    index('deal_memo_status_idx').on(table.status),
    index('deal_memo_archived_idx').on(table.archived_at),
    index('deal_memo_tour_idx').on(table.tour),
    index('deal_memo_production_idx').on(table.production_id),
    oneOf('deal_memo_status_check', 'status', DealMemoStatus.options)
  ]
)

// Optional prepayments on the fee (net, in cents like deal_memo.guarantee_cents):
// the contract's "Vorkasse" clause, printed only when a deal memo has rows here.
// Ordered by position; a null due date means "bei Vertragsabschluss"
export const deal_memo_deposit = sqliteTable(
  'deal_memo_deposit',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    deal_memo_id: integer('deal_memo_id')
      .notNull()
      .references(() => deal_memo.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    amount_cents: integer('amount_cents').default(0).notNull(),
    due_date: text('due_date'), // ISO 8601 date
    // #201: when it was paid, null = open; an open one past its due date is an open point
    paid_at: text('paid_at'), // YYYY-MM-DD
    // The invoice this prepayment is billed with; paying that invoice fills paid_at
    invoice_id: integer('invoice_id').references((): AnySQLiteColumn => invoice.id, {
      onDelete: 'set null'
    })
  },
  (table) => [index('deal_memo_deposit_deal_memo_idx').on(table.deal_memo_id, table.position)]
)

// Per-company invoice numbering settings
export const company_invoice_settings = sqliteTable(
  'company_invoice_settings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    company_id: integer('company_id')
      .notNull()
      .references(() => company.id, { onDelete: 'cascade' }),
    // The next running number (with format `year`, the part after the year)
    next_invoice_number: integer('next_invoice_number').default(1).notNull(),
    // plain | year (InvoiceNumberFormat): 1040 or 2026813
    invoice_number_format: text('invoice_number_format').default('plain').notNull(),
    // Format `year`: the running number is padded to this many digits (2026 + 813)
    invoice_number_digits: integer('invoice_number_digits').default(3).notNull(),
    // Format `year`: the running number starts at 1 again in a new year
    invoice_number_yearly_reset: integer('invoice_number_yearly_reset', { mode: 'boolean' })
      .default(false)
      .notNull(),
    // The issue year of the last number taken (for the yearly restart)
    invoice_number_year: integer('invoice_number_year'),
    // The "DATEV Upload Mail" addresses of the company's DATEV client (Mandant), one per document
    // category, '' for none. datev_upload_email is Rechnungsausgang, where invoices go by default
    datev_upload_email: text('datev_upload_email').default('').notNull(),
    datev_upload_email_incoming: text('datev_upload_email_incoming').default('').notNull(),
    datev_upload_email_cash: text('datev_upload_email_cash').default('').notNull(),
    datev_upload_email_other: text('datev_upload_email_other').default('').notNull(),
    datev_upload_email_credit_card: text('datev_upload_email_credit_card').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('company_invoice_settings_company_unique_idx').on(table.company_id),
    index('company_invoice_settings_next_number_idx').on(table.next_invoice_number),
    oneOf(
      'company_invoice_settings_number_format_check',
      'invoice_number_format',
      InvoiceNumberFormat.options
    ),
    check(
      'company_invoice_settings_number_digits_check',
      sql.raw('"invoice_number_digits" BETWEEN 1 AND 9')
    )
  ]
)

// Immutable invoice party snapshots (issuer/recipient data at invoice issue time)
export const invoice_party_snapshot = sqliteTable(
  'invoice_party_snapshot',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    kind: text('kind').notNull(), // company | band | person | other
    source_company_id: integer('source_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    source_band_id: integer('source_band_id').references(() => band.id, { onDelete: 'set null' }),
    source_person_id: integer('source_person_id').references(() => person.id, {
      onDelete: 'set null'
    }),
    legal_name: text('legal_name').notNull(),
    // The recipient's Kundennummer as it was when the invoice was issued
    customer_number: integer('customer_number'),
    street: text('street').default('').notNull(),
    street_number: text('street_number').default('').notNull(),
    zip_code: text('zip_code').default('').notNull(),
    city: text('city').default('').notNull(),
    country: text('country').default('').notNull(),
    country_code: text('country_code', { length: 2 }).default('').notNull(),
    vat_id: text('vat_id').default('').notNull(), // USt-IdNr. with country prefix (#153)
    tax_number: text('tax_number').default('').notNull(),
    commercial_register_no: text('commercial_register_no').default('').notNull(),
    register_court: text('register_court').default('').notNull(),
    legal_form: text('legal_form').default('').notNull(),
    vat_regime: text('vat_regime').default('regular').notNull(),
    representatives: text('representatives').default('').notNull(),
    website: text('website').default('').notNull(),
    account_holder: text('account_holder').default('').notNull(),
    bank_name: text('bank_name').default('').notNull(),
    logo_path: text('logo_path').default('').notNull(),
    email: text('email').default('').notNull(),
    phone: text('phone').default('').notNull(),
    iban: text('iban').default('').notNull(),
    bic: text('bic').default('').notNull(),
    // Contact person (company's invoice contact; e-invoice seller contact)
    contact_name: text('contact_name').default('').notNull(),
    contact_phone: text('contact_phone').default('').notNull(),
    contact_email: text('contact_email').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('invoice_party_snapshot_kind_idx').on(table.kind),
    index('invoice_party_snapshot_legal_name_idx').on(table.legal_name),
    oneOf('invoice_party_snapshot_kind_check', 'kind', InvoiceRecipientKind.options)
  ]
)

// Invoice table
export const invoice = sqliteTable(
  'invoice',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    // Assigned from the company's counter when the invoice is issued; drafts
    // have none, so deleting a draft never leaves a gap in the sequence
    invoice_number: integer('invoice_number'),
    company_id: integer('company_id')
      .notNull()
      .references(() => company.id),
    issuer_snapshot_id: integer('issuer_snapshot_id').references(() => invoice_party_snapshot.id, {
      onDelete: 'set null'
    }),
    recipient_snapshot_id: integer('recipient_snapshot_id').references(
      () => invoice_party_snapshot.id,
      { onDelete: 'set null' }
    ),
    deal_memo_id: integer('deal_memo_id').references(() => deal_memo.id, { onDelete: 'set null' }),
    period_start_date: text('period_start_date'),
    period_end_date: text('period_end_date'),
    period_label: text('period_label').default('').notNull(),
    issue_date: text('issue_date')
      .default(sql`(date('now'))`)
      .notNull(),
    due_date: text('due_date'),
    status: text('status').default('draft').notNull(),
    currency: text('currency').default('EUR').notNull(),
    subtotal_net_cents: integer('subtotal_net_cents').default(0).notNull(),
    subtotal_tax_cents: integer('subtotal_tax_cents').default(0).notNull(),
    total_gross_cents: integer('total_gross_cents').default(0).notNull(),
    payment_terms: text('payment_terms').default('').notNull(),
    // Tax note printed on the invoice; also the e-invoice exemption reason
    // (BT-120) for reverse charge, exempt and other zero-VAT lines
    reverse_charge_note: text('reverse_charge_note').default('').notNull(),
    // Buyer reference / Leitweg-ID (e-invoice BT-10), optional
    buyer_reference: text('buyer_reference').default('').notNull(),
    // E-invoice as XRechnung (public-sector buyers) instead of plain EN 16931
    xrechnung: integer('xrechnung', { mode: 'boolean' }).default(false).notNull(),
    // invoice | cancellation (Stornorechnung: negative copy of the invoice
    // it cancels, own number, e-invoice type 381)
    kind: text('kind').default('invoice').notNull(),
    cancels_invoice_id: integer('cancels_invoice_id').references(
      (): AnySQLiteColumn => invoice.id,
      { onDelete: 'set null' }
    ),
    notes: text('notes').default('').notNull(),
    // Latest of the invoice's emails (all of them in invoice_email), for the
    // list: when "Per E-Mail senden" created it (datetime, UTC), to whom
    emailed_at: text('emailed_at'),
    emailed_to: text('emailed_to').default('').notNull(),
    // #246: written in DATEV, not here: carries DATEV's number and is never handed to DATEV again
    created_in_datev: integer('created_in_datev', { mode: 'boolean' }).default(false).notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('invoice_company_idx').on(table.company_id),
    index('invoice_recipient_snapshot_idx').on(table.recipient_snapshot_id),
    index('invoice_deal_memo_idx').on(table.deal_memo_id),
    index('invoice_status_idx').on(table.status),
    index('invoice_issue_date_idx').on(table.issue_date),
    index('invoice_period_start_idx').on(table.period_start_date),
    index('invoice_cancels_invoice_idx').on(table.cancels_invoice_id),
    uniqueIndex('invoice_company_invoice_number_unique_idx').on(
      table.company_id,
      table.invoice_number
    ),
    oneOf('invoice_status_check', 'status', InvoiceStatus.options),
    oneOf('invoice_kind_check', 'kind', InvoiceKind.options)
  ]
)

// Invoice line items with tax-aware totals
export const invoice_line_item = sqliteTable(
  'invoice_line_item',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    invoice_id: integer('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'cascade' }),
    position: integer('position').default(1).notNull(),
    description: text('description').notNull(),
    quantity: real('quantity').default(1).notNull(),
    unit: text('unit').default('service').notNull(),
    unit_price_net: real('unit_price_net').default(0).notNull(),
    tax_rate: real('tax_rate').default(0).notNull(),
    tax_code: text('tax_code').default('standard').notNull(),
    line_net_cents: integer('line_net_cents').default(0).notNull(),
    line_tax_cents: integer('line_tax_cents').default(0).notNull(),
    line_gross_cents: integer('line_gross_cents').default(0).notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('invoice_line_item_invoice_idx').on(table.invoice_id),
    index('invoice_line_item_position_idx').on(table.invoice_id, table.position),
    check('invoice_line_item_position_check', sql.raw('"position" >= 1')),
    oneOf('invoice_line_item_tax_code_check', 'tax_code', InvoiceTaxCode.options)
  ]
)

// Each email "Per E-Mail senden" created for an invoice (the app never sends
// it itself): the invoice, or a payment reminder about it
export const invoice_email = sqliteTable(
  'invoice_email',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    invoice_id: integer('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'cascade' }),
    // invoice | reminder (Zahlungserinnerung) | dunning (Mahnung)
    kind: text('kind').default('invoice').notNull(),
    // Prefilled recipient address, '' when the recipient had none
    to: text('to').default('').notNull(),
    // C1: the sent mail's Message-ID, set only when bookingum sent it itself -
    // the external programs cannot report a send, so it stays null there
    message_id: text('message_id'),
    // C1: the mail account it was sent from (C4 uses it)
    mail_account_id: text('mail_account_id'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('invoice_email_invoice_idx').on(table.invoice_id),
    oneOf('invoice_email_kind_check', 'kind', InvoiceEmailKind.options)
  ]
)

/**
 * A business trip (Reisekostenabrechnung, #225 step 2): who travelled where and when, the meals
 * provided per day and the kilometres driven. travel/allowances.ts computes the per diem and
 * mileage allowances; the trip's receipts point to it (receipt.trip_id), and the report PDF is
 * stored as a receipt of its own (receipt.trip_report) and handed to DATEV like any receipt.
 */
export const trip = sqliteTable(
  'trip',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    // The own company that reimburses it; the default company unless another is picked
    company_id: integer('company_id').references(() => company.id, { onDelete: 'set null' }),
    person_id: integer('person_id').references(() => person.id, { onDelete: 'set null' }),
    // Who travelled, as printed (kept when the person is deleted)
    traveller_name: text('traveller_name').default('').notNull(),
    purpose: text('purpose').default('').notNull(),
    destination: text('destination').default('').notNull(),
    // Where the trip started ("Reiseweg von"), printed with the destination
    origin: text('origin').default('').notNull(),
    country_code: text('country_code', { length: 2 }).default('DE').notNull(),
    // Local date and time, "YYYY-MM-DDTHH:MM"
    start_at: text('start_at').notNull(),
    end_at: text('end_at').notNull(),
    // false: over midnight without an overnight stay
    overnight: integer('overnight', { mode: 'boolean' }).default(true).notNull(),
    // Per diem rates abroad (BMF table) in cents; null = the domestic rates
    rate_partial_cents: integer('rate_partial_cents'),
    rate_full_cents: integer('rate_full_cents'),
    kilometres: integer('kilometres').default(0).notNull(),
    vehicle: text('vehicle').default('car').notNull(),
    // Provided meals by ISO date: {"2026-11-04": {"breakfast": true, ...}}
    meals: text('meals').default('{}').notNull(),
    // Days in another country than the trip's: {"2026-11-04": {"countryCode": "DE", ...cents}}
    day_rates: text('day_rates').default('{}').notNull(),
    // Euros per unit of a receipt currency: {"CHF": 1.07}
    exchange_rates: text('exchange_rates').default('{}').notNull(),
    // Advance paid before the trip (Vorschuss), deducted from the payout
    advance_cents: integer('advance_cents').default(0).notNull(),
    // The DATEV category the report goes to
    category: text('category').default('other').notNull(),
    // What the costs belong to (Ergebnis): one show, or a whole tour by its name; neither = none
    deal_memo_id: integer('deal_memo_id').references(() => deal_memo.id, { onDelete: 'set null' }),
    tour: text('tour').default('').notNull(),
    notes: text('notes').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('trip_start_idx').on(table.start_at),
    index('trip_deal_memo_idx').on(table.deal_memo_id),
    oneOf('trip_vehicle_check', 'vehicle', ['car', 'other']),
    oneOf('trip_category_check', 'category', DatevCategory.options)
  ]
)

/**
 * A received document (Beleg, #225): an incoming invoice, a credit card or cash receipt, a
 * travel expense. Stored as one PDF (photos are converted on the way in) and handed to DATEV
 * under its category, like an issued invoice. `file_name` is the name DATEV shows; renaming
 * it never touches the stored file.
 */
export const receipt = sqliteTable(
  'receipt',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    // The own company whose DATEV client gets it; the default company unless another is picked
    company_id: integer('company_id').references(() => company.id, { onDelete: 'set null' }),
    category: text('category').default('incoming').notNull(),
    // ISO date of the receipt, null when unknown
    receipt_date: text('receipt_date'),
    // Gross amount in cents, null when unknown
    amount_cents: integer('amount_cents'),
    currency: text('currency').default('EUR').notNull(),
    // Who issued it: a company of the app, or only a name
    supplier_company_id: integer('supplier_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    supplier_name: text('supplier_name').default('').notNull(),
    // The supplier's invoice or receipt number
    reference: text('reference').default('').notNull(),
    notes: text('notes').default('').notNull(),
    file_name: text('file_name').notNull(),
    // Relative to the storage folder, e.g. receipts/2026-11/1234-hotel.pdf
    file_path: text('file_path').notNull(),
    file_size: integer('file_size').notNull(),
    // Set when it came from a mail attachment
    source_message_id: text('source_message_id'),
    source_mail_account_id: text('source_mail_account_id'),
    // #225 step 2: the trip it belongs to; it then goes to DATEV inside the trip's report
    trip_id: integer('trip_id').references(() => trip.id, { onDelete: 'set null' }),
    // The trip's report itself (generated PDF), not a receipt of the trip
    trip_report: integer('trip_report', { mode: 'boolean' }).default(false).notNull(),
    // #246: uploaded to DATEV directly, so it is not offered for a hand-over from here
    in_datev: integer('in_datev', { mode: 'boolean' }).default(false).notNull(),
    // Of it, the fee to a self-employed artist: net euro cents for the KSK report, null = none
    ksk_cents: integer('ksk_cents'),
    // What the money was spent on (ExpenseKind, "Wofür"), '' = not said yet
    expense_kind: text('expense_kind').default('').notNull(),
    // What the costs belong to (Ergebnis): one show, or a whole tour by its name; neither = none
    deal_memo_id: integer('deal_memo_id').references(() => deal_memo.id, { onDelete: 'set null' }),
    tour: text('tour').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('receipt_company_idx').on(table.company_id),
    index('receipt_trip_idx').on(table.trip_id),
    index('receipt_deal_memo_idx').on(table.deal_memo_id),
    index('receipt_date_idx').on(table.receipt_date),
    index('receipt_supplier_idx').on(table.supplier_company_id),
    oneOf('receipt_category_check', 'category', DatevCategory.options)
  ]
)

/**
 * A document handed to DATEV Unternehmen online by DATEV Upload Mail: written as `pending`
 * before the send and set to `sent` when the send is confirmed - right away, or later, when an
 * unclear send is found in Sent. A send refused before the server took it deletes the row.
 */
export const datev_transfer = sqliteTable(
  'datev_transfer',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    // The document: an issued invoice or a receipt (#225), exactly one of them
    invoice_id: integer('invoice_id').references(() => invoice.id, { onDelete: 'cascade' }),
    receipt_id: integer('receipt_id').references(() => receipt.id, { onDelete: 'cascade' }),
    status: text('status').default('pending').notNull(),
    // The document category, by the upload address it was mailed to
    category: text('category').default('outgoing').notNull(),
    // The upload address it was mailed to
    to: text('to').notNull(),
    // The attachment's file name, as DATEV shows it
    file_name: text('file_name').notNull(),
    mail_account_id: text('mail_account_id').notNull(),
    // The send key; the mail core makes it the local part of the Message-ID
    send_key: text('send_key').notNull(),
    message_id: text('message_id'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    sent_at: text('sent_at')
  },
  (table) => [
    index('datev_transfer_invoice_idx').on(table.invoice_id),
    index('datev_transfer_receipt_idx').on(table.receipt_id),
    uniqueIndex('datev_transfer_send_key_idx').on(table.send_key),
    check(
      'datev_transfer_document_check',
      sql.raw('("invoice_id" IS NULL) <> ("receipt_id" IS NULL)')
    ),
    oneOf('datev_transfer_status_check', 'status', DatevTransferStatus.options),
    oneOf('datev_transfer_category_check', 'category', DatevCategory.options)
  ]
)

/**
 * I7: an invoice mail bookingum is sending. The row is written before the send and turned
 * into an invoice_email when the send is confirmed - right away, or later, when an unclear
 * send is found in Sent after the editor was closed or the app restarted.
 */
export const invoice_email_pending = sqliteTable(
  'invoice_email_pending',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    invoice_id: integer('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'cascade' }),
    kind: text('kind').default('invoice').notNull(),
    to: text('to').default('').notNull(),
    mail_account_id: text('mail_account_id').notNull(),
    // The editor's send key; the core makes it the local part of the Message-ID
    send_key: text('send_key').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('invoice_email_pending_send_key_idx').on(table.send_key),
    oneOf('invoice_email_pending_kind_check', 'kind', InvoiceEmailKind.options)
  ]
)

/**
 * A booking from an imported bank statement (Kontoauszug, CAMT.053 or CSV). `fingerprint` is
 * the same when the statement is imported again (payment/bankStatement.ts), so nothing is
 * stored twice. Money in is positive.
 */
export const bank_transaction = sqliteTable(
  'bank_transaction',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    // The own account, '' when the file does not say (CSV)
    account_iban: text('account_iban').default('').notNull(),
    booking_date: text('booking_date').notNull(),
    amount_cents: integer('amount_cents').notNull(),
    currency: text('currency').default('EUR').notNull(),
    counterparty_name: text('counterparty_name').default('').notNull(),
    counterparty_iban: text('counterparty_iban').default('').notNull(),
    purpose: text('purpose').default('').notNull(),
    fingerprint: text('fingerprint').notNull(),
    source_file_name: text('source_file_name').default('').notNull(),
    // Needs no invoice or receipt (fees, salaries, transfers between own accounts)
    ignored: integer('ignored', { mode: 'boolean' }).default(false).notNull(),
    // Ignored by the import (fit nothing then); looked at again while it stays so
    auto_ignored: integer('auto_ignored', { mode: 'boolean' }).default(false).notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('bank_transaction_fingerprint_idx').on(table.fingerprint),
    index('bank_transaction_date_idx').on(table.booking_date)
  ]
)

/**
 * Part of a booking paying an issued invoice (money in) or a receipt (money out), exactly one
 * of them. Several rows per invoice are partial payments.
 */
export const payment_allocation = sqliteTable(
  'payment_allocation',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    transaction_id: integer('transaction_id')
      .notNull()
      .references(() => bank_transaction.id, { onDelete: 'cascade' }),
    invoice_id: integer('invoice_id').references(() => invoice.id, { onDelete: 'cascade' }),
    receipt_id: integer('receipt_id').references(() => receipt.id, { onDelete: 'cascade' }),
    // > 0, the part of the booking's amount (without sign)
    amount_cents: integer('amount_cents').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('payment_allocation_transaction_idx').on(table.transaction_id),
    index('payment_allocation_invoice_idx').on(table.invoice_id),
    index('payment_allocation_receipt_idx').on(table.receipt_id),
    check(
      'payment_allocation_target_check',
      sql.raw('("invoice_id" IS NULL) <> ("receipt_id" IS NULL)')
    ),
    check('payment_allocation_amount_check', sql.raw('"amount_cents" > 0'))
  ]
)

// Each status an invoice moved to (issued, paid, overdue, back to issued,
// cancelled), for its Verlauf
export const invoice_status_change = sqliteTable(
  'invoice_status_change',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    invoice_id: integer('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    // datetime (UTC); a plain date for the ones carried over by the migration
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('invoice_status_change_invoice_idx').on(table.invoice_id),
    oneOf('invoice_status_change_status_check', 'status', InvoiceStatus.options)
  ]
)

export const itinerary = sqliteTable(
  'itinerary',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    notes: text('notes').default('').notNull(),
    deal_memo_id: integer('deal_memo_id')
      .notNull()
      .references(() => deal_memo.id, { onDelete: 'cascade' }),
    get_in: text('get_in').default('').notNull(), // Time format: HH:MM
    load_in: text('load_in').default('').notNull(),
    sound_check_main_act: text('sound_check_main_act').default('').notNull(),
    sound_check_support: text('sound_check_support').default('').notNull(),
    dinner: text('dinner').default('').notNull(),
    doors: text('doors').default('').notNull(),
    show_time_main_act: text('show_time_main_act').default('').notNull(),
    show_time_support: text('show_time_support').default('').notNull(),
    curfew_stage: text('curfew_stage').default('').notNull(),
    curfew_venue: text('curfew_venue').default('').notNull(),
    show_length: text('show_length').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('itinerary_deal_memo_idx').on(table.deal_memo_id) // One itinerary per deal memo
  ]
)

// Document owners: the record a file belongs to (DOCUMENT_OWNER_TYPES, 'event' =
// deal memo). Kept generic (type + id instead of one foreign key per owner)
// so more owners need no table change; triggers in migration 0009 delete the
// rows when the owner is deleted.

// Document table - metadata of files stored under storage/documents/
export const document = sqliteTable(
  'document',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    owner_type: text('owner_type', { enum: DOCUMENT_OWNER_TYPES }).notNull(),
    owner_id: integer('owner_id').notNull(),
    file_name: text('file_name').notNull(),
    // User-chosen name shown in the lists; null = the file name on disk. The file
    // itself is never renamed, so the folder stays as it was and a rename cannot
    // fail on a locked file.
    display_name: text('display_name'),
    file_type: text('file_type').notNull(),
    // Relative to the storage folder, e.g. documents/bands/3-pretty-wild/rider.pdf
    file_path: text('file_path').notNull(),
    document_type: text('document_type').notNull().default('other'),
    file_size: integer('file_size').notNull(),
    uploaded_at: text('uploaded_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    uploaded_by: text('uploaded_by'),
    // C5: set when the file came from a mail attachment; null for an upload
    source_message_id: text('source_message_id'),
    source_mail_account_id: text('source_mail_account_id'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('document_owner_idx').on(table.owner_type, table.owner_id),
    index('document_type_idx').on(table.document_type),
    index('document_uploaded_at_idx').on(table.uploaded_at)
  ]
)

// A document that also belongs to other records than its owner: the contract filed at the
// event is the promoter's, its contact's and the festival's too. One row per further record,
// with a real foreign key each (like contact_list_member), so deleting either side removes the
// link and the sync maps it without help. The file stays where its owner keeps it.
export const document_link = sqliteTable(
  'document_link',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    document_id: integer('document_id')
      .notNull()
      .references(() => document.id, { onDelete: 'cascade' }),
    deal_memo_id: integer('deal_memo_id').references(() => deal_memo.id, { onDelete: 'cascade' }),
    band_id: integer('band_id').references(() => band.id, { onDelete: 'cascade' }),
    company_id: integer('company_id').references(() => company.id, { onDelete: 'cascade' }),
    venue_id: integer('venue_id').references(() => venue.id, { onDelete: 'cascade' }),
    person_id: integer('person_id').references(() => person.id, { onDelete: 'cascade' }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    // NULLs are distinct in SQLite, so each index only binds rows of its kind
    uniqueIndex('document_link_event_idx').on(table.document_id, table.deal_memo_id),
    uniqueIndex('document_link_band_idx').on(table.document_id, table.band_id),
    uniqueIndex('document_link_company_idx').on(table.document_id, table.company_id),
    uniqueIndex('document_link_venue_idx').on(table.document_id, table.venue_id),
    uniqueIndex('document_link_person_idx').on(table.document_id, table.person_id),
    index('document_link_deal_memo_id_idx').on(table.deal_memo_id),
    index('document_link_band_id_idx').on(table.band_id),
    index('document_link_company_id_idx').on(table.company_id),
    index('document_link_venue_id_idx').on(table.venue_id),
    index('document_link_person_id_idx').on(table.person_id),
    check(
      'document_link_one_record',
      sql`(${table.deal_memo_id} IS NOT NULL) + (${table.band_id} IS NOT NULL) + (${table.company_id} IS NOT NULL) + (${table.venue_id} IS NOT NULL) + (${table.person_id} IS NOT NULL) = 1`
    )
  ]
)

// Links between a mail and a record of this app (C2). The mail store stays
// rebuildable, so the link names the mail by its Message-ID (or a fallback hash) and
// the account - never the store's row id or message_key. No FK to the entity: like
// document, the owner is a type plus an id, and a delete trigger removes its links.
export const MAIL_LINK_ENTITY_TYPES = [
  'person',
  'company',
  'band',
  'venue',
  'event',
  'invoice',
  'contract'
] as const
export type MailLinkEntityType = (typeof MAIL_LINK_ENTITY_TYPES)[number]
export const MAIL_LINK_SOURCES = ['address', 'thread', 'sent', 'manual', 'rule'] as const
export type MailLinkSource = (typeof MAIL_LINK_SOURCES)[number]

export const mail_link = sqliteTable(
  'mail_link',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    mail_account_id: text('mail_account_id').notNull(),
    // Without the angle brackets, as in the mail store's message_id
    message_id: text('message_id'),
    // sha1(date|from_email|size_bytes|subject) for a mail without a Message-ID
    fallback_key: text('fallback_key'),
    entity_type: text('entity_type', { enum: MAIL_LINK_ENTITY_TYPES }).notNull(),
    entity_id: integer('entity_id').notNull(),
    source: text('source', { enum: MAIL_LINK_SOURCES }).notNull(),
    // The mail's own date, stored when the link is made so the tab can sort by
    // it - the link's created_at says when the user linked it, not when the mail
    // was sent (a March mail linked by hand today must not sort above yesterday's)
    mail_date: text('mail_date'),
    // 1 = the user removed an automatic link; the linker never adds it again
    dismissed: integer('dismissed', { mode: 'boolean' }).default(false).notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('mail_link_entity_idx').on(table.entity_type, table.entity_id),
    index('mail_link_message_idx').on(table.mail_account_id, table.message_id)
  ]
)

// App settings (Einstellungen) as key/value pairs; values are JSON. Typed and
// defaulted by AppSettings in api/schemas/settings.schema.ts
export const app_setting = sqliteTable('app_setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updated_at: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull()
})

// Saved mailing lists (Verteiler). kind 'filter': a name plus the filter,
// stored as JSON (ContactListFilters in api/schemas/contactList.schema.ts).
// kind 'members' (#154): the records in contact_list_member, e.g. from an
// imported CSV list; filters stays '{}'. Both are dynamic: recipients are
// computed from the current data on every load.
export const contact_list = sqliteTable('contact_list', {
  id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
  name: text('name').notNull(),
  kind: text('kind', { enum: ['filter', 'members'] })
    .default('filter')
    .notNull(),
  filters: text('filters').default('{}').notNull(),
  created_at: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updated_at: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull()
})

// #154: the records of a member list. Exactly one of person, company and
// venue is set; the list mails that record's current primary address.
export const contact_list_member = sqliteTable(
  'contact_list_member',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    contact_list_id: integer('contact_list_id')
      .notNull()
      .references(() => contact_list.id, { onDelete: 'cascade' }),
    person_id: integer('person_id').references(() => person.id, { onDelete: 'cascade' }),
    company_id: integer('company_id').references(() => company.id, { onDelete: 'cascade' }),
    venue_id: integer('venue_id').references(() => venue.id, { onDelete: 'cascade' }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    // NULLs are distinct in SQLite, so each index only binds rows of its kind
    uniqueIndex('contact_list_member_person_idx').on(table.contact_list_id, table.person_id),
    uniqueIndex('contact_list_member_company_idx').on(table.contact_list_id, table.company_id),
    uniqueIndex('contact_list_member_venue_idx').on(table.contact_list_id, table.venue_id),
    index('contact_list_member_person_id_idx').on(table.person_id),
    index('contact_list_member_company_id_idx').on(table.company_id),
    index('contact_list_member_venue_id_idx').on(table.venue_id),
    check(
      'contact_list_member_one_record',
      sql`(${table.person_id} IS NOT NULL) + (${table.company_id} IS NOT NULL) + (${table.venue_id} IS NOT NULL) = 1`
    )
  ]
)

// #123: the user's own mail templates (Vorlagen) for the mail client: a name, a subject and a
// plain-text body with {Platzhalter} (MAIL_TEMPLATE_PLACEHOLDERS in mail/mailTemplate.ts), filled
// from an event when one is chosen while composing.
// #136: with `kind` and `lang` a row is one of the eight fixed texts for invoices, reminders,
// dunning letters and contracts (DEFAULT_DOCUMENT_EMAILS), edited by the user; without a row the
// default applies, and "Zurücksetzen" deletes it. Own templates have neither (NULLs never clash
// in the unique index).
export const mail_template = sqliteTable(
  'mail_template',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    subject: text('subject').default('').notNull(),
    body: text('body').default('').notNull(),
    kind: text('kind'), // 'invoice' | 'reminder' | 'dunning' | 'contract'
    lang: text('lang'), // 'de' | 'en'
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('mail_template_kind_lang_idx').on(table.kind, table.lang),
    oneOf('mail_template_kind_check', 'kind', DocumentEmailKind.options),
    oneOf('mail_template_lang_check', 'lang', DocumentEmailLang.options),
    // A fixed text has both, an own template neither
    check('mail_template_kind_lang_check', sql.raw('("kind" IS NULL) = ("lang" IS NULL)'))
  ]
)

// #124: rules for incoming mail (Regeln), per mail account. Each non-empty condition must match
// ("contains", case-insensitive; the address fields hold alternatives split on , or ;). The
// actions run in the worker's INBOX: mark, flag, move on the server (writable accounts only) and
// link to a record. A rule applies to mail received from active_since on - never to the mailbox
// it finds when created - and position orders them: the first matching rule with a folder moves.
export const mail_rule = sqliteTable(
  'mail_rule',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    mail_account_id: text('mail_account_id').notNull(),
    name: text('name').notNull(),
    enabled: integer('enabled', { mode: 'boolean' }).default(true).notNull(),
    position: integer('position').default(0).notNull(),
    match_from: text('match_from').default('').notNull(),
    match_to: text('match_to').default('').notNull(),
    match_subject: text('match_subject').default('').notNull(),
    // IMAP path of the target folder; null = leave the mail in INBOX
    move_to_folder_path: text('move_to_folder_path'),
    mark_read: integer('mark_read', { mode: 'boolean' }).default(false).notNull(),
    mark_flagged: integer('mark_flagged', { mode: 'boolean' }).default(false).notNull(),
    // Like mail_link: a type plus an id, no FK; a deleted record ends the link action
    link_entity_type: text('link_entity_type', { enum: MAIL_LINK_ENTITY_TYPES }),
    link_entity_id: integer('link_entity_id'),
    active_since: text('active_since').notNull(), // UTC timestamp; set on create and when re-enabled
    hit_count: integer('hit_count').default(0).notNull(),
    last_applied_at: text('last_applied_at'),
    last_error: text('last_error'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [index('mail_rule_account_idx').on(table.mail_account_id, table.position)]
)

// #124: the mails a rule has handled, by Message-ID (without brackets) or the fallback key, so a
// mail the user moves back into INBOX is not filed again.
export const mail_rule_hit = sqliteTable(
  'mail_rule_hit',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    rule_id: integer('rule_id')
      .notNull()
      .references(() => mail_rule.id, { onDelete: 'cascade' }),
    mail_key: text('mail_key').notNull(),
    applied_at: text('applied_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [uniqueIndex('mail_rule_hit_unique_idx').on(table.rule_id, table.mail_key)]
)

// Follow-ups (Wiedervorlagen): a date and a note, optionally on one record
// (at most one of the *_id columns is set; none = a general follow-up).
// Open while done_at is null. #121: one made when sending a mail names that
// mail (account + Message-ID without brackets); a reply closes it once and
// sets replied_at, which a later rescan never touches again.
export const follow_up = sqliteTable(
  'follow_up',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    due_date: text('due_date').notNull(), // YYYY-MM-DD
    note: text('note').notNull(),
    done_at: text('done_at'),
    event_id: integer('event_id').references(() => deal_memo.id, { onDelete: 'cascade' }),
    band_id: integer('band_id').references(() => band.id, { onDelete: 'cascade' }),
    venue_id: integer('venue_id').references(() => venue.id, { onDelete: 'cascade' }),
    company_id: integer('company_id').references(() => company.id, { onDelete: 'cascade' }),
    person_id: integer('person_id').references(() => person.id, { onDelete: 'cascade' }),
    invoice_id: integer('invoice_id').references(() => invoice.id, { onDelete: 'cascade' }),
    // Not in the one-record check below: changing that would rebuild the table for every user, and
    // the repository only ever sets one of them
    release_id: integer('release_id').references(() => release.id, { onDelete: 'cascade' }),
    mail_account_id: text('mail_account_id'),
    mail_message_id: text('mail_message_id'),
    replied_at: text('replied_at'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('follow_up_open_idx').on(table.done_at, table.due_date),
    index('follow_up_mail_idx').on(table.mail_account_id, table.mail_message_id),
    index('follow_up_event_idx').on(table.event_id),
    index('follow_up_band_idx').on(table.band_id),
    index('follow_up_venue_idx').on(table.venue_id),
    index('follow_up_company_idx').on(table.company_id),
    index('follow_up_person_idx').on(table.person_id),
    index('follow_up_invoice_idx').on(table.invoice_id),
    index('follow_up_release_idx').on(table.release_id),
    atMostOne('follow_up_one_record', [
      'event_id',
      'band_id',
      'venue_id',
      'company_id',
      'person_id',
      'invoice_id'
    ])
  ]
)

// ========================================
// Appointments (#71): the user's own entries in the calendar
// ========================================
// A meeting, a call, a rehearsal: with a time or all-day, optionally on one record. Unlike a
// follow-up the appointment still happens when that record goes, so the link is set to NULL
// instead of taking the appointment with it. A reminder fires `reminder_minutes` before the start
// (an all-day one before 08:00 of its day); reminded_at keeps it from firing twice and is cleared
// when the time or the reminder changes.
export const appointment = sqliteTable(
  'appointment',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    title: text('title').notNull(),
    start_date: text('start_date').notNull(), // YYYY-MM-DD
    start_time: text('start_time'), // HH:MM, NULL for all-day
    end_date: text('end_date').notNull(), // YYYY-MM-DD, the start day for one day
    end_time: text('end_time'), // HH:MM, NULL for all-day
    place: text('place').notNull().default(''),
    notes: text('notes').notNull().default(''),
    reminder_minutes: integer('reminder_minutes'),
    reminded_at: text('reminded_at'),
    // The UID of the invitation it was taken over from: taking it over again updates this row
    ical_uid: text('ical_uid'),
    // On a band: the band is not available on these days (Sperrtermin); the event wizard warns
    blocks_band: integer('blocks_band', { mode: 'boolean' }).default(false).notNull(),
    event_id: integer('event_id').references(() => deal_memo.id, { onDelete: 'set null' }),
    band_id: integer('band_id').references(() => band.id, { onDelete: 'set null' }),
    venue_id: integer('venue_id').references(() => venue.id, { onDelete: 'set null' }),
    company_id: integer('company_id').references(() => company.id, { onDelete: 'set null' }),
    person_id: integer('person_id').references(() => person.id, { onDelete: 'set null' }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('appointment_start_idx').on(table.start_date),
    index('appointment_event_idx').on(table.event_id),
    index('appointment_band_idx').on(table.band_id),
    index('appointment_venue_idx').on(table.venue_id),
    index('appointment_company_idx').on(table.company_id),
    index('appointment_person_idx').on(table.person_id),
    uniqueIndex('appointment_ical_uid_idx').on(table.ical_uid),
    atMostOne('appointment_one_record', [
      'event_id',
      'band_id',
      'venue_id',
      'company_id',
      'person_id'
    ])
  ]
)

// ========================================
// Agency bookings (#103): shows of the user's bands that another agency booked
// ========================================
// Read-only copies from an agency's export, so tour planning, the calendar and the radius
// clauses see them. A table of their own rather than a flag on deal_memo: no invoice, contract,
// Abrechnung, mailing list or follow-up path reads this table, so none can pick one up. Rows
// change only through a new import, which finds a row by (agency, source_key) and updates it.
export const external_booking = sqliteTable(
  'external_booking',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    // 'venue' (club) or 'festival': picks the default radius clause
    kind: text('kind').notNull().default('venue'),
    // 'confirmed' blocks like a confirmed show, 'pending' is a risk, 'cancelled' is kept but inert
    status: text('status').notNull().default('confirmed'),
    venue_name: text('venue_name').notNull().default(''),
    street: text('street').notNull().default(''),
    zip_code: text('zip_code').notNull().default(''),
    city: text('city').notNull().default(''),
    country: text('country').notNull().default(''),
    notes: text('notes').notNull().default(''),
    // Who booked it (the source), and the row's key within that source's exports
    agency: text('agency').notNull(),
    source_key: text('source_key').notNull(),
    // The file the row last came from, and when
    source_file: text('source_file').notNull().default(''),
    imported_at: text('imported_at').notNull(),
    // The export's own radius clause (Gebietsschutz); null fields take the kind's default
    radius_km: integer('radius_km'),
    radius_weeks_before: integer('radius_weeks_before'),
    radius_weeks_after: integer('radius_weeks_after'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('external_booking_date_idx').on(table.date),
    index('external_booking_band_idx').on(table.band_id),
    uniqueIndex('external_booking_source_idx').on(table.agency, table.source_key),
    oneOf('external_booking_kind_check', 'kind', ExternalBookingKind.options),
    oneOf('external_booking_status_check', 'status', ExternalBookingStatus.options)
  ]
)

// ========================================
// #53: subscribed calendars (ICS/webcal), shown read-only in the calendar
// ========================================
// The subscription is shared data (synced); what was fetched stays on each computer
// (calendar_subscription_cache in LOCAL_TABLES): every computer fetches the feed itself.

export const calendar_subscription = sqliteTable('calendar_subscription', {
  id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
  name: text('name').notNull(),
  // https URL as entered (webcal:// is turned into https:// when fetching)
  url: text('url').notNull(),
  // #rrggbb, how its entries are marked in the calendar
  color: text('color').notNull().default('#0ea5e9'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  created_at: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updated_at: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull()
})

export const calendar_subscription_cache = sqliteTable('calendar_subscription_cache', {
  subscription_id: integer('subscription_id')
    .primaryKey()
    .references(() => calendar_subscription.id, { onDelete: 'cascade' }),
  // The last feed fetched successfully, '' before the first
  ics: text('ics').notNull().default(''),
  fetched_at: text('fetched_at'),
  // The last attempt, and its error ('' when it worked)
  attempted_at: text('attempted_at'),
  error: text('error').notNull().default('')
})

// ========================================
// Management contracts (management company <-> band)
// ========================================
// A band can have several over time (renewals with new terms); the newest
// is the current one. Defaults follow the agency's contract draft.

export const management_contract = sqliteTable(
  'management_contract',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    // MANAGEMENT party, fixed per contract (prefilled from the band's
    // management company, else the default own company)
    management_company_id: integer('management_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    // Contract start (date of the last signature), once known
    start_date: text('start_date'),
    territory: text('territory').default('örtlich unbeschränkt').notNull(),
    term_years: integer('term_years').default(3).notNull(),
    renewal_years: integer('renewal_years').default(1).notNull(),
    notice_months: integer('notice_months').default(6).notNull(),
    commission_percent: real('commission_percent').default(20).notNull(),
    // #228: the booking agency's commission, taken off the gage before the management fee
    agency_percent: real('agency_percent').default(15).notNull(),
    excluded_income: text('excluded_income').default('GVL und GEMA Einnahmen').notNull(),
    statement_email: text('statement_email').default('').notNull(),
    settlement_days: integer('settlement_days').default(30).notNull(),
    payment_days: integer('payment_days').default(14).notNull(),
    // Post-term share in % of the commission, years 1-3 after the end
    post_term_year1_percent: real('post_term_year1_percent').default(30).notNull(),
    post_term_year2_percent: real('post_term_year2_percent').default(0).notNull(),
    post_term_year3_percent: real('post_term_year3_percent').default(0).notNull(),
    // Member authorized to receive notices, statements and payments
    representative_person_id: integer('representative_person_id').references(() => person.id, {
      onDelete: 'set null'
    }),
    special_clauses: text('special_clauses').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [index('management_contract_band_idx').on(table.band_id)]
)

// Members/shareholders named in the group clause (§ 15)
export const management_contract_member = sqliteTable(
  'management_contract_member',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    contract_id: integer('contract_id')
      .notNull()
      .references(() => management_contract.id, { onDelete: 'cascade' }),
    person_id: integer('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' })
  },
  (table) => [
    uniqueIndex('management_contract_member_unique_idx').on(table.contract_id, table.person_id)
  ]
)

// Publishing and label agreements of a band: the counterparty (publisher or label) and the
// terms as JSON per kind (band_agreement.schema.ts); the legal text is in the documents
export const band_agreement = sqliteTable(
  'band_agreement',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    company_id: integer('company_id').references(() => company.id, { onDelete: 'set null' }),
    // Contract start (date of the last signature), once known
    start_date: text('start_date'),
    terms: text('terms').default('{}').notNull(),
    special_clauses: text('special_clauses').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('band_agreement_band_idx').on(table.band_id),
    oneOf('band_agreement_kind_check', 'kind', BandAgreementKind.options)
  ]
)

// Quarterly management share ("Managementbeteiligung"): the invoice billed
// to the band for one quarter, with the % applied and the band's reported
// net income it was computed from. Deleting the (draft) invoice removes it.
export const management_share = sqliteTable(
  'management_share',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    invoice_id: integer('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'cascade' }),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    management_contract_id: integer('management_contract_id').references(
      () => management_contract.id,
      { onDelete: 'set null' }
    ),
    year: integer('year').notNull(),
    quarter: integer('quarter').notNull(),
    commission_percent: real('commission_percent').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('management_share_invoice_unique_idx').on(table.invoice_id),
    index('management_share_band_period_idx').on(table.band_id, table.year, table.quarter),
    check('management_share_quarter_check', sql.raw('"quarter" BETWEEN 1 AND 4'))
  ]
)

/**
 * #228: the promoter's settlement of one show (Konzertabrechnung), as `SettlementInput` JSON
 * (settlement/settlement.ts computes the rest), and the management fee invoice made from it.
 * One per event.
 */
export const event_settlement = sqliteTable(
  'event_settlement',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    deal_memo_id: integer('deal_memo_id')
      .notNull()
      .references(() => deal_memo.id, { onDelete: 'cascade' }),
    data: text('data').notNull(),
    // The promoter's file it was read from, '' when typed in
    source_file_name: text('source_file_name').default('').notNull(),
    fee_invoice_id: integer('fee_invoice_id').references(() => invoice.id, {
      onDelete: 'set null'
    }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [uniqueIndex('event_settlement_event_idx').on(table.deal_memo_id)]
)

// #232: agreeing a show with the promoter (Advancing), one per event
export const event_advancing = sqliteTable(
  'event_advancing',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    deal_memo_id: integer('deal_memo_id')
      .notNull()
      .references(() => deal_memo.id, { onDelete: 'cascade' }),
    status: text('status').default('open').notNull(),
    // ISO day the status was reached, null for unknown
    status_date: text('status_date'),
    // Kontakt vor Ort: the person at the venue on the day
    local_contact_id: integer('local_contact_id').references(() => person.id, {
      onDelete: 'set null'
    }),
    notes: text('notes').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('event_advancing_event_idx').on(table.deal_memo_id),
    index('event_advancing_contact_idx').on(table.local_contact_id),
    oneOf('event_advancing_status_check', 'status', AdvancingStatus.options)
  ]
)

// #232: the ticket quota of a show (Ticketkontingent), one per event
export const event_ticket_quota = sqliteTable(
  'event_ticket_quota',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    deal_memo_id: integer('deal_memo_id')
      .notNull()
      .references(() => deal_memo.id, { onDelete: 'cascade' }),
    quota: integer('quota'),
    // What stands instead of a number ("warten auf Bestätigung")
    quota_note: text('quota_note').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [uniqueIndex('event_ticket_quota_event_idx').on(table.deal_memo_id)]
)

// #232: tickets sold as of a day, as the promoter reports them; one report per show and day
export const ticket_report = sqliteTable(
  'ticket_report',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    deal_memo_id: integer('deal_memo_id')
      .notNull()
      .references(() => deal_memo.id, { onDelete: 'cascade' }),
    report_date: text('report_date').notNull(),
    sold: integer('sold').notNull(),
    note: text('note').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [uniqueIndex('ticket_report_event_day_idx').on(table.deal_memo_id, table.report_date)]
)

// A step of a show that was done outside the program ("extern erledigt"): one row per event
// and step; no row = not ticked. A ticked step is no open point (OpenItemsService).
export const event_step_done = sqliteTable(
  'event_step_done',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    deal_memo_id: integer('deal_memo_id')
      .notNull()
      .references(() => deal_memo.id, { onDelete: 'cascade' }),
    step: text('step').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('event_step_done_event_step_idx').on(table.deal_memo_id, table.step),
    oneOf('event_step_done_step_check', 'step', EventStep.options)
  ]
)

// Papers a tour abroad needs (A1, visa, carnet, work permit …): one row per paper, keyed by the
// tour's name like deal_memo.tour. Once every paper of a tour is done, its shows abroad have no
// open "papers" point (OpenItemsService).
export const tour_paper = sqliteTable(
  'tour_paper',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    tour: text('tour').notNull(),
    kind: text('kind').notNull(),
    note: text('note').default('').notNull(),
    due_date: text('due_date'),
    done_at: text('done_at'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('tour_paper_tour_idx').on(table.tour),
    oneOf('tour_paper_kind_check', 'kind', TourPaperKind.options)
  ]
)

// The band's net income lines for a quarter (e.g. Konzerte, Merchandise)
export const management_share_income = sqliteTable(
  'management_share_income',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    share_id: integer('share_id')
      .notNull()
      .references(() => management_share.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    description: text('description').notNull(),
    net_cents: integer('net_cents').default(0).notNull()
  },
  (table) => [index('management_share_income_share_idx').on(table.share_id)]
)

// Marketing-Atlas of a band: the head data of the last imported atlas, one per band
export const marketing_atlas = sqliteTable(
  'marketing_atlas',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    stand: text('stand').default('').notNull(),
    run: integer('run'),
    lead: text('lead').default('').notNull(),
    // JSON: facts [[label, text]], refs [text], tabs [{id,label,lead}], runs, excluded
    facts: text('facts').default('[]').notNull(),
    refs: text('refs').default('[]').notNull(),
    tabs: text('tabs').default('[]').notNull(),
    runs: text('runs').default('[]').notNull(),
    excluded: text('excluded').default('[]').notNull(),
    source_name: text('source_name').default('').notNull(),
    imported_at: text('imported_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [uniqueIndex('marketing_atlas_band_idx').on(table.band_id)]
)

// One researched channel of a band's atlas (a radio, podcast, festival …) and how far the team
// got with it. A newer atlas updates the texts by item_key and keeps status and links.
export const marketing_item = sqliteTable(
  'marketing_item',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    // category + normalized name: the same entry in the next atlas
    item_key: text('item_key').notNull(),
    category: text('category').notNull(),
    group_name: text('group_name').default('').notNull(),
    name: text('name').notNull(),
    country: text('country').default('').notNull(),
    type: text('type').default('').notNull(),
    priority: text('priority').default('C').notNull(),
    reason: text('reason').default('').notNull(),
    approach: text('approach').default('').notNull(),
    timing: text('timing').default('').notNull(),
    quality: text('quality').default('w').notNull(),
    source_url: text('source_url').default('').notNull(),
    contact_email: text('contact_email').default('').notNull(),
    contact_url: text('contact_url').default('').notNull(),
    contact_note: text('contact_note').default('').notNull(),
    active_note: text('active_note').default('').notNull(),
    status: text('status').default('open').notNull(),
    status_note: text('status_note').default('').notNull(),
    status_date: text('status_date'),
    company_id: integer('company_id').references(() => company.id, { onDelete: 'set null' }),
    venue_id: integer('venue_id').references(() => venue.id, { onDelete: 'set null' }),
    in_atlas: integer('in_atlas', { mode: 'boolean' }).default(true).notNull(),
    // on the band's working list; the rest of the atlas waits in the pool
    picked: integer('picked', { mode: 'boolean' }).default(false).notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('marketing_item_key_idx').on(table.band_id, table.item_key),
    index('marketing_item_company_idx').on(table.company_id),
    index('marketing_item_venue_idx').on(table.venue_id),
    oneOf('marketing_item_category_check', 'category', MarketingCategory.options),
    oneOf('marketing_item_priority_check', 'priority', MarketingPriority.options),
    oneOf('marketing_item_quality_check', 'quality', MarketingQuality.options),
    oneOf('marketing_item_status_check', 'status', MarketingStatus.options)
  ]
)

// What a band's atlas and entries looked like before the last import, so it can be taken back
// ("Letzten Import zurücknehmen"). Stays on the computer that imported (LOCAL_TABLES).
export const marketing_import_undo = sqliteTable('marketing_import_undo', {
  band_id: integer('band_id')
    .primaryKey()
    .references(() => band.id, { onDelete: 'cascade' }),
  // JSON: { atlas: row | null, items: row[] }
  snapshot: text('snapshot').notNull(),
  created_at: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull()
})

// A measure booked for a band: radio spot, poster, ad … for a show (and its tour), a tour or a
// release, with partner, period, cost, receipt and the invoice that passes the cost on
export const marketing_action = sqliteTable(
  'marketing_action',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    band_id: integer('band_id')
      .notNull()
      .references(() => band.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    status: text('status').default('planned').notNull(),
    deal_memo_id: integer('deal_memo_id').references(() => deal_memo.id, { onDelete: 'set null' }),
    tour: text('tour').default('').notNull(),
    release: text('release').default('').notNull(),
    // #289: the release it is for; the text above stays for a release not kept in the app
    release_id: integer('release_id').references((): AnySQLiteColumn => release.id, {
      onDelete: 'set null'
    }),
    company_id: integer('company_id').references(() => company.id, { onDelete: 'set null' }),
    marketing_item_id: integer('marketing_item_id').references(() => marketing_item.id, {
      onDelete: 'set null'
    }),
    start_date: text('start_date'),
    end_date: text('end_date'),
    region: text('region').default('').notNull(),
    cost_cents: integer('cost_cents'),
    payer: text('payer').default('us').notNull(),
    receipt_id: integer('receipt_id').references(() => receipt.id, { onDelete: 'set null' }),
    invoice_id: integer('invoice_id').references(() => invoice.id, { onDelete: 'set null' }),
    notes: text('notes').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('marketing_action_band_idx').on(table.band_id),
    index('marketing_action_event_idx').on(table.deal_memo_id),
    index('marketing_action_company_idx').on(table.company_id),
    index('marketing_action_item_idx').on(table.marketing_item_id),
    index('marketing_action_receipt_idx').on(table.receipt_id),
    index('marketing_action_invoice_idx').on(table.invoice_id),
    index('marketing_action_release_idx').on(table.release_id),
    oneOf('marketing_action_kind_check', 'kind', MarketingActionKind.options),
    oneOf('marketing_action_status_check', 'status', MarketingActionStatus.options),
    oneOf('marketing_action_payer_check', 'payer', MarketingPayer.options)
  ]
)

// ========================================
// Releases (#289)
// ========================================
// The label copy of a record: the release, the products it comes out as (each with its own
// UPC and catalogue number), the tracks they share, who performed and who wrote them.

export const release = sqliteTable(
  'release',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    // set null: deleting a band must not take the release archive with it
    band_id: integer('band_id').references(() => band.id, { onDelete: 'set null' }),
    artist_name: text('artist_name').default('').notNull(),
    title: text('title').notNull(),
    version: text('version').default('').notNull(),
    release_type: text('release_type').default('album').notNull(),
    release_date: text('release_date'),
    original_release_date: text('original_release_date'),
    preorder_d2c_date: text('preorder_d2c_date'),
    preorder_retail_date: text('preorder_retail_date'),
    preorder_digital_date: text('preorder_digital_date'),
    // the label as printed; empty means the name of the label's company
    label: text('label').default('').notNull(),
    // set null: deleting the label's company keeps the release with its printed label
    label_company_id: integer('label_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    catalog_number: text('catalog_number').default('').notNull(),
    p_line: text('p_line').default('').notNull(),
    c_line: text('c_line').default('').notNull(),
    genre: text('genre').default('').notNull(),
    sub_genre: text('sub_genre').default('').notNull(),
    metadata_language: text('metadata_language').default('').notNull(),
    recording_country: text('recording_country').default('').notNull(),
    project_number: text('project_number').default('').notNull(),
    notes: text('notes').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('release_band_idx').on(table.band_id),
    index('release_label_company_idx').on(table.label_company_id),
    index('release_title_idx').on(table.title),
    index('release_catalog_number_idx').on(table.catalog_number),
    index('release_date_idx').on(table.release_date),
    oneOf('release_type_check', 'release_type', ReleaseType.options)
  ]
)

export const release_track = sqliteTable(
  'release_track',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    release_id: integer('release_id')
      .notNull()
      .references(() => release.id, { onDelete: 'cascade' }),
    // the release's own order of its tracks; a product's tracklist has its own
    position: integer('position').default(0).notNull(),
    title: text('title').notNull(),
    version: text('version').default('').notNull(),
    duration_seconds: integer('duration_seconds'),
    isrc: text('isrc').default('').notNull(),
    explicit: integer('explicit', { mode: 'boolean' }).default(false).notNull(),
    genre: text('genre').default('').notNull(),
    p_line: text('p_line').default('').notNull(),
    c_line: text('c_line').default('').notNull(),
    video_isrc: text('video_isrc').default('').notNull(),
    lyrics: text('lyrics').default('').notNull(),
    notes: text('notes').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('release_track_release_idx').on(table.release_id, table.position),
    index('release_track_isrc_idx').on(table.isrc)
  ]
)

export const release_product = sqliteTable(
  'release_product',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    release_id: integer('release_id')
      .notNull()
      .references(() => release.id, { onDelete: 'cascade' }),
    position: integer('position').default(0).notNull(),
    format: text('format').default('digital').notNull(),
    title: text('title').default('').notNull(),
    packaging: text('packaging').default('').notNull(),
    color: text('color').default('').notNull(),
    upc: text('upc').default('').notNull(),
    catalog_number: text('catalog_number').default('').notNull(),
    territory: text('territory').default('').notNull(),
    disc_count: integer('disc_count'),
    release_date: text('release_date'),
    price_code: text('price_code').default('').notNull(),
    box_lot: integer('box_lot'),
    notes: text('notes').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('release_product_release_idx').on(table.release_id, table.position),
    index('release_product_upc_idx').on(table.upc),
    index('release_product_catalog_number_idx').on(table.catalog_number),
    oneOf('release_product_format_check', 'format', ReleaseFormat.options)
  ]
)

// A product's tracklist: which of the release's tracks, in which order, on which disc and side
export const release_product_track = sqliteTable(
  'release_product_track',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    product_id: integer('product_id')
      .notNull()
      .references(() => release_product.id, { onDelete: 'cascade' }),
    track_id: integer('track_id')
      .notNull()
      .references(() => release_track.id, { onDelete: 'cascade' }),
    position: integer('position').default(0).notNull(),
    disc: integer('disc').default(1).notNull(),
    side: text('side').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('release_product_track_idx').on(table.product_id, table.track_id),
    index('release_product_track_track_idx').on(table.track_id)
  ]
)

// Who took part: in the release as a whole (track_id null: producer, mix, artwork …) or in
// one track (primary artist, featuring, guest musician)
export const release_contributor = sqliteTable(
  'release_contributor',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    release_id: integer('release_id')
      .notNull()
      .references(() => release.id, { onDelete: 'cascade' }),
    track_id: integer('track_id').references(() => release_track.id, { onDelete: 'cascade' }),
    position: integer('position').default(0).notNull(),
    name: text('name').notNull(),
    role: text('role').default('').notNull(),
    instrument: text('instrument').default('').notNull(),
    person_id: integer('person_id').references(() => person.id, { onDelete: 'set null' }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('release_contributor_release_idx').on(table.release_id),
    index('release_contributor_track_idx').on(table.track_id),
    index('release_contributor_person_idx').on(table.person_id)
  ]
)

// The shares in the work behind a track (lyrics, music) as the copy states them
export const release_work_share = sqliteTable(
  'release_work_share',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    track_id: integer('track_id')
      .notNull()
      .references(() => release_track.id, { onDelete: 'cascade' }),
    position: integer('position').default(0).notNull(),
    name: text('name').notNull(),
    role: text('role').default('composer').notNull(),
    share_percent: real('share_percent'),
    society: text('society').default('').notNull(),
    ipi: text('ipi').default('').notNull(),
    publisher: text('publisher').default('').notNull(),
    country: text('country').default('').notNull(),
    person_id: integer('person_id').references(() => person.id, { onDelete: 'set null' }),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('release_work_share_track_idx').on(table.track_id),
    index('release_work_share_person_idx').on(table.person_id),
    oneOf('release_work_share_role_check', 'role', WorkRole.options)
  ]
)

// ========================================
// Employees (#262)
// ========================================
// An employee's computer syncs through a folder of its own, served by one admin computer
// (src/main/staff). These rows are shared between the admin computers and never reach an
// employee's computer (staff/policy.ts).

export const employee = sqliteTable(
  'employee',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    // The id range of the employee's computer (sync/ids.ts), chosen when the employee is added:
    // a row in it was created by the employee
    id_prefix: integer('id_prefix').notNull(),
    // The sync device id of the admin computer serving the employee's folder
    bridge_device: text('bridge_device').notNull().default(''),
    // May sign with the management's signature: only then does it reach their computer
    may_sign_as_company: integer('may_sign_as_company', { mode: 'boolean' })
      .default(false)
      .notNull(),
    // Access taken away: the folder is no longer served, the computer clears its data
    revoked_at: text('revoked_at'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [uniqueIndex('employee_id_prefix_idx').on(table.id_prefix)]
)

// A record shown to (shared) or hidden from (internal) an employee, against the rules of
// staff/policy.ts; without an employee, for all of them
export const staff_grant = sqliteTable(
  'staff_grant',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    employee_id: integer('employee_id').references(() => employee.id, { onDelete: 'cascade' }),
    entity: text('entity').notNull(),
    entity_id: integer('entity_id').notNull(),
    access: text('access').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('staff_grant_target_idx').on(
      sql`coalesce(${table.employee_id}, 0)`,
      table.entity,
      table.entity_id
    ),
    index('staff_grant_entity_idx').on(table.entity, table.entity_id),
    oneOf('staff_grant_entity_check', 'entity', StaffGrantEntity.options),
    oneOf('staff_grant_access_check', 'access', StaffGrantAccess.options)
  ]
)

// ========================================
// Schema Export for Drizzle Utilities
// ========================================

// Export all tables as a single schema object
// Useful for migrations, introspection, and type inference
// ========================================
// Own events (Eigenveranstaltung): a festival or show we promote ourselves
// ========================================

// The event itself; its acts are deal_memo rows with production_id
export const production = sqliteTable(
  'production',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    name: text('name').notNull(),
    start_date: text('start_date').notNull(), // YYYY-MM-DD
    end_date: text('end_date').notNull(), // YYYY-MM-DD, = start_date for one day
    // The site: a venue (club or festival ground), null = not chosen yet
    venue_id: integer('venue_id').references(() => venue.id, { onDelete: 'set null' }),
    // Who promotes it (Veranstalter): an own company, null = the default company
    organizer_company_id: integer('organizer_company_id').references(() => company.id, {
      onDelete: 'set null'
    }),
    capacity: integer('capacity'),
    // Planned gross ticket revenue; the actual comes from the latest sales report
    ticket_plan_cents: integer('ticket_plan_cents'),
    // Collecting society the music is reported to: GEMA (DE), AKM (AT), SUISA (CH)
    rights_society: text('rights_society').default('gema').notNull(),
    notes: text('notes').default('').notNull(),
    archived_at: text('archived_at'),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updated_at: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('production_start_idx').on(table.start_date),
    oneOf('production_rights_society_check', 'rights_society', RightsSociety.options)
  ]
)

// Stages of an own event, in timetable order
export const production_stage = sqliteTable(
  'production_stage',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    production_id: integer('production_id')
      .notNull()
      .references(() => production.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    position: integer('position').default(0).notNull()
  },
  (table) => [index('production_stage_production_idx').on(table.production_id, table.position)]
)

// What the promoter has from an act (rider, stage plot, set list …) or has done for it; one row
// per act and item, no row = open
export const production_act_check = sqliteTable(
  'production_act_check',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    deal_memo_id: integer('deal_memo_id')
      .notNull()
      .references(() => deal_memo.id, { onDelete: 'cascade' }),
    item: text('item').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('production_act_check_act_item_idx').on(table.deal_memo_id, table.item),
    oneOf('production_act_check_item_check', 'item', ActCheck.options)
  ]
)

// The promoter's duties (permits, GEMA/AKM, KSK, withholding tax, insurance …), started from the
// country's preset and editable
export const production_task = sqliteTable(
  'production_task',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    production_id: integer('production_id')
      .notNull()
      .references(() => production.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').default('other').notNull(),
    due_date: text('due_date'), // YYYY-MM-DD
    done_at: text('done_at'), // YYYY-MM-DD
    notes: text('notes').default('').notNull(),
    position: integer('position').default(0).notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('production_task_production_idx').on(table.production_id, table.position),
    oneOf('production_task_category_check', 'category', TaskCategory.options)
  ]
)

// Budget of an own event besides the act fees (those come from the acts): planned and actual
export const production_budget_line = sqliteTable(
  'production_budget_line',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    production_id: integer('production_id')
      .notNull()
      .references(() => production.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    label: text('label').notNull(),
    planned_cents: integer('planned_cents').default(0).notNull(),
    actual_cents: integer('actual_cents'),
    position: integer('position').default(0).notNull()
  },
  (table) => [
    index('production_budget_line_production_idx').on(table.production_id, table.position),
    oneOf('production_budget_line_kind_check', 'kind', BudgetKind.options)
  ]
)

// Passes and guest list of an own event: an act's crew and guests, press, our staff
export const production_pass = sqliteTable(
  'production_pass',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    production_id: integer('production_id')
      .notNull()
      .references(() => production.id, { onDelete: 'cascade' }),
    // The act whose crew or guest it is, null for the event's own
    deal_memo_id: integer('deal_memo_id').references(() => deal_memo.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: text('kind').notNull(),
    date: text('date'), // YYYY-MM-DD, null = every day
    issued: integer('issued', { mode: 'boolean' }).default(false).notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    index('production_pass_production_idx').on(table.production_id),
    index('production_pass_act_idx').on(table.deal_memo_id),
    oneOf('production_pass_kind_check', 'kind', PassKind.options)
  ]
)

// Helper shifts of an own event (Einlass, Bar, Auf-/Abbau …) with the names of who works them
export const production_shift = sqliteTable(
  'production_shift',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    production_id: integer('production_id')
      .notNull()
      .references(() => production.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    start: text('start').notNull(), // HH:MM
    end: text('end').notNull(), // HH:MM, before start = next day
    area: text('area').notNull(),
    needed: integer('needed').default(1).notNull(),
    // One name per line
    helpers: text('helpers').default('').notNull()
  },
  (table) => [index('production_shift_production_idx').on(table.production_id, table.date)]
)

// Tickets sold as of a day (from the ticketing system, typed in); one report per event and day
export const production_ticket_report = sqliteTable(
  'production_ticket_report',
  {
    id: integer('id').primaryKey({ autoIncrement: true }).$defaultFn(nextRowId),
    production_id: integer('production_id')
      .notNull()
      .references(() => production.id, { onDelete: 'cascade' }),
    report_date: text('report_date').notNull(),
    sold: integer('sold').notNull(),
    revenue_cents: integer('revenue_cents'),
    note: text('note').default('').notNull(),
    created_at: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull()
  },
  (table) => [
    uniqueIndex('production_ticket_report_day_idx').on(table.production_id, table.report_date)
  ]
)

export const schema = {
  address,
  contact,
  contact_email,
  bank,
  person,
  company,
  company_member,
  band,
  band_member,
  venue,
  venue_member,
  genre,
  venue_genre,
  company_genre,
  band_genre,
  hotel,
  deal_memo,
  deal_memo_deposit,
  itinerary,
  document,
  document_link,
  company_invoice_settings,
  invoice,
  invoice_party_snapshot,
  invoice_line_item,
  invoice_email,
  invoice_email_pending,
  invoice_status_change,
  trip,
  receipt,
  datev_transfer,
  bank_transaction,
  payment_allocation,
  management_contract,
  management_contract_member,
  band_agreement,
  management_share,
  management_share_income,
  event_settlement,
  event_advancing,
  event_ticket_quota,
  ticket_report,
  event_step_done,
  tour_paper,
  marketing_atlas,
  marketing_item,
  marketing_action,
  release,
  release_track,
  release_product,
  release_product_track,
  release_contributor,
  release_work_share,
  app_setting,
  contact_list,
  contact_list_member,
  mail_link,
  follow_up,
  appointment,
  external_booking,
  calendar_subscription,
  calendar_subscription_cache,
  marketing_import_undo,
  mail_template,
  mail_rule,
  mail_rule_hit,
  employee,
  staff_grant,
  production,
  production_stage,
  production_act_check,
  production_task,
  production_budget_line,
  production_pass,
  production_shift,
  production_ticket_report
}
