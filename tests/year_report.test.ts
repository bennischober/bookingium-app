// The Auswertung: shows, fees and invoiced amounts of a year per band and month.
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { container } from 'tsyringe'
import { db } from '../src/main/db/index'
import { schema } from '../src/main/db/schema'
import { ReportService } from '../src/main/services/ReportService'
import { yearReport } from '../src/main/report/yearReport'
import { setupTestDb } from './helpers/setup'

setupTestDb()

describe('year report', () => {
  it('sums shows, fees and invoices per band; cancelled shows and drafts stay out', () => {
    const company = db.insert(schema.company).values({ name: 'Report Firma' }).returning().get()
    const band = (name: string) =>
      db.insert(schema.band).values({ name, company_id: company.id }).returning().get().id
    const a = band('Report Band A')
    const b = band('Report Band B')
    const show = (bandId: number, date: string, status: string, fee: number | null) =>
      db
        .insert(schema.deal_memo)
        .values({ name: 'Show', band_id: bandId, date, status, guarantee_cents: fee })
        .returning()
        .get().id
    const a1 = show(a, '2031-03-10', 'confirmed', 200000)
    show(a, '2031-03-20', 'pending', 150000)
    show(a, '2031-05-01', 'cancelled', 999900)
    show(b, '2031-12-31', 'confirmed', 50000)
    show(b, '2030-12-31', 'confirmed', 70000)
    const invoice = (dealMemoId: number | null, status: string, net: number, currency = 'EUR') =>
      db
        .insert(schema.invoice)
        .values({
          company_id: company.id,
          deal_memo_id: dealMemoId,
          status,
          issue_date: '2031-04-01',
          subtotal_net_cents: net,
          currency
        })
        .run()
    invoice(a1, 'paid', 200000)
    invoice(a1, 'draft', 777700)
    invoice(null, 'issued', 30000)
    invoice(null, 'issued', 10000, 'USD')

    const report = container.resolve(ReportService).year(2031)
    expect(report).toMatchObject({
      shows: 3,
      confirmed: 2,
      // The pending show's 1.500 € are apart
      fees: 2500,
      pendingFees: 1500,
      invoiced: 2300,
      paid: 2000,
      open: 300,
      otherCurrencyInvoices: 1
    })
    expect(report.bands.map((row) => [row.bandName, row.shows, row.fees, row.invoiced])).toEqual([
      ['Report Band A', 2, 2000, 2000],
      ['Report Band B', 1, 500, 0],
      ['', 0, 0, 300]
    ])
    expect(report.months[2]).toEqual({ month: 3, shows: 2, fees: 2000, pendingFees: 1500 })
    expect(container.resolve(ReportService).years()).toContain(2031)
  })

  it('counts partial bank payments as paid and lists open invoices, overdue first', () => {
    const row = (id: number, status: string, dueDate: string | null, paidGross: number) => ({
      id,
      number: 2031000 + id,
      recipient: 'Muster Band GbR',
      issueDate: '2031-04-01',
      dueDate,
      bandId: 1,
      bandName: 'Report Band A',
      status,
      currency: 'EUR',
      netCents: 100000,
      grossCents: 119000,
      paidGrossCents: paidGross
    })
    const report = yearReport(
      2031,
      [],
      [
        row(1, 'paid', '2031-04-15', 0),
        row(2, 'issued', '2031-05-01', 59500),
        row(3, 'issued', '2031-03-01', 0),
        row(4, 'issued', null, 119000)
      ],
      '2031-04-10'
    )
    expect(report).toMatchObject({ invoiced: 4000, paid: 2500, open: 1500, overdue: 1000 })
    expect(report.bands[0]).toMatchObject({ paid: 2500, open: 1500 })
    expect(report.openInvoices.map((i) => [i.id, i.overdue, i.openGross])).toEqual([
      [3, true, 1190],
      [2, false, 595]
    ])
  })

  it('counts a cancelled invoice and its Stornorechnung as nothing', () => {
    const company = db.insert(schema.company).values({ name: 'Storno Firma' }).returning().get()
    const invoice = (kind: string, status: string, net: number) =>
      db
        .insert(schema.invoice)
        .values({
          company_id: company.id,
          kind,
          status,
          issue_date: '2033-04-01',
          subtotal_net_cents: net,
          total_gross_cents: net
        })
        .run()
    invoice('invoice', 'cancelled', 100000)
    invoice('cancellation', 'issued', -100000)
    expect(container.resolve(ReportService).year(2033)).toMatchObject({ invoiced: 0, open: 0 })
  })

  it('is empty for a year without anything', () => {
    const report = yearReport(1999, [], [])
    expect(report.shows).toBe(0)
    expect(report.months).toHaveLength(12)
  })
})
