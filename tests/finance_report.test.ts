// Income and expenses in the Auswertung: sums, filters, last year, hints, budgets and outlook.
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { container } from 'tsyringe'
import { db } from '../src/main/db/index'
import { schema } from '../src/main/db/schema'
import { FinanceInput } from '../src/main/api/schemas/finance.schema'
import { FinanceService } from '../src/main/services/FinanceService'
import { ReceiptService } from '../src/main/services/ReceiptService'
import {
  financeReport,
  monthsBetween,
  recurringCosts,
  shiftMonth,
  type FinanceEntry
} from '../src/main/report/finance'
import { setupTestDb } from './helpers/setup'

setupTestDb()

let nextId = 1
const entry = (values: Partial<FinanceEntry>): FinanceEntry => ({
  source: 'receipt',
  id: nextId++,
  date: '2026-03-10',
  party: 'Muster GmbH',
  reference: '',
  eventId: null,
  target: '',
  bandId: null,
  bandName: '',
  expenseKind: 'software',
  cents: 1000,
  customers: [],
  dueDate: null,
  paidOn: null,
  openCents: 0,
  ...values
})
const invoice = (values: Partial<FinanceEntry>) =>
  entry({ source: 'invoice', expenseKind: '', customers: [values.party ?? ''], ...values })
const YEAR = { from: '2026-01', to: '2026-12' }
const report = (
  entries: FinanceEntry[],
  input: FinanceInput = YEAR,
  today = '2027-06-01',
  budgets = {}
) => financeReport(entries, input, budgets, [], today)

