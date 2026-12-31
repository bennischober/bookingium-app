import { inject, injectable } from 'tsyringe'
import { ReportRepository } from '../repositories/ReportRepository'
import { SettingsRepository } from '../repositories/SettingsRepository'
import { ShowResultService } from './ShowResultService'
import { TripService } from './TripService'
import type { ListTable } from './ExportService'
import {
  filterEntries,
  financeReport,
  inPeriod,
  isIncome,
  type FinanceEntry
} from '../report/finance'
import { fromCents } from '../einvoice/amounts'
import { localIsoDate } from '../utils/localDate'
import { EXPENSE_KIND_LABELS, type ExpenseKind } from '../api/schemas/receipt.schema'
import {
  ExpenseBudgets,
  type FinanceInput,
  type FinanceReportDto
} from '../api/schemas/finance.schema'

// Shared with the other computers like every app_setting that is not on the local list
const BUDGETS_KEY = 'expenseBudgets'

const SOURCE_LABELS = { invoice: 'Rechnung', receipt: 'Beleg', trip: 'Reisekosten' }

/** Income and expenses in the Auswertung */
@injectable()
export class FinanceService {
  constructor(
    @inject(ReportRepository) private reports: ReportRepository,
    @inject(SettingsRepository) private settings: SettingsRepository,
    @inject(ShowResultService) private results: ShowResultService,
    @inject(TripService) private trips: TripService
  ) {}

  report(input: FinanceInput, today = localIsoDate()): FinanceReportDto {
    const entries = this.entries()
    return {
      ...financeReport(entries, input, this.budgets(), this.reports.uninvoicedShows(today), today),
      losses: this.losses(inPeriod(filterEntries(entries, input), input))
    }
  }

  budgets(): ExpenseBudgets {
    try {
      const parsed = ExpenseBudgets.safeParse(
        JSON.parse(this.settings.getAll()[BUDGETS_KEY] ?? '{}')
      )
      return parsed.success ? parsed.data : {}
    } catch {
      return {}
    }
  }

  setBudgets(budgets: ExpenseBudgets): void {
    this.settings.setMany({ [BUDGETS_KEY]: JSON.stringify(budgets) })
  }

  /** The entries behind the filtered report as a file; costs are negative */
  table(input: FinanceInput): ListTable {
    const { entries } = this.report(input)
    return {
      name: `Einnahmen und Ausgaben ${input.from === input.to ? input.from : `${input.from} bis ${input.to}`}`,
      columns: [
        { header: 'Datum', kind: 'date' },
        { header: 'Art' },
        { header: 'Quelle' },
        { header: 'Kunde / Lieferant' },
        { header: 'Nummer' },
        { header: 'Wofür' },
        { header: 'Band' },
        { header: 'Show / Tour' },
        { header: 'Betrag (EUR)', kind: 'money' },
        { header: 'Netto / Brutto' }
      ],
      rows: entries.map((entry) => {
        const income = entry.source === 'invoice'
        return [
          new Date(`${entry.date.slice(0, 10)}T00:00:00Z`),
          income ? 'Einnahme' : 'Ausgabe',
          SOURCE_LABELS[entry.source],
          entry.party,
          entry.reference,
          entry.expenseKind ? EXPENSE_KIND_LABELS[entry.expenseKind] : '',
          entry.bandName,
          entry.target,
          entry.cents === null ? null : fromCents(income ? entry.cents : -entry.cents),
          income ? 'netto' : 'brutto'
        ]
      })
    }
  }

  private entries(): FinanceEntry[] {
    const shows = new Map(this.reports.financeShows().map((show) => [show.id, show]))
    // A tour's costs belong to a band only when it is the only one on that tour
    const tourBands = new Map<string, { id: number; name: string } | null>()
    for (const show of shows.values()) {
      if (!show.tour) continue
      const known = tourBands.get(show.tour)
      if (known === undefined) {
        tourBands.set(show.tour, { id: show.bandId, name: show.bandName ?? '' })
      } else if (known && known.id !== show.bandId) tourBands.set(show.tour, null)
    }
    const invoices = this.reports.financeInvoices()
    const customersOf = new Map<number, Set<string>>()
    for (const invoice of invoices) {
      if (invoice.eventId === null) continue
      const names = customersOf.get(invoice.eventId) ?? new Set()
      customersOf.set(invoice.eventId, names.add(invoice.party))
    }
    const place = (eventId: number | null, tour: string) => {
      const show = eventId === null ? undefined : shows.get(eventId)
      const band = show ? { id: show.bandId, name: show.bandName ?? '' } : tourBands.get(tour)
      return {
        eventId: show ? eventId : null,
        target: show?.name ?? tour,
        bandId: band?.id ?? null,
        bandName: band?.name ?? ''
      }
    }
    const cost = (eventId: number | null) => ({
      customers: eventId === null ? [] : [...(customersOf.get(eventId) ?? [])],
      dueDate: null,
      paidOn: null,
      openCents: 0
    })
    return [
      ...invoices.map((invoice): FinanceEntry => {
        const inEuro = invoice.currency === 'EUR'
        return {
          ...place(invoice.eventId, ''),
          source: 'invoice',
          id: invoice.id,
          date: invoice.date,
          party: invoice.party,
          reference: invoice.number === null ? '' : String(invoice.number),
          expenseKind: '',
          cents: inEuro ? invoice.netCents : null,
          customers: [invoice.party],
          dueDate: invoice.dueDate,
          paidOn: invoice.paidOn,
          openCents:
            inEuro && invoice.status !== 'paid'
              ? Math.max(0, invoice.grossCents - invoice.paidCents)
              : 0
        }
      }),
      ...this.reports.financeReceipts().map(
        (receipt): FinanceEntry => ({
          ...place(receipt.eventId, receipt.tour),
          ...cost(receipt.eventId),
          source: 'receipt',
          id: receipt.id,
          date: receipt.date,
          party: receipt.party.trim(),
          reference: receipt.reference,
          expenseKind: receipt.expenseKind as ExpenseKind | '',
          cents: receipt.currency === 'EUR' ? receipt.cents : null
        })
      ),
      // A trip's receipts and allowances count as one cost, through the trip
      ...this.trips.list().map(
        (trip): FinanceEntry => ({
          ...place(trip.dealMemoId, trip.tour),
          ...cost(trip.dealMemoId),
          source: 'trip',
          id: trip.id,
          date: trip.endAt.slice(0, 10),
          party: trip.travellerName,
          reference: trip.destination,
          expenseKind: 'travel',
          cents: trip.unconvertedCurrencies.length > 0 ? null : trip.totalCents
        })
      )
    ]
  }

  /** By the same Ergebnis the show and tour pages give; one with an unknown fee is no loss yet */
  private losses(entries: FinanceEntry[]): FinanceReportDto['losses'] {
    const targets = new Map(
      entries
        .filter((entry) => !isIncome(entry) && entry.target !== '')
        .map((entry) => [`${entry.eventId}|${entry.target}`, entry])
    )
    return [...targets.values()]
      .flatMap(({ eventId, target }) => {
        const result = this.results.get(eventId === null ? { tour: target } : { eventId })
        const known = result.shows > 0 && result.pending === 0 && result.withoutFee === 0
        return known && result.resultCents < 0
          ? [{ eventId, name: target, resultCents: result.resultCents }]
          : []
      })
      .sort((a, b) => a.resultCents - b.resultCents)
  }
}
