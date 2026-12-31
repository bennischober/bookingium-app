import { injectable } from 'tsyringe'
import { and, eq, gte, inArray, isNotNull, isNull, like, ne, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { db } from '../db'
import { schema } from '../db/schema'
import { invoicePaidCents, invoicePaidOn } from './BankStatementRepository'

/** Statuses an invoice is on record with: issued, overdue or paid (not a draft) */
const ON_RECORD = ['issued', 'overdue', 'paid']

/** The year report's raw rows; amounts in cents */
@injectable()
export class ReportRepository {
  /** Shows of the year that are not cancelled, archived ones included (they took place) */
  showsOfYear(year: number) {
    return db
      .select({
        bandId: schema.deal_memo.band_id,
        bandName: schema.band.name,
        date: schema.deal_memo.date,
        status: schema.deal_memo.status,
        feeCents: schema.deal_memo.guarantee_cents
      })
      .from(schema.deal_memo)
      .leftJoin(schema.band, eq(schema.deal_memo.band_id, schema.band.id))
      .where(
        and(like(schema.deal_memo.date, `${year}-%`), ne(schema.deal_memo.status, 'cancelled'))
      )
      .all()
  }

  /**
   * Invoices issued in the year with their net and whether paid. A cancelled invoice and its
   * Stornorechnung add up to nothing and are both left out. The band is the linked event's; paidGrossCents is
   * what bank bookings paid of it (Kontoauszüge).
   */
  invoicesOfYear(year: number) {
    return db
      .select({
        id: schema.invoice.id,
        number: schema.invoice.invoice_number,
        recipient: schema.invoice_party_snapshot.legal_name,
        issueDate: schema.invoice.issue_date,
        dueDate: schema.invoice.due_date,
        paidGrossCents: invoicePaidCents,
        bandId: schema.deal_memo.band_id,
        bandName: schema.band.name,
        status: schema.invoice.status,
        currency: schema.invoice.currency,
        netCents: schema.invoice.subtotal_net_cents,
        grossCents: schema.invoice.total_gross_cents
      })
      .from(schema.invoice)
      .leftJoin(
        schema.invoice_party_snapshot,
        eq(schema.invoice_party_snapshot.id, schema.invoice.recipient_snapshot_id)
      )
      .leftJoin(schema.deal_memo, eq(schema.invoice.deal_memo_id, schema.deal_memo.id))
      .leftJoin(schema.band, eq(schema.deal_memo.band_id, schema.band.id))
      .where(
        and(
          like(schema.invoice.issue_date, `${year}-%`),
          eq(schema.invoice.kind, 'invoice'),
          inArray(schema.invoice.status, ON_RECORD)
        )
      )
      .all()
  }

  /** Every show with its band and tour, to place costs and invoices */
  financeShows() {
    const memo = schema.deal_memo
    return db
      .select({
        id: memo.id,
        name: memo.name,
        tour: memo.tour,
        bandId: memo.band_id,
        bandName: schema.band.name
      })
      .from(memo)
      .leftJoin(schema.band, eq(schema.band.id, memo.band_id))
      .all()
  }

  /** Every invoice on record (no cancelled ones, no Stornorechnungen) and how it was paid */
  financeInvoices() {
    const invoice = schema.invoice
    const snapshot = schema.invoice_party_snapshot
    return db
      .select({
        id: invoice.id,
        number: invoice.invoice_number,
        date: invoice.issue_date,
        dueDate: invoice.due_date,
        status: invoice.status,
        currency: invoice.currency,
        netCents: invoice.subtotal_net_cents,
        grossCents: invoice.total_gross_cents,
        paidCents: invoicePaidCents,
        paidOn: invoicePaidOn,
        // The company as it is called today, so a renamed customer stays one customer
        party: sql<string>`coalesce(${schema.company.name}, ${snapshot.legal_name}, '')`,
        eventId: invoice.deal_memo_id
      })
      .from(invoice)
      .leftJoin(snapshot, eq(snapshot.id, invoice.recipient_snapshot_id))
      .leftJoin(schema.company, eq(schema.company.id, snapshot.source_company_id))
      .where(and(eq(invoice.kind, 'invoice'), inArray(invoice.status, ON_RECORD)))
      .all()
  }

  /** Every receipt that is a cost of its own: a trip counts its receipts and report itself */
  financeReceipts() {
    const receipt = schema.receipt
    return db
      .select({
        id: receipt.id,
        date: receipt.receipt_date,
        party: sql<string>`coalesce(${schema.company.name}, ${receipt.supplier_name})`,
        reference: receipt.reference,
        eventId: receipt.deal_memo_id,
        tour: receipt.tour,
        expenseKind: receipt.expense_kind,
        cents: receipt.amount_cents,
        currency: receipt.currency
      })
      .from(receipt)
      .leftJoin(schema.company, eq(schema.company.id, receipt.supplier_company_id))
      .where(and(isNull(receipt.trip_id), eq(receipt.trip_report, false)))
      .all()
  }

  /** Confirmed shows still to come with a fee and no invoice; acts of own events are costs */
  uninvoicedShows(today: string) {
    const memo = schema.deal_memo
    return db
      .select({ date: memo.date, feeCents: sql<number>`${memo.guarantee_cents}` })
      .from(memo)
      .where(
        and(
          gte(memo.date, today),
          eq(memo.status, 'confirmed'),
          isNotNull(memo.guarantee_cents),
          isNull(memo.production_id),
          sql`NOT EXISTS (SELECT 1 FROM "invoice" "i" WHERE "i"."deal_memo_id" = "deal_memo"."id"
            AND "i"."status" IN ('issued', 'overdue', 'paid') AND "i"."kind" = 'invoice')`
        )
      )
      .all()
  }

  /** Receipts with a fee for the KSK, dated by their last bank booking, else by themselves */
  kskReceipts() {
    const receipt = schema.receipt
    const own = alias(schema.company, 'own_company')
    const supplier = alias(schema.company, 'supplier_company')
    return db
      .select({
        id: receipt.id,
        companyName: sql<string>`coalesce(${own.name}, '')`,
        artist: sql<string>`coalesce(${supplier.name}, ${receipt.supplier_name})`,
        date: sql<string | null>`coalesce((SELECT max("bt"."booking_date")
          FROM "payment_allocation" "pa"
          JOIN "bank_transaction" "bt" ON "bt"."id" = "pa"."transaction_id"
          WHERE "pa"."receipt_id" = "receipt"."id"), ${receipt.receipt_date})`,
        feeCents: sql<number>`${receipt.ksk_cents}`,
        reference: receipt.reference,
        dealMemoId: receipt.deal_memo_id
      })
      .from(receipt)
      .leftJoin(own, eq(own.id, receipt.company_id))
      .leftJoin(supplier, eq(supplier.id, receipt.supplier_company_id))
      .where(isNotNull(receipt.ksk_cents))
      .all()
  }

  /** The confirmed acts of our own events in the year: whose fee we owe, and to which company */
  kskActs(year: number) {
    const memo = schema.deal_memo
    const organizer = alias(schema.company, 'organizer')
    return db
      .select({
        dealMemoId: memo.id,
        // Without an organizer the default own company promotes
        companyName: sql<string>`coalesce(${organizer.name}, (SELECT "c"."name" FROM "company" "c"
          WHERE "c"."is_default_for_invoicing" = 1 LIMIT 1), '')`,
        bandName: schema.band.name,
        payee: schema.company.name,
        payeeForm: schema.company.legal_form,
        date: sql<string>`substr(${memo.date}, 1, 10)`,
        feeCents: memo.guarantee_cents
      })
      .from(memo)
      .innerJoin(schema.production, eq(schema.production.id, memo.production_id))
      .innerJoin(schema.band, eq(schema.band.id, memo.band_id))
      .innerJoin(schema.company, eq(schema.company.id, schema.band.company_id))
      .leftJoin(organizer, eq(organizer.id, schema.production.organizer_company_id))
      .where(and(like(memo.date, `${year}-%`), eq(memo.status, 'confirmed')))
      .all()
  }

  /** The years anything happened in, newest first */
  years(): number[] {
    const rows = db
      .select({ year: sql<string>`substr(${schema.deal_memo.date}, 1, 4)` })
      .from(schema.deal_memo)
      .union(
        db
          .select({ year: sql<string>`substr(${schema.invoice.issue_date}, 1, 4)` })
          .from(schema.invoice)
      )
      .union(
        db
          .select({ year: sql<string>`substr(${schema.receipt.receipt_date}, 1, 4)` })
          .from(schema.receipt)
      )
      .union(
        db.select({ year: sql<string>`substr(${schema.trip.end_at}, 1, 4)` }).from(schema.trip)
      )
      .all()
    return rows
      .map((row) => Number(row.year))
      .filter((year) => Number.isInteger(year) && year > 1900)
      .sort((a, b) => b - a)
  }
}
