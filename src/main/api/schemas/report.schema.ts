import { z } from 'zod'

/** One band's year: shows (not cancelled), fees of the confirmed ones and apart those still
 *  pending, invoiced, paid and open net (EUR) */
const BandYearDto = z.object({
  // null: invoices not linked to a band's event
  bandId: z.number().nullable(),
  bandName: z.string(),
  shows: z.number(),
  confirmed: z.number(),
  fees: z.number(),
  pendingFees: z.number(),
  invoiced: z.number(),
  paid: z.number(),
  open: z.number()
})

/** An invoice not paid in full: what is still to come in, gross as the bank sees it */
const OpenInvoiceDto = z.object({
  id: z.number(),
  number: z.number().nullable(),
  recipient: z.string(),
  bandName: z.string(),
  issueDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  gross: z.number(),
  openGross: z.number(),
  overdue: z.boolean()
})

export const YearReportDto = z.object({
  year: z.number(),
  shows: z.number(),
  confirmed: z.number(),
  // confirmed shows only; the pending ones' fees are apart
  fees: z.number(),
  pendingFees: z.number(),
  invoiced: z.number(),
  paid: z.number(),
  // not paid yet: issued or overdue, less what bank bookings paid of it
  open: z.number(),
  // of open, what is past its due date
  overdue: z.number(),
  // invoices in another currency than EUR: counted here, left out of the sums
  otherCurrencyInvoices: z.number(),
  bands: z.array(BandYearDto),
  openInvoices: z.array(OpenInvoiceDto),
  months: z.array(
    z.object({
      month: z.number(),
      shows: z.number(),
      fees: z.number(),
      pendingFees: z.number()
    })
  )
})
export type YearReportDto = z.infer<typeof YearReportDto>

export const YearReportInput = z.object({ year: z.number().int().min(1900).max(2200) })
