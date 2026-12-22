// "Today" is the local calendar day. toISOString() gives the UTC day, which in Germany is still
// yesterday until 1:00 (2:00 in summer): invoices issued at 0:30 on New Year's Day got the old
// year's date and number, and the dashboard's month left out its last day. CI runs in UTC, so
// these tests pin the time zone.
import 'reflect-metadata'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { container } from 'tsyringe'
import { db } from '../src/main/db'
import { schema } from '../src/main/db/schema'
import { CompanyService } from '../src/main/services/CompanyService'
import { InvoiceService } from '../src/main/services/InvoiceService'
import { DashboardService } from '../src/main/services/DashboardService'
import { CreateCompanyInput } from '../src/main/api/schemas/company.schema'
import { localIsoDate } from '../src/main/utils/localDate'
import { setupTestDb } from './helpers/setup'

setupTestDb()

const line = [
  { description: 'A', quantity: 1, unitPriceNet: 100, taxRate: 19, taxCode: 'standard' as const }
]

describe('local calendar day', () => {
  const previousTz = process.env.TZ
  beforeAll(() => {
    process.env.TZ = 'Europe/Berlin'
  })
  afterAll(() => {
    vi.useRealTimers()
    process.env.TZ = previousTz
  })

  it('is New Year at 0:30 in Berlin, though UTC is still in the old year', () => {
    expect(localIsoDate(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
  })

  it('dates an invoice and its Storno at 0:30 on New Year with the new day', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T23:30:00Z') })
    const companies = container.resolve(CompanyService)
    const issuer = await companies.createCompany(CreateCompanyInput.parse({ name: 'Neujahr GmbH' }))
    const customer = await companies.createCompany(
      CreateCompanyInput.parse({ name: 'Neujahr Kunde GmbH' })
    )
    const invoices = container.resolve(InvoiceService)
    const issued = await invoices.createInvoice({
      companyId: issuer.id,
      recipientKind: 'company',
      recipientCompanyId: customer.id,
      status: 'issued',
      lineItems: line
    })
    expect((await invoices.getInvoiceById(issued.id))?.issue_date).toBe('2027-01-01')

    // Dated "yesterday" in UTC, the Storno lay before the invoice and was refused
    const cancelled = await invoices.setInvoiceStatus(issued.id, 'cancelled')
    const storno = await invoices.getInvoiceById(cancelled.cancelledBy!.id)
    expect(storno?.issue_date).toBe('2027-01-01')
    vi.useRealTimers()
  })

  it('counts an event on the last day of the month in this month', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-30T10:00:00Z') })
    const company = db.insert(schema.company).values({ name: 'Monatsende GmbH' }).returning().get()
    const band = db
      .insert(schema.band)
      .values({ name: 'Monatsende Band', company_id: company.id })
      .returning()
      .get()
    const dashboard = container.resolve(DashboardService)
    const before = (await dashboard.getStats()).eventsThisMonthCount
    db.insert(schema.deal_memo)
      .values({ name: 'Am Monatsletzten', date: '2026-11-30', band_id: band.id })
      .run()
    expect((await dashboard.getStats()).eventsThisMonthCount).toBe(before + 1)
    // Cancelled and archived shows are no events of the month
    db.insert(schema.deal_memo)
      .values([
        { name: 'Abgesagt', date: '2026-11-20', band_id: band.id, status: 'cancelled' },
        { name: 'Archiv', date: '2026-11-21', band_id: band.id, archived_at: '2026-11-22 10:00:00' }
      ])
      .run()
    expect((await dashboard.getStats()).eventsThisMonthCount).toBe(before + 1)
    vi.useRealTimers()
  })
})
