// How a company pays (days late), and the year's artist fees for the KSK
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { container } from 'tsyringe'
import { db } from '../src/main/db/index'
import { schema } from '../src/main/db/schema'
import { paymentBehaviour } from '../src/main/payment/paymentBehaviour'
import { kskExempt, kskList, kskTotals } from '../src/main/report/kskList'
import { InvoiceRepository } from '../src/main/repositories/InvoiceRepository'
import { ReportService } from '../src/main/services/ReportService'
import { setupTestDb } from './helpers/setup'

setupTestDb()

const booking = (date: string, amount: number, target: object): void => {
  const row = db
    .insert(schema.bank_transaction)
    .values({
      account_iban: 'DE00',
      booking_date: date,
      amount_cents: amount,
      fingerprint: `${date}-${amount}`
    })
    .returning()
    .get()
  db.insert(schema.payment_allocation)
    .values({ transaction_id: row.id, amount_cents: Math.abs(amount), ...target } as never)
    .run()
}

describe('payment behaviour', () => {
  it('averages days late, counts early ones as on time and open ones as overdue', () => {
    expect(
      paymentBehaviour(
        [
          { dueDate: '2026-03-20', paidOn: '2026-04-09' },
          { dueDate: '2026-03-20', paidOn: '2026-03-10' },
          { dueDate: '2026-03-20', paidOn: null },
          { dueDate: '2026-12-20', paidOn: null },
          { dueDate: null, paidOn: '2026-03-10' }
        ],
        '2026-05-01'
      )
    ).toEqual({ paid: 2, late: 1, averageDaysLate: 10, overdue: 1 })
  })

  it('takes the bank booking day before the day it was marked paid', () => {
    const own = db.insert(schema.company).values({ name: 'Eigene GmbH' }).returning().get()
    const customer = db.insert(schema.company).values({ name: 'Kunde GmbH' }).returning().get()
    const invoice = (number: number, status: string): number => {
      const party = db
        .insert(schema.invoice_party_snapshot)
        .values({ kind: 'company', legal_name: 'Kunde GmbH', source_company_id: customer.id })
        .returning()
        .get()
      const id = db
        .insert(schema.invoice)
        .values({
          company_id: own.id,
          invoice_number: number,
          recipient_snapshot_id: party.id,
          due_date: '2026-03-01',
          status
        })
        .returning()
        .get().id
      if (status === 'paid')
        db.insert(schema.invoice_status_change)
          .values({ invoice_id: id, status, created_at: '2026-03-21' })
          .run()
      return id
    }
    const booked = invoice(1, 'paid')
    booking('2026-03-11', 100, { invoice_id: booked })
    invoice(2, 'paid')
    invoice(3, 'issued')
    invoice(4, 'draft')
    const dates = container.resolve(InvoiceRepository).paymentDates(customer.id)
    expect(dates.map((row) => row.paidOn).sort()).toEqual(['2026-03-11', '2026-03-21', null])
  })
})

describe('KSK list', () => {
  it('knows whom nothing is reported for', () => {
    expect(kskExempt('gmbh', 'Band')).toBe(true)
    expect(kskExempt('gbr', 'Kunst AG GbR')).toBe(false)
    expect(kskExempt('', 'Band UG (haftungsbeschränkt)')).toBe(true)
    expect(kskExempt('', 'Musterband GbR')).toBe(false)
    expect(kskExempt('', 'Erika Beispiel')).toBe(false)
  })

  it('counts an act once: by its receipt when there is one', () => {
    const act = {
      dealMemoId: 1,
      companyName: 'Eigene',
      bandName: 'Band',
      payee: 'Band GbR',
      payeeForm: '',
      date: '2026-08-01',
      feeCents: 1000
    }
    const receipt = {
      id: 9,
      companyName: 'Eigene',
      artist: 'Band GbR',
      date: '2027-01-05',
      feeCents: 900,
      reference: 'R-1',
      dealMemoId: 1
    }
    expect(kskList(2026, [receipt], [act])).toEqual([])
    const rows = kskList(2026, [], [act, { ...act, dealMemoId: 2, payee: 'Band GmbH' }])
    expect(rows.map((row) => row.exempt)).toEqual([false, true])
    expect(kskTotals(rows)).toEqual([{ companyName: 'Eigene', feeCents: 1000 }])
  })

  it('reads receipts by payment day and the acts of own events only', () => {
    const company = db
      .insert(schema.company)
      .values({ name: 'Festival GmbH', is_default_for_invoicing: true })
      .returning()
      .get()
    const payee = db.insert(schema.company).values({ name: 'Act GbR' }).returning().get()
    const band = db
      .insert(schema.band)
      .values({ name: 'Act', company_id: payee.id })
      .returning()
      .get()
    const production = db
      .insert(schema.production)
      .values({ name: 'Fest', start_date: '2031-07-01', end_date: '2031-07-01' })
      .returning()
      .get()
    const show = (production_id: number | null, status: string) =>
      db
        .insert(schema.deal_memo)
        .values({
          name: 'Show',
          band_id: band.id,
          date: '2031-07-01',
          status,
          guarantee_cents: 50000,
          production_id
        })
        .run()
    show(production.id, 'confirmed')
    show(production.id, 'pending')
    show(null, 'confirmed')
    const receipt = db
      .insert(schema.receipt)
      .values({
        company_id: company.id,
        receipt_date: '2030-12-20',
        supplier_name: 'Fotografin Beispiel',
        file_name: 'a.pdf',
        file_path: 'a',
        file_size: 1,
        amount_cents: 11900,
        ksk_cents: 10000
      })
      .returning()
      .get()
    booking('2031-01-10', -11900, { receipt_id: receipt.id })

    const report = container.resolve(ReportService)
    expect(report.ksk(2030).rows).toEqual([])
    expect(report.ksk(2031)).toMatchObject({
      rows: [
        { artist: 'Fotografin Beispiel', date: '2031-01-10', feeCents: 10000 },
        { artist: 'Act', detail: 'Act GbR', companyName: 'Festival GmbH', feeCents: 50000 }
      ],
      totals: [{ companyName: 'Festival GmbH', feeCents: 60000 }]
    })
  })
})