describe('months', () => {
  it('cross the year', () => {
    expect(shiftMonth('2026-11', 2)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(monthsBetween('2026-11', '2027-02')).toHaveLength(4)
  })
})

describe('finance report', () => {
  it('compares a running period with the same part of last year, a past one with all of it', () => {
    const entries = [
      entry({ date: '2026-05-02', cents: 500 }),
      entry({ date: '2025-05-20', cents: 300 }),
      entry({ date: '2025-11-20', cents: 900 })
    ]
    const running = report(entries, YEAR, '2026-05-20')
    expect(running).toMatchObject({
      expenseCents: 500,
      previous: { running: true, until: '2025-05-20', expenseCents: 300 }
    })
    expect(report(entries).previous).toMatchObject({ running: false, expenseCents: 1200 })
  })

  it('shows only costs once a supplier or kind is chosen, and those without a kind', () => {
    const entries = [
      invoice({ party: 'Club Beispiel', cents: 9000 }),
      entry({ cents: 1000 }),
      entry({ cents: 200, expenseKind: '', party: 'Kiosk' })
    ]
    expect(report(entries, { ...YEAR, supplier: 'Kiosk' })).toMatchObject({
      incomeCents: 0,
      expenseCents: 200
    })
    expect(report(entries, { ...YEAR, expenseKind: '' }).expenseCents).toBe(200)
    expect(report(entries, { ...YEAR, customer: 'Club Beispiel' })).toMatchObject({
      incomeCents: 9000,
      expenseCents: 0
    })
  })

  it('counts amounts and dates that are missing instead of guessing them', () => {
    const { missing, expenseCents } = report([
      entry({ cents: null }),
      entry({ date: null, cents: 700 }),
      entry({ cents: 100, target: 'Show' })
    ])
    expect(expenseCents).toBe(100)
    expect(missing).toEqual({ amount: 1, date: 1, kind: 0, target: 1 })
  })

  it('takes a budget times the months that passed, and none in a filtered view', () => {
    const entries = [entry({ date: '2026-01-05', cents: 25000 })]
    const budgets = { software: 10000 }
    const running = report(entries, YEAR, '2026-02-10', budgets)
    expect(running.kinds[0].budgetCents).toBe(20000)
    expect(running.hints).toContainEqual({
      type: 'budget',
      kind: 'software',
      cents: 25000,
      limitCents: 20000
    })
    expect(report(entries, YEAR, '2027-02-10', budgets).kinds[0].budgetCents).toBe(120000)
    const filtered = report(entries, { ...YEAR, supplier: 'Muster GmbH' }, '2026-02-10', budgets)
    expect(filtered.kinds[0].budgetCents).toBeNull()
  })

  it('finds recurring costs and a risen price, not varying or ended ones', () => {
    const monthly = (party: string, amounts: number[], first = 1) =>
      amounts.map((cents, index) =>
        entry({ party, cents, date: `2026-${String(first + index).padStart(2, '0')}-15` })
      )
    const entries = [
      ...monthly('Abo Beispiel', [1000, 1000, 1000, 1200], 6),
      ...monthly('Bahn Beispiel', [2000, 9000, 4000], 7),
      ...monthly('Altes Abo', [500, 500, 500], 1)
    ]
    expect(recurringCosts(entries, '2026-10-01')).toMatchObject([
      { name: 'Abo Beispiel', count: 4, totalCents: 4200, perMonthCents: 1050 }
    ])
    expect(report(entries, YEAR, '2026-10-01').hints).toContainEqual({
      type: 'risen',
      name: 'Abo Beispiel',
      fromCents: 1000,
      toCents: 1200
    })
  })

  it('names late payers and expects overdue money this month', () => {
    const late = { party: 'Club Beispiel', dueDate: '2026-03-20', cents: 1000 }
    const result = financeReport(
      [
        invoice({ ...late, paidOn: '2026-04-09' }),
        invoice({ ...late, paidOn: '2026-03-30' }),
        invoice({ ...late, openCents: 1190 }),
        invoice({ party: 'Pünktlich GmbH', dueDate: '2026-07-01', openCents: 500 })
      ],
      YEAR,
      {},
      [
        { date: '2026-06-20', feeCents: 80000 },
        { date: '2026-05-01', feeCents: 1 }
      ],
      '2026-05-10'
    )
    expect(result.hints).toEqual([
      { type: 'latePayer', name: 'Club Beispiel', averageDaysLate: 15, overdue: 1 }
    ])
    expect(result.outlook).toEqual([
      { month: '2026-05', dueCents: 1190, uninvoicedCents: 0, recurringCents: 0 },
      { month: '2026-06', dueCents: 0, uninvoicedCents: 80000, recurringCents: 0 },
      { month: '2026-07', dueCents: 500, uninvoicedCents: 0, recurringCents: 0 }
    ])
  })
})

describe('finance service', () => {
  it('places costs with their band, counts a trip once and names a show with a loss', () => {
    const service = container.resolve(FinanceService)
    const company = db.insert(schema.company).values({ name: 'Eigene GbR' }).returning().get()
    const customer = db.insert(schema.company).values({ name: 'Club Neu' }).returning().get()
    const band = (name: string) =>
      db.insert(schema.band).values({ name, company_id: company.id }).returning().get().id
    const a = band('Band A')
    const b = band('Band B')
    const show = (name: string, bandId: number, tour: string, fee: number) =>
      db
        .insert(schema.deal_memo)
        .values({
          name,
          band_id: bandId,
          tour,
          date: '2026-04-01',
          status: 'confirmed',
          guarantee_cents: fee
        })
        .returning()
        .get().id
    const small = show('Kleine Show', a, 'Solo', 10000)
    show('Show B', b, 'Zusammen', 50000)
    show('Show A2', a, 'Zusammen', 50000)
    // Called differently on the invoice than today
    const snapshot = db
      .insert(schema.invoice_party_snapshot)
      .values({ kind: 'company', legal_name: 'Club Alt', source_company_id: customer.id })
      .returning()
      .get()
    const addInvoice = (values: object) =>
      db
        .insert(schema.invoice)
        .values({
          company_id: company.id,
          recipient_snapshot_id: snapshot.id,
          deal_memo_id: small,
          status: 'issued',
          issue_date: '2026-04-02',
          subtotal_net_cents: 10000,
          total_gross_cents: 11900,
          ...values
        })
        .run()
    addInvoice({})
    addInvoice({ status: 'draft' })
    addInvoice({ status: 'cancelled' })
    addInvoice({ currency: 'CHF' })
    const trip = db
      .insert(schema.trip)
      .values({
        traveller_name: 'Erika Beispiel',
        start_at: '2026-04-01T08:00',
        end_at: '2026-04-01T18:00',
        tour: 'Solo'
      })
      .returning()
      .get()
    const receipt = (values: object) =>
      db
        .insert(schema.receipt)
        .values({
          file_name: 'a.pdf',
          file_path: 'a',
          file_size: 1,
          receipt_date: '2026-04-03',
          supplier_name: 'Technik Beispiel',
          ...values
        })
        .run()
    receipt({ amount_cents: 30000, deal_memo_id: small, expense_kind: 'equipment' })
    receipt({ amount_cents: 4000, tour: 'Zusammen' })
    receipt({ amount_cents: 2000, trip_id: trip.id })
    receipt({ amount_cents: 9999, trip_id: trip.id, trip_report: true })

    const all = service.report(YEAR, '2027-01-10')
    const tripCents = all.entries.find((row) => row.source === 'trip')!.cents!
    expect(tripCents).toBeGreaterThanOrEqual(2000)
    expect(all).toMatchObject({
      incomeCents: 10000,
      expenseCents: 34000 + tripCents,
      missing: { amount: 1, kind: 1 },
      // The tour's own result holds its show's costs as well
      losses: [
        { eventId: null, name: 'Solo' },
        { eventId: small, name: 'Kleine Show', resultCents: -20000 }
      ]
    })
    // The tour with two bands belongs to neither
    expect(all.bands.map((row) => [row.bandName, row.expenseCents])).toEqual([
      ['Band A', 30000 + tripCents],
      ['', 4000]
    ])
    expect(all.customers.map((row) => row.name)).toEqual(['Club Neu'])
    // A customer brings along the costs of the shows it was invoiced for
    expect(service.report({ ...YEAR, customer: 'Club Neu' }, '2027-01-10').expenseCents).toBe(30000)

    const table = service.table({ ...YEAR, supplier: 'Technik Beispiel', expenseKind: 'equipment' })
    expect(table.rows).toHaveLength(1)
    expect(table.rows[0][8]).toBe(-300)
  })

  it('keeps budgets', () => {
    const service = container.resolve(FinanceService)
    expect(service.budgets()).toEqual({})
    service.setBudgets({ travel: 50000 })
    expect(service.budgets()).toEqual({ travel: 50000 })
  })

  it('suggests what the supplier was paid for last time', () => {
    const receipts = container.resolve(ReceiptService)
    expect(receipts.suggestKind(null, 'technik beispiel')).toBe('equipment')
    expect(receipts.suggestKind(null, 'Unbekannt')).toBe('')
    expect(receipts.suggestKind(null, '')).toBe('')
  })
})

describe('finance input', () => {
  it('refuses a period that ends before it starts', () => {
    expect(FinanceInput.safeParse({ from: '2026-05', to: '2026-04' }).success).toBe(false)
    expect(FinanceInput.safeParse({ from: '2026-13', to: '2026-14' }).success).toBe(false)
  })
})
