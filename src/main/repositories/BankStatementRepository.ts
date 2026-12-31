import { and, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm'
import { injectable } from 'tsyringe'
import { db } from '../db'
import { schema } from '../db/schema'
import { listPage } from './listQuery'
import type { BankTransactionListInput } from '../api/schemas/bank_statement.schema'

// Imported bank bookings (Kontoauszüge) and the invoices and receipts they pay

type TransactionInsert = typeof schema.bank_transaction.$inferInsert
export type TransactionRow = typeof schema.bank_transaction.$inferSelect & { assignedCents: number }

const tx = schema.bank_transaction
const allocation = schema.payment_allocation
const invoice = schema.invoice
const receipt = schema.receipt
const snapshot = schema.invoice_party_snapshot

// Names written out: in a select from one table drizzle drops the table of a column, and a bare
// "id" would be the allocation's own
const assigned = sql<number>`coalesce((SELECT sum("pa"."amount_cents") FROM "payment_allocation" "pa"
  WHERE "pa"."transaction_id" = "bank_transaction"."id"), 0)`

/** What has been paid of an invoice, from the bank bookings assigned to it (cents) */
export const invoicePaidCents = sql<number>`coalesce((SELECT sum("pa"."amount_cents")
  FROM "payment_allocation" "pa" WHERE "pa"."invoice_id" = "invoice"."id"), 0)`

/** The day a paid invoice was paid: its last bank booking, else when it was marked paid */
export const invoicePaidOn = sql<string | null>`CASE WHEN "invoice"."status" = 'paid' THEN coalesce(
  (SELECT max("bt"."booking_date") FROM "payment_allocation" "pa"
    JOIN "bank_transaction" "bt" ON "bt"."id" = "pa"."transaction_id"
    WHERE "pa"."invoice_id" = "invoice"."id"),
  (SELECT max(date("sc"."created_at", 'localtime')) FROM "invoice_status_change" "sc"
    WHERE "sc"."invoice_id" = "invoice"."id" AND "sc"."status" = 'paid')) END`

/** What has been paid of a receipt (cents) */
export const receiptPaidCents = sql<number>`coalesce((SELECT sum("pa"."amount_cents")
  FROM "payment_allocation" "pa" WHERE "pa"."receipt_id" = "receipt"."id"), 0)`

const supplierName = sql<string>`coalesce((SELECT "c"."name" FROM "company" "c"
  WHERE "c"."id" = ${receipt.supplier_company_id}), ${receipt.supplier_name})`

export type OpenItemRow = {
  kind: 'invoice' | 'receipt'
  id: number
  reference: string
  partyName: string
  partyIban: string
  currency: string
  openCents: number
  /** An invoice marked paid by hand, with no booking for it yet */
  settled: boolean
}

@injectable()
export class BankStatementRepository {
  /** Stores the bookings not stored before (by fingerprint); returns the new ones */
  insertTransactions(rows: TransactionInsert[]): TransactionRow[] {
    if (rows.length === 0) return []
    return db.transaction((t) =>
      rows.flatMap((row) =>
        t
          .insert(tx)
          .values(row)
          .onConflictDoNothing()
          .returning()
          .all()
          .map((stored) => ({ ...stored, assignedCents: 0 }))
      )
    )
  }

  /** The stored bookings from one day to another (both included) */
  between(from: string, to: string) {
    return db
      .select()
      .from(tx)
      .where(and(gte(tx.booking_date, from), lte(tx.booking_date, to)))
      .orderBy(tx.id)
      .all()
  }

  getById(id: number): TransactionRow | undefined {
    return db
      .select({ row: tx, assignedCents: assigned })
      .from(tx)
      .where(eq(tx.id, id))
      .all()
      .map(({ row, assignedCents }) => ({ ...row, assignedCents }))[0]
  }

  list(input: BankTransactionListInput): {
    items: TransactionRow[]
    total: number
    page: number
    pageSize: number
  } {
    const { page, pageSize, offset } = listPage(input)
    const conditions: SQL[] = []
    if (input.filter === 'open') {
      conditions.push(sql`${tx.ignored} = 0 AND ${assigned} < abs(${tx.amount_cents})`)
    }
    if (input.month) conditions.push(sql`substr(${tx.booking_date}, 1, 7) = ${input.month}`)
    const search = input.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        sql`(${tx.counterparty_name} LIKE ${pattern} OR ${tx.purpose} LIKE ${pattern} OR ${tx.counterparty_iban} LIKE ${pattern})`
      )
    }
    const where = conditions.length > 0 ? and(...conditions) : undefined
    const total =
      db
        .select({ count: sql<number>`count(*)` })
        .from(tx)
        .where(where)
        .get()?.count ?? 0
    const items = db
      .select({ row: tx, assignedCents: assigned })
      .from(tx)
      .where(where)
      .orderBy(sql`${tx.booking_date} DESC`, sql`${tx.id} DESC`)
      .limit(pageSize)
      .offset(offset)
      .all()
      .map(({ row, assignedCents }) => ({ ...row, assignedCents }))
    return { items, total, page, pageSize }
  }

  /** `auto`: set by the import, so looked at again (recheckHidden); by hand it stays */
  setIgnored(id: number, ignored: boolean, auto = false): void {
    db.update(tx)
      .set({ ignored, auto_ignored: ignored && auto })
      .where(eq(tx.id, id))
      .run()
  }

  /** The bookings the import ignored for fitting nothing, still not assigned */
  autoIgnored(): TransactionRow[] {
    return db
      .select({ row: tx, assignedCents: assigned })
      .from(tx)
      .where(sql`${tx.auto_ignored} = 1 AND ${tx.ignored} = 1 AND ${assigned} = 0`)
      .all()
      .map(({ row, assignedCents }) => ({ ...row, assignedCents }))
  }

  /** The allocations of some bookings, with what they pay */
  allocationsOf(transactionIds: number[]) {
    if (transactionIds.length === 0) return []
    return db
      .select({
        id: allocation.id,
        transactionId: allocation.transaction_id,
        invoiceId: allocation.invoice_id,
        receiptId: allocation.receipt_id,
        amountCents: allocation.amount_cents,
        invoiceNumber: invoice.invoice_number,
        recipientName: snapshot.legal_name,
        receiptReference: receipt.reference,
        supplierName
      })
      .from(allocation)
      .leftJoin(invoice, eq(invoice.id, allocation.invoice_id))
      .leftJoin(snapshot, eq(snapshot.id, invoice.recipient_snapshot_id))
      .leftJoin(receipt, eq(receipt.id, allocation.receipt_id))
      .where(inArray(allocation.transaction_id, transactionIds))
      .orderBy(allocation.id)
      .all()
  }

  getAllocation(id: number) {
    return db.select().from(allocation).where(eq(allocation.id, id)).get()
  }

  addAllocation(values: typeof allocation.$inferInsert): void {
    db.insert(allocation).values(values).run()
  }

  deleteAllocation(id: number): void {
    db.delete(allocation).where(eq(allocation.id, id)).run()
  }

  /**
   * What can still be paid: issued or overdue invoices (not Stornorechnungen) and receipts with
   * an amount, each with what is still open
   */
  openItems(withPaid = false): OpenItemRow[] {
    const invoices = db
      .select({
        id: invoice.id,
        number: invoice.invoice_number,
        partyName: snapshot.legal_name,
        partyIban: snapshot.iban,
        status: invoice.status,
        currency: invoice.currency,
        openCents: sql<number>`${invoice.total_gross_cents} - ${invoicePaidCents}`
      })
      .from(invoice)
      .leftJoin(snapshot, eq(snapshot.id, invoice.recipient_snapshot_id))
      .where(
        and(
          eq(invoice.kind, 'invoice'),
          inArray(invoice.status, withPaid ? ['issued', 'overdue', 'paid'] : ['issued', 'overdue']),
          sql`${invoice.total_gross_cents} - ${invoicePaidCents} > 0`
        )
      )
      .all()
    const receipts = db
      .select({
        id: receipt.id,
        reference: receipt.reference,
        partyName: supplierName,
        currency: receipt.currency,
        openCents: sql<number>`abs(${receipt.amount_cents}) - ${receiptPaidCents}`
      })
      .from(receipt)
      .where(
        and(
          sql`${receipt.amount_cents} IS NOT NULL`,
          sql`${receipt.trip_report} = 0`,
          sql`abs(${receipt.amount_cents}) - ${receiptPaidCents} > 0`
        )
      )
      .all()
    return [
      ...invoices.map((row) => ({
        kind: 'invoice' as const,
        id: row.id,
        reference: row.number === null ? '' : String(row.number),
        partyName: row.partyName ?? '',
        partyIban: row.partyIban ?? '',
        currency: row.currency,
        openCents: row.openCents,
        settled: row.status === 'paid'
      })),
      ...receipts.map((row) => ({
        kind: 'receipt' as const,
        id: row.id,
        reference: row.reference,
        partyName: row.partyName,
        partyIban: '',
        currency: row.currency,
        openCents: row.openCents,
        settled: false
      }))
    ]
  }

  /** An invoice's status, gross total and what is paid of it; undefined when missing */
  invoicePayment(id: number) {
    return db
      .select({
        status: invoice.status,
        kind: invoice.kind,
        currency: invoice.currency,
        totalCents: invoice.total_gross_cents,
        paidCents: invoicePaidCents
      })
      .from(invoice)
      .where(eq(invoice.id, id))
      .get()
  }

  receiptPayment(id: number) {
    return db
      .select({
        amountCents: receipt.amount_cents,
        currency: receipt.currency,
        paidCents: receiptPaidCents
      })
      .from(receipt)
      .where(eq(receipt.id, id))
      .get()
  }
}
