import { z } from 'zod'

// The day sheet (Tagesblatt) of a show: what band and crew need on the day. Never any money.

const PlaceDto = z.object({
  name: z.string(),
  /** "Musterweg 1", "12345 Musterstadt", the country when it is not Germany */
  address: z.array(z.string()),
  phone: z.string()
})
const ContactDto = z.object({ name: z.string(), phone: z.string(), email: z.string() })

export const DaysheetDto = z.object({
  eventId: z.number(),
  eventName: z.string(),
  date: z.string(),
  tour: z.string(),
  bandName: z.string(),
  venue: PlaceDto.nullable(),
  hotel: PlaceDto.nullable(),
  people: z.number().nullable(),
  rooms: z.string(),
  performance: z.string(),
  /** "HH:MM" by field; '' for not known */
  times: z.object({
    getIn: z.string(),
    loadIn: z.string(),
    soundCheckMainAct: z.string(),
    soundCheckSupport: z.string(),
    dinner: z.string(),
    doors: z.string(),
    showTimeSupport: z.string(),
    showTimeMainAct: z.string(),
    curfewStage: z.string(),
    curfewVenue: z.string()
  }),
  showLength: z.string(),
  notes: z.string(),
  localContact: ContactDto.nullable(),
  promoter: ContactDto.nullable()
})
export type DaysheetDto = z.infer<typeof DaysheetDto>
