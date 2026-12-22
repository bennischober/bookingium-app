import { z } from 'zod'

// Ergebnis: what a show or a tour brings in after commissions, trips and receipts (euro cents)

/** One show, or every show of a tour */
export const ShowResultInput = z.union([
  z.object({ eventId: z.number().int().positive() }),
  z.object({ tour: z.string().min(1) })
])
export type ShowResultInput = z.infer<typeof ShowResultInput>

export const ShowResultDto = z.object({
  shows: z.number(),
  withoutFee: z.number(),
  pending: z.number(),
  feeCents: z.number(),
  agencyCents: z.number(),
  managementCents: z.number(),
  tripCents: z.number(),
  receiptCents: z.number(),
  resultCents: z.number(),
  uncounted: z.number(),
  costs: z.array(
    z.object({
      kind: z.enum(['trip', 'receipt']),
      id: z.number(),
      label: z.string(),
      date: z.string().nullable(),
      cents: z.number().nullable()
    })
  )
})
export type ShowResultDto = z.infer<typeof ShowResultDto>

/** What a receipt or trip can be assigned to */
export const CostTargetsDto = z.object({
  tours: z.array(z.string()),
  events: z.array(z.object({ id: z.number(), name: z.string(), date: z.string() }))
})
export type CostTargetsDto = z.infer<typeof CostTargetsDto>
