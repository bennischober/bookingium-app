// The year report (Auswertung): shows, fees and invoiced amounts per band and month, and how
// far the invoices are paid. Pure, so it is unit-tested without a database. Amounts in euros;
// invoices in another currency are counted, not summed. Paid is the invoice status "paid", or
// the share the bank bookings assigned to it cover (a partial payment).
import { fromCents } from '../einvoice/amounts'
import { localIsoDate } from '../utils/localDate'
import type { YearReportDto } from '../api/schemas/report.schema'

interface ShowRow {
  bandId: number
  bandName: string | null
  date: string
  status: string
  feeCents: number | null
}

interface InvoiceRow {
  id: number
  number: number | null
  recipient: string | null
  issueDate: string | null
  dueDate: string | null
  bandId: number | null
  bandName: string | null
  status: string
  currency: string
  netCents: number
  grossCents: number
  paidGrossCents: number
}

type BandTotals = YearReportDto['bands'][number]

/** Of a net amount, what the payments cover (by their share of the gross) */
function paidNetCents(invoice: InvoiceRow): number {
  if (invoice.status === 'paid') return invoice.netCents
  if (invoice.grossCents <= 0 || invoice.paidGrossCents <= 0) return 0
  return Math.round(invoice.netCents * Math.min(1, invoice.paidGrossCents / invoice.grossCents))
}

export function yearReport(
  year: number,
  shows: ShowRow[],
  invoices: InvoiceRow[],
  today = localIsoDate()
): YearReportDto {
  const bands = new Map<
    string,
    BandTotals & {
      feeCents: number
      pendingCents: number
      invoicedCents: number
      paidCents: number
      openCents: number
    }
  >()
  const band = (id: number | null, name: string | null) => {
    const key = String(id ?? 'none')
    let entry = bands.get(key)
    if (!entry) {
      entry = {
        bandId: id,
        bandName: name ?? '',
        shows: 0,
        confirmed: 0,
        fees: 0,
        pendingFees: 0,
        invoiced: 0,
        paid: 0,
        open: 0,
        feeCents: 0,
        pendingCents: 0,
        invoicedCents: 0,
        paidCents: 0,
        openCents: 0
      }
      bands.set(key, entry)
    }
    return entry
  }
  const months = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    shows: 0,
    feeCents: 0,
    pendingCents: 0
  }))

  for (const show of shows) {
    const entry = band(show.bandId, show.bandName)
    entry.shows += 1
    const confirmed = show.status === 'confirmed'
    if (confirmed) entry.confirmed += 1
    const cents = confirmed ? 'feeCents' : 'pendingCents'
    entry[cents] += show.feeCents ?? 0
    const month = months[Number(show.date.slice(5, 7)) - 1]
    if (month) {
      month.shows += 1
      month[cents] += show.feeCents ?? 0
    }
  }

  let otherCurrency = 0
  let openCents = 0
  let overdueCents = 0
  const openInvoices: YearReportDto['openInvoices'] = []
  for (const invoice of invoices) {
    if (invoice.currency !== 'EUR') {
      otherCurrency += 1
      continue
    }
    const entry = band(invoice.bandId, invoice.bandName)
    const paid = paidNetCents(invoice)
    entry.invoicedCents += invoice.netCents
    entry.paidCents += paid
    entry.openCents += invoice.netCents - paid
    openCents += invoice.netCents - paid
    if (invoice.status === 'paid') continue
    const overdue =
      invoice.status === 'overdue' || (invoice.dueDate !== null && invoice.dueDate < today)
    if (overdue) overdueCents += invoice.netCents - paid
    const restGross = invoice.grossCents - invoice.paidGrossCents
    if (restGross > 0) {
      openInvoices.push({
        id: invoice.id,
        number: invoice.number,
        recipient: invoice.recipient ?? '',
        bandName: invoice.bandName ?? '',
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        gross: fromCents(invoice.grossCents),
        openGross: fromCents(restGross),
        overdue
      })
    }
  }
  // Overdue first, then by due date (none last)
  openInvoices.sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) ||
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
      a.id - b.id
  )

  const rows = [...bands.values()]
    .map(
      ({
        feeCents,
        pendingCents,
        invoicedCents,
        paidCents,
        openCents: bandOpenCents,
        ...rest
      }) => ({
        ...rest,
        fees: fromCents(feeCents),
        pendingFees: fromCents(pendingCents),
        invoiced: fromCents(invoicedCents),
        paid: fromCents(paidCents),
        open: fromCents(bandOpenCents)
      })
    )
    // Bands by fees, the rows without a band last
    .sort((a, b) =>
      a.bandId === null
        ? 1
        : b.bandId === null
          ? -1
          : b.fees - a.fees || b.pendingFees - a.pendingFees
    )

  const sum = (pick: (row: BandTotals) => number) =>
    Math.round(rows.reduce((total, row) => total + pick(row) * 100, 0)) / 100
  return {
    year,
    shows: rows.reduce((total, row) => total + row.shows, 0),
    confirmed: rows.reduce((total, row) => total + row.confirmed, 0),
    fees: sum((row) => row.fees),
    pendingFees: sum((row) => row.pendingFees),
    invoiced: sum((row) => row.invoiced),
    paid: sum((row) => row.paid),
    open: fromCents(openCents),
    overdue: fromCents(overdueCents),
    otherCurrencyInvoices: otherCurrency,
    bands: rows,
    openInvoices,
    months: months.map((month) => ({
      month: month.month,
      shows: month.shows,
      fees: fromCents(month.feeCents),
      pendingFees: fromCents(month.pendingCents)
    }))
  }
}
