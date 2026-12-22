// The day sheet: read live from event, schedule, club, hotel and contacts; mailed to the band
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { db } from '../src/main/db/index'
import { schema } from '../src/main/db/schema'
import { DaysheetRepository } from '../src/main/repositories/DaysheetRepository'
import { daysheetMail } from '../src/main/mail/daysheetMail'
import { daysheetTimes } from '../src/renderer/src/components/daysheet/daysheetTimes'
import { setupTestDb } from './helpers/setup'

setupTestDb()

const person = (first: string, email: string, mobile: string | null = null): number => {
  const contact = db
    .insert(schema.contact)
    .values({ email, phone: '030 1', mobile_phone: mobile })
    .returning()
    .get()
  return db
    .insert(schema.person)
    .values({ first_name: first, last_name: 'Beispiel', contact_id: contact.id })
    .returning()
    .get().id
}

describe('day sheet', () => {
  it('gathers the show and sorts times after midnight last', () => {
    const repository = new DaysheetRepository()
    const address = db
      .insert(schema.address)
      .values({ street: 'Musterweg', street_number: '1', zip_code: '12345', city: 'Musterstadt' })
      .returning()
      .get()
    const venue = db
      .insert(schema.venue)
      .values({ name: 'Musterclub', address_id: address.id })
      .returning()
      .get()
    const company = db.insert(schema.company).values({ name: 'Tages GbR' }).returning().get()
    const band = db
      .insert(schema.band)
      .values({ name: 'Tagesband', company_id: company.id })
      .returning()
      .get()
    for (const id of [person('Erika', 'erika@example.com'), person('Max', '')])
      db.insert(schema.band_member).values({ band_id: band.id, person_id: id }).run()
    const event = db
      .insert(schema.deal_memo)
      .values({
        name: 'Show',
        band_id: band.id,
        date: '2026-11-01',
        venue_id: venue.id,
        performance_time: '21:00',
        guarantee_cents: 123456
      })
      .returning()
      .get()
    db.insert(schema.itinerary)
      .values({ deal_memo_id: event.id, get_in: '15:00', curfew_venue: '01:00' })
      .run()
    db.insert(schema.event_advancing)
      .values({
        deal_memo_id: event.id,
        local_contact_id: person('Kim', 'kim@example.com', '0170 1')
      })
      .run()

    const data = repository.get(event.id)!
    expect(data).toMatchObject({
      bandName: 'Tagesband',
      venue: { name: 'Musterclub', address: ['Musterweg 1', '12345 Musterstadt'] },
      hotel: null,
      localContact: { name: 'Kim Beispiel', phone: '0170 1' }
    })
    expect(JSON.stringify(data)).not.toContain('123456')
    expect(daysheetTimes(data.times).map((row) => row.time)).toEqual(['15:00', '21:00', '01:00'])
    expect(repository.bandEmails(event.id)).toEqual(['erika@example.com'])
    expect(daysheetMail(data, ['erika@example.com'], 'de').subject).toBe(
      'Tagesblatt: Tagesband – Musterclub, 01.11.2026'
    )
    expect(repository.get(999999)).toBeNull()
  })
})
