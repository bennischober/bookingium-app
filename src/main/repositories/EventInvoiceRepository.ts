import { inject, injectable } from 'tsyringe'
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { db } from '../db'
import { schema } from '../db/schema'
import { fromCents } from '../einvoice/amounts'
import { eventInvoiceOffers, type EventInvoiceOffer } from '../invoice/eventInvoice'
import { SettlementInputSchema } from '../api/schemas/settlement.schema'
import { InvoiceRepository } from './InvoiceRepository'
import { resolveInvoiceCompanyId } from './invoice/partySnapshots'
import { companyVatRate } from './invoice/queries'
import type { Tx } from './tx'

/** Invoices made from what the app knows of a show: its prepayments, fee and settlement */
@injectable()
export class EventInvoiceRepository {
  constructor(@inject(InvoiceRepository) private invoices: InvoiceRepository) {}

  offers(eventId: number): EventInvoiceOffer[] {
    return db.transaction((tx) => this.offersTx(tx, eventId).offers)
  }

  /** A draft over the offer; a prepayment is linked to it, so its payment is seen */
  create(eventId: number, source: EventInvoiceOffer['source'], depositId: number | null) {
    return db.transaction((tx) => {
      const { offers, event, companyId } = this.offersTx(tx, eventId)
      const offer = offers.find((row) => row.source === source && row.depositId === depositId)
      if (!offer) throw new Error('Dieser Betrag ist schon berechnet oder hat sich geändert')
      const invoice = this.invoices.createTx(tx, {
        dealMemoId: eventId,
        companyId,
        ...(event.lopro_company_id
          ? { recipientKind: 'company', recipientCompanyId: event.lopro_company_id }
          : event.lopro_person_id
            ? { recipientKind: 'person', recipientPersonId: event.lopro_person_id }
            : {}),
        // A prepayment is billed before the show, the rest for its day
        ...(source === 'deposit'
          ? { dueDate: offer.dueDate }
          : { periodStartDate: event.date, periodEndDate: event.date }),
        status: 'draft',
        currency: offer.currency,
        lineItems: offer.lines.map((line) => ({
          description: line.description,
          quantity: 1,
          unit: 'service',
          unitPriceNet: fromCents(line.netCents),
          taxRate: line.vatRate,
          taxCode: line.vatRate > 0 ? 'standard' : 'exempt'
        })),
        totalAmount: 0,
        paymentTerms: '',
        reverseChargeNote: '',
        buyerReference: '',
        xrechnung: false,
        notes: ''
      })
      if (offer.depositId !== null) {
        tx.update(schema.deal_memo_deposit)
          .set({ invoice_id: invoice.id })
          .where(eq(schema.deal_memo_deposit.id, offer.depositId))
          .run()
      }
      return invoice
    })
  }

  private offersTx(tx: Tx, eventId: number) {
    const row = tx
      .select({
        event: schema.deal_memo,
        venueName: schema.venue.name,
        city: schema.address.city
      })
      .from(schema.deal_memo)
      .leftJoin(schema.venue, eq(schema.venue.id, schema.deal_memo.venue_id))
      .leftJoin(schema.address, eq(schema.address.id, schema.venue.address_id))
      .where(eq(schema.deal_memo.id, eventId))
      .get()
    if (!row) throw new Error('Event nicht gefunden')
    const { event } = row
    const deposits = tx
      .select()
      .from(schema.deal_memo_deposit)
      .where(eq(schema.deal_memo_deposit.deal_memo_id, eventId))
      .orderBy(asc(schema.deal_memo_deposit.position))
      .all()
    const settlement = tx
      .select()
      .from(schema.event_settlement)
      .where(eq(schema.event_settlement.deal_memo_id, eventId))
      .get()
    const parsed = settlement ? SettlementInputSchema.safeParse(JSON.parse(settlement.data)) : null
    const invoices = tx
      .select({
        id: schema.invoice.id,
        netCents: schema.invoice.subtotal_net_cents,
        grossCents: schema.invoice.total_gross_cents,
        currency: schema.invoice.currency
      })
      .from(schema.invoice)
      .where(
        and(
          eq(schema.invoice.deal_memo_id, eventId),
          eq(schema.invoice.kind, 'invoice'),
          ne(schema.invoice.status, 'cancelled'),
          sql`${schema.invoice.id} IS NOT ${settlement?.fee_invoice_id ?? null}`
        )
      )
      .orderBy(asc(schema.invoice.id))
      .all()
    const companyId = resolveInvoiceCompanyId(tx, { dealMemoId: eventId })
    const [year, month, day] = event.date.slice(0, 10).split('-')
    const place = [row.venueName, row.city].filter(Boolean).join(', ')
    const offers = eventInvoiceOffers({
      show: `${place ? `${place} ` : ''}am ${day}.${month}.${year}`,
      guaranteeCents: event.guarantee_cents,
      guaranteeVatRate: event.guarantee_vat_rate,
      issuerVatRate: companyVatRate(tx, companyId),
      deposits: deposits.map((deposit) => ({
        id: deposit.id,
        position: deposit.position,
        amountCents: deposit.amount_cents,
        dueDate: deposit.due_date,
        paidAt: deposit.paid_at,
        invoiceId: deposit.invoice_id
      })),
      invoices,
      settlement: parsed?.success ? parsed.data : null
    })
    return { offers, event, companyId }
  }
}
