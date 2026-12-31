import { z } from 'zod'

/** #235: advancing is due this many days before a show */
export const ADVANCING_DAYS = 21
/** Papers for a show abroad (A1, visa, carnet) are due this many days before it */
export const PAPERS_DAYS = 42
/** shortcut: "abroad" means outside Germany; read the own company's country if agencies abroad use the app */
export const HOME_COUNTRY = 'DE'

/**
 * #201: what an open point is about. Each one is resolved on one tab of its event:
 * contract and deposit in Finanzen, invoice there too, hotel in Tagesablauf.
 */
// #235: advancing not done for a show soon; a quota whose last sales report is old
export const OpenItemKind = z.enum([
  'contract',
  'deposit',
  'invoice',
  'hotel',
  'advancing',
  'tickets',
  // a confirmed show abroad soon whose papers (A1, visa, carnet …) are not done
  'papers',
  // a held date (Option) runs out within OPTION_WARN_DAYS or has run out
  'option'
])
export type OpenItemKind = z.infer<typeof OpenItemKind>

export const OpenItemDto = z.object({
  kind: OpenItemKind,
  eventId: z.number(),
  eventName: z.string(),
  eventDate: z.string(),
  bandName: z.string().nullable(),
  /** The date the point is about (sent, due, show date), for ordering and the text */
  date: z.string(),
  /** deposit: its position (1-based) and net amount in euros */
  depositPosition: z.number().nullable(),
  depositAmount: z.number().nullable(),
  /** invoice: a draft exists but has not been issued */
  hasDraftInvoice: z.boolean(),
  /** advancing: its stage and since when ('open' without a row) */
  advancingStatus: z.string().nullable().default(null),
  advancingSince: z.string().nullable().default(null),
  /** tickets: the newest report's day, null for none */
  lastReportAt: z.string().nullable().default(null),
  /** option: which option it is (1 = first), null when not ranked */
  optionRank: z.number().nullable().default(null)
})
export type OpenItemDto = z.infer<typeof OpenItemDto>

/** All open points, or those of one event */
export const ListOpenItemsInput = z.object({ eventId: z.number().int().positive().optional() })
export type ListOpenItemsInput = z.infer<typeof ListOpenItemsInput>
