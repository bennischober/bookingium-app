import { injectable } from 'tsyringe'
import { and, eq, inArray, isNotNull, like, ne, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { db } from '../db'
import { schema } from '../db/schema'
import { invoicePaidCents } from './BankStatementRepository'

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
      .all()
    return rows
      .map((row) => Number(row.year))
      .filter((year) => Number.isInteger(year) && year > 1900)
      .sort((a, b) => b - a)
  }
}
