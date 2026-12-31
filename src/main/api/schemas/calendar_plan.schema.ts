import { z } from 'zod'

// What the calendar shows besides events and appointments: when something has to be done for a
// show (deadlines), and the dates of releases and marketing measures (planning).

export const CalendarPlanInput = z.object({ from: z.iso.date(), to: z.iso.date() })

export const CalendarPlanEntryDto = z.object({
  key: z.string(),
  source: z.enum(['deadlines', 'planning']),
  date: z.string(),
  title: z.string(),
  /** The show, release or band it is about */
  detail: z.string(),
  bandId: z.number().nullable(),
  tour: z.string(),
  /** Where it is changed */
  target: z.object({ type: z.enum(['event', 'release', 'band']), id: z.number() })
})
export type CalendarPlanEntryDto = z.infer<typeof CalendarPlanEntryDto>
