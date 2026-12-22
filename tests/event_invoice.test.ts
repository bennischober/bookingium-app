// Invoices made from what the app knows of a show: prepayments, the rest of the fee, the settlement
import 'reflect-metadata'
import { describe, it, expect, beforeAll } from 'vitest'
import { container } from 'tsyringe'
import { eq } from 'drizzle-orm'
import { db } from '../src/main/db/index'
import { schema } from '../src/main/db/schema'
import { CompanyService } from '../src/main/services/CompanyService'
import { DealMemoService } from '../src/main/services/DealMemoService'
import { InvoiceService } from '../src/main/services/InvoiceService'
import { eventInvoiceOffers, type EventInvoiceFacts } from '../src/main/invoice/eventInvoice'
import { EMPTY_SETTLEMENT } from '../src/main/settlement/settlement'
import { setupTestDb } from './helpers/setup'

setupTestDb()

const facts = (values: Partial<EventInvoiceFacts> = {}): EventInvoiceFacts => ({
  show: 'Halle am 13.11.2026',
  guaranteeCents: 300000,
  guaranteeVatRate: 7,
  issuerVatRate: 19,
  deposits: [],
  invoices: [],
  settlement: null,
  ...values
})
const deposit = (id: number, amountCents: number, values = {}) => ({
  id,
  position: id,
  amountCents,
  dueDate: null,
  paidAt: null,
  invoiceId: null,
  ...values
})
const invoice = (id: number, netCents: number) => ({
  id,
  netCents,
  grossCents: Math.round(netCents * 1.07),
  currency: 'EUR'
})
const short = (values: Partial<EventInvoiceFacts>) =>
  eventInvoiceOffers(facts(values)).map((offer) => [
    offer.source,
    offer.depositId,
    offer.netCents,
    offer.lines[0].vatRate
  ])

describe('what of a show can be billed', () => {
  it('offers the fee and the open prepayments, then the rest', () => {
    const deposits = [deposit(1, 100000), deposit(2, 50000)]
    expect(short({ deposits })).toEqual([
      ['fee', null, 300000, 7],
      ['deposit', 1, 100000, 7],
      ['deposit', 2, 50000, 7]
    ])
    const billed = [deposit(1, 100000, { invoiceId: 9 }), deposit(2, 50000)]
    expect(short({ deposits: billed, invoices: [invoice(9, 100000)] })).toEqual([
      ['fee', null, 200000, 7],
      ['deposit', 2, 50000, 7]
    ])
    // Billed by hand (same amount) or paid without an invoice in the app
    expect(short({ deposits, invoices: [invoice(9, 100000)] })[0]).toEqual(['fee', null, 200000, 7])
    expect(short({ deposits: [deposit(1, 100000, { paidAt: '2026-11-01' })] })).toEqual([
      ['fee', null, 200000, 7]
    ])
    // All billed
    expect(short({ invoices: [invoice(9, 300000)], deposits })).toEqual([])
  })

  it('never puts VAT on a small business invoice, and takes the own rate without an agreed one', () => {
    expect(short({ issuerVatRate: 0 })[0][3]).toBe(0)
    expect(short({ guaranteeVatRate: null })[0][3]).toBe(19)
  })

  it('bills the settlement instead of the fee, less what was paid in advance', () => {
    const settlement = {
      ...EMPTY_SETTLEMENT,
      guaranteeCents: 400000,
      gageVatRate: 7,
      costs: [{ label: 'Hotel', netCents: 20000 }]
    }
    const [offer] = eventInvoiceOffers(facts({ settlement }))
    expect(offer).toMatchObject({ source: 'settlement', netCents: 420000 })
    expect(offer.lines.map((line) => line.netCents)).toEqual([400000, 20000])

    const paid = facts({ settlement, deposits: [deposit(1, 100000, { paidAt: '2026-11-01' })] })
    expect(eventInvoiceOffers(paid)[0].netCents).toBe(320000)
    // The settlement's own advance counts once
    settlement.advances = { ...settlement.advances, gageCents: 100000 }
    expect(eventInvoiceOffers(paid)[0].netCents).toBe(320000)
    expect(eventInvoiceOffers(facts({ settlement, invoices: [invoice(9, 5000)] }))).toEqual([])
  })
})

describe('invoice from an event', () => {
  const invoices = container.resolve(InvoiceService)
  const events = container.resolve(DealMemoService)
  let ownId: number
  beforeAll(async () => {
    ownId = (
      await container
        .resolve(CompanyService)
        .createCompany({ name: 'Eigene Agentur', isDefaultForInvoicing: true })
    ).id
  })

  it('bills a prepayment to the promoter and marks it paid with its invoice', async () => {
    const promoter = await container
      .resolve(CompanyService)
      .createCompany({ name: 'Veranstalter GmbH' })
    const band = db
      .insert(schema.band)
      .values({ name: 'Vorkasse Band', company_id: ownId })
      .returning()
      .get()
    const eventId = db
      .insert(schema.deal_memo)
      .values({
        name: 'Vorkasse Show',
        band_id: band.id,
        date: '2026-11-13',
        lopro_company_id: promoter.id,
        guarantee_cents: 300000,
        guarantee_vat_rate: 19
      })
      .returning()
      .get().id
    await events.updateDealMemo({
      id: eventId,
      deposits: [{ amount: 1000, dueDate: '2026-11-01' }]
    })
    const [, offer] = invoices.eventInvoiceOffers(eventId)
    const draft = invoices.createFromEvent({
      eventId,
      source: 'deposit',
      depositId: offer.depositId
    })
    expect(draft).toMatchObject({
      status: 'draft',
      company_id: ownId,
      due_date: '2026-11-01',
      total_gross_cents: 119000
    })
    expect(draft.recipientSnapshot?.source_company_id).toBe(promoter.id)
    expect(() =>
      invoices.createFromEvent({ eventId, source: 'deposit', depositId: offer.depositId })
    ).toThrow(/schon berechnet/)

    // Saving the event keeps the link
    const stored = () =>
      db
        .select()
        .from(schema.deal_memo_deposit)
        .where(eq(schema.deal_memo_deposit.deal_memo_id, eventId))
        .get()!
    await events.updateDealMemo({
      id: eventId,
      deposits: [{ amount: 1000, dueDate: '2026-11-02', invoiceId: draft.id }]
    })
    expect(stored().invoice_id).toBe(draft.id)

    await invoices.setInvoiceStatus(draft.id, 'issued')
    expect(stored().paid_at).toBeNull()
    await invoices.setInvoiceStatus(draft.id, 'paid')
    expect(stored().paid_at).not.toBeNull()
    await invoices.setInvoiceStatus(draft.id, 'issued')
    expect(stored().paid_at).toBeNull()

    expect(invoices.eventInvoiceOffers(eventId)).toMatchObject([
      { source: 'fee', netCents: 200000 }
    ])
    const rest = invoices.createFromEvent({ eventId, source: 'fee', depositId: null })
    expect(rest).toMatchObject({ total_gross_cents: 238000, period_start_date: '2026-11-13' })
    // A deleted draft frees its amount again
    await invoices.deleteInvoice(rest.id)
    expect(invoices.eventInvoiceOffers(eventId)).toHaveLength(1)
  })
})
