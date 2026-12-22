import { injectable } from 'tsyringe'
import { and, eq, ne } from 'drizzle-orm'
import { db } from '../db'
import { schema } from '../db/schema'
import type { DaysheetDto } from '../api/schemas/daysheet.schema'

/** A show's day sheet, read live from the event, its schedule, club, hotel and contacts */
@injectable()
export class DaysheetRepository {
  get(eventId: number): DaysheetDto | null {
    const row = db
      .select({
        event: schema.deal_memo,
        bandName: schema.band.name,
        itinerary: schema.itinerary,
        localContactId: schema.event_advancing.local_contact_id
      })
      .from(schema.deal_memo)
      .leftJoin(schema.band, eq(schema.band.id, schema.deal_memo.band_id))
      .leftJoin(schema.itinerary, eq(schema.itinerary.deal_memo_id, schema.deal_memo.id))
      .leftJoin(
        schema.event_advancing,
        eq(schema.event_advancing.deal_memo_id, schema.deal_memo.id)
      )
      .where(eq(schema.deal_memo.id, eventId))
      .get()
    if (!row) return null
    const { event, itinerary } = row
    return {
      eventId,
      eventName: event.name,
      date: event.date.slice(0, 10),
      tour: event.tour,
      bandName: row.bandName ?? '',
      venue: event.venue_id === null ? null : this.place(schema.venue, event.venue_id),
      hotel: event.hotel_id === null ? null : this.place(schema.hotel, event.hotel_id),
      people: event.amount_of_people,
      rooms: event.room_information ?? '',
      performance: event.performance_information ?? '',
      times: {
        getIn: itinerary?.get_in ?? '',
        loadIn: itinerary?.load_in ?? '',
        soundCheckMainAct: itinerary?.sound_check_main_act ?? '',
        soundCheckSupport: itinerary?.sound_check_support ?? '',
        dinner: itinerary?.dinner ?? '',
        doors: itinerary?.doors ?? '',
        showTimeSupport: itinerary?.show_time_support ?? '',
        // Until the schedule has it, the time agreed in the deal
        showTimeMainAct: itinerary?.show_time_main_act || event.performance_time || '',
        curfewStage: itinerary?.curfew_stage ?? '',
        curfewVenue: itinerary?.curfew_venue ?? ''
      },
      showLength: itinerary?.show_length || event.performance_duration || '',
      notes: itinerary?.notes ?? '',
      localContact: this.person(row.localContactId),
      promoter: this.person(event.lopro_person_id)
    }
  }

  /** The band members' addresses, whom the day sheet goes to */
  bandEmails(eventId: number): string[] {
    const rows = db
      .selectDistinct({ email: schema.contact.email })
      .from(schema.deal_memo)
      .innerJoin(schema.band_member, eq(schema.band_member.band_id, schema.deal_memo.band_id))
      .innerJoin(schema.person, eq(schema.person.id, schema.band_member.person_id))
      .innerJoin(schema.contact, eq(schema.contact.id, schema.person.contact_id))
      .where(and(eq(schema.deal_memo.id, eventId), ne(schema.contact.email, '')))
      .all()
    return rows.map((row) => row.email)
  }

  private place(table: typeof schema.venue | typeof schema.hotel, id: number) {
    const row = db
      .select({ name: table.name, address: schema.address, contact: schema.contact })
      .from(table)
      .leftJoin(schema.address, eq(schema.address.id, table.address_id))
      .leftJoin(schema.contact, eq(schema.contact.id, table.contact_id))
      .where(eq(table.id, id))
      .get()
    if (!row) return null
    const { address } = row
    return {
      name: row.name,
      address: address
        ? [
            [address.street, address.street_number].filter(Boolean).join(' '),
            [address.zip_code, address.city].filter(Boolean).join(' '),
            address.country_code && address.country_code !== 'DE' ? (address.country ?? '') : ''
          ].filter(Boolean)
        : [],
      phone: row.contact?.phone || row.contact?.mobile_phone || ''
    }
  }

  private person(id: number | null) {
    if (id === null) return null
    const row = db
      .select({ person: schema.person, contact: schema.contact })
      .from(schema.person)
      .leftJoin(schema.contact, eq(schema.contact.id, schema.person.contact_id))
      .where(eq(schema.person.id, id))
      .get()
    if (!row) return null
    return {
      name: `${row.person.first_name} ${row.person.last_name}`.trim(),
      // On the day the mobile number is the one to call
      phone: row.contact?.mobile_phone || row.contact?.phone || '',
      email: row.contact?.email ?? ''
    }
  }
}
