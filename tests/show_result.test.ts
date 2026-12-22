// Ergebnis of a show or tour: fees less commissions, trips and the receipts assigned
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { container } from 'tsyringe'
import { db } from '../src/main/db/index'
import { schema } from '../src/main/db/schema'
import { ShowResultService } from '../src/main/services/ShowResultService'
import { TourImportService } from '../src/main/services/TourImportService'
import { TripService } from '../src/main/services/TripService'
import { EMPTY_SETTLEMENT } from '../src/main/settlement/settlement'
import { setupTestDb } from './helpers/setup'

setupTestDb()

describe('show result', () => {
  it('takes commissions, trips and receipts off the fees of a tour, each cost once', () => {
    const service = container.resolve(ShowResultService)
    const company = db.insert(schema.company).values({ name: 'Ergebnis GbR' }).returning().get()
    const band = db
      .insert(schema.band)
      .values({ name: 'Ergebnis Band', company_id: company.id })
      .returning()
      .get()
    db.insert(schema.management_contract)
      .values({ band_id: band.id, agency_percent: 10, commission_percent: 20 })
      .run()
    const show = (date: string, status: string, fee: number | null) =>
      db
        .insert(schema.deal_memo)
        .values({ name: date, band_id: band.id, date, status, tour: 'Nord', guarantee_cents: fee })
        .returning()
        .get().id
    const first = show('2026-11-01', 'confirmed', 100000)
    const settled = show('2026-11-02', 'confirmed', 100000)
    show('2026-11-03', 'pending', 500000)
    show('2026-11-04', 'cancelled', 500000)
    // Settled above the guarantee
    db.insert(schema.event_settlement)
      .values({
        deal_memo_id: settled,
        data: JSON.stringify({ ...EMPTY_SETTLEMENT, guaranteeCents: 200000 })
      })
      .run()

    const trip = container.resolve(TripService).create({
      companyId: null,
      personId: null,
      travellerName: 'Erika Beispiel',
      purpose: '',
      destination: 'Musterstadt',
      origin: '',
      countryCode: 'DE',
      startAt: '2026-11-01T08:00',
      endAt: '2026-11-01T18:00',
      overnight: true,
      ratePartialCents: null,
      rateFullCents: null,
      kilometres: 100,
      vehicle: 'car',
      meals: {},
      dayRates: {},
      exchangeRates: {},
      advanceCents: 0,
      category: 'other',
      notes: '',
      dealMemoId: null,
      tour: 'Nord'
    })
    const receipt = (values: object) =>
      db
        .insert(schema.receipt)
        .values({ file_name: 'a.pdf', file_path: 'a', file_size: 1, amount_cents: 1000, ...values })
        .run()
    receipt({ tour: 'Nord', amount_cents: 30000 })
    receipt({ deal_memo_id: first, amount_cents: 5000 })
    // Inside a trip, another currency, not assigned
    receipt({ tour: 'Nord', trip_id: trip.id })
    receipt({ tour: 'Nord', currency: 'GBP' })
    receipt({})

    const tripCents = container.resolve(TripService).get(trip.id)!.totalCents
    expect(tripCents).toBeGreaterThan(1000)
    const tour = service.get({ tour: 'Nord' })
    expect(tour).toMatchObject({
      shows: 2,
      pending: 1,
      feeCents: 300000,
      agencyCents: 30000,
      managementCents: 54000,
      tripCents,
      receiptCents: 35000,
      resultCents: 300000 - 30000 - 54000 - tripCents - 35000,
      uncounted: 1
    })
    expect(service.get({ eventId: first })).toMatchObject({
      feeCents: 100000,
      receiptCents: 5000,
      tripCents: 0
    })

    // Renaming the tour takes its costs along
    container.resolve(TourImportService).saveTour({
      previous: 'Nord',
      name: 'Nordtour',
      eventIds: [first, settled]
    })
    expect(service.get({ tour: 'Nordtour' })).toMatchObject({ receiptCents: 35000, tripCents })
  })
})
