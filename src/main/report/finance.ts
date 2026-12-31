// Income and expenses (Auswertung): what came in, what was spent on what, and what stands out.
// Income is invoiced net; costs are gross, as receipts keep no VAT. Pure; euro cents.
import { paymentBehaviour } from '../payment/paymentBehaviour'
import { ExpenseKind } from '../api/schemas/receipt.schema'
import type { ExpenseBudgets, FinanceInput, FinanceReportDto } from '../api/schemas/finance.schema'

export interface FinanceEntry {
  source: 'invoice' | 'receipt' | 'trip'
  id: number
  /** ISO day; null: a receipt without a date, in no period */
  date: string | null
  /** The customer of an invoice, the supplier of a cost */
  party: string
  reference: string
  eventId: number | null
  /** The show's name, or the tour's */
  target: string
  bandId: number | null
  bandName: string
  expenseKind: ExpenseKind | ''
  /** null: no amount yet, or another currency than euros */
  cents: number | null
  /** The invoice's customer; for a cost, those its show was invoiced to */
  customers: string[]
  dueDate: string | null
  paidOn: string | null
  /** Invoice still to be paid (gross) */
  openCents: number
}

export interface UpcomingShow {
  date: string
  feeCents: number
}

export const isIncome = (entry: FinanceEntry): boolean => entry.source === 'invoice'

const sum = (entries: FinanceEntry[]): number =>
  entries.reduce((total, entry) => total + (entry.cents ?? 0), 0)

/** The same day `years` later (negative: earlier); 29 February becomes the 28th */
function shiftYears(day: string, years: number): string {
  const shifted = `${Number(day.slice(0, 4)) + years}${day.slice(4)}`
  return shifted.endsWith('-02-29') ? shifted.replace(/29$/, '28') : shifted
}

/** "2026-11" and 2 → "2027-01" */
export function shiftMonth(month: string, by: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** Every month from one to another, both included */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = []
  for (let month = from; month <= to; month = shiftMonth(month, 1)) months.push(month)
  return months
}

function groupBy(entries: FinanceEntry[], key: (entry: FinanceEntry) => string) {
  const groups = new Map<string, FinanceEntry[]>()
  for (const entry of entries) {
    const group = groups.get(key(entry))
    if (group) group.push(entry)
    else groups.set(key(entry), [entry])
  }
  return groups
}

/** Everything but the period: band, customer, and for costs supplier and kind */
export function filterEntries(entries: FinanceEntry[], input: FinanceInput): FinanceEntry[] {
  const costsOnly = input.supplier !== undefined || input.expenseKind !== undefined
  return entries.filter(
    (entry) =>
      (input.bandId === undefined || entry.bandId === input.bandId) &&
      (input.customer === undefined || entry.customers.includes(input.customer)) &&
      (!costsOnly || !isIncome(entry)) &&
      (input.supplier === undefined || entry.party === input.supplier) &&
      (input.expenseKind === undefined || entry.expenseKind === input.expenseKind)
  )
}

export function inPeriod(entries: FinanceEntry[], input: FinanceInput): FinanceEntry[] {
  return entries.filter(
    ({ date }) => date !== null && date.slice(0, 7) >= input.from && date.slice(0, 7) <= input.to
  )
}

/**
 * Suppliers paid about the same again and again in the year before `asOf`: receipts in at least
 * three months, none more than 1.5 times another, the last one not over 100 days old.
 * shortcut: two subscriptions of one supplier with different prices are not seen, group by
 * amount too when that is missed.
 */
export function recurringCosts(
  entries: FinanceEntry[],
  asOf: string
): FinanceReportDto['recurring'] {
  const since = shiftYears(asOf, -1)
  const recent = new Date(Date.parse(asOf) - 100 * 86_400_000).toISOString().slice(0, 10)
  const receipts = entries
    .filter(
      (entry) =>
        entry.source === 'receipt' &&
        entry.party !== '' &&
        entry.date !== null &&
        entry.date > since &&
        entry.date <= asOf &&
        (entry.cents ?? 0) > 0
    )
    .sort((a, b) => a.date!.localeCompare(b.date!) || a.id - b.id)
  return [...groupBy(receipts, (entry) => entry.party)]
    .flatMap(([name, group]) => {
      const amounts = group.map((entry) => entry.cents!)
      const last = group[group.length - 1]
      const months = new Set(group.map((entry) => entry.date!.slice(0, 7)))
      if (months.size < 3 || last.date! < recent) return []
      if (Math.max(...amounts) > Math.min(...amounts) * 1.5) return []
      const totalCents = sum(group)
      const span = monthsBetween(group[0].date!.slice(0, 7), last.date!.slice(0, 7)).length
      return [
        {
          name,
          expenseKind: last.expenseKind,
          count: group.length,
          totalCents,
          perMonthCents: Math.round(totalCents / span),
          previousCents: amounts[amounts.length - 2],
          lastCents: last.cents!,
          lastDate: last.date!
        }
      ]
    })
    .sort((a, b) => b.totalCents - a.totalCents)
}

/** The next three months: money due, shows not invoiced yet, and the recurring costs */
export function outlook(
  entries: FinanceEntry[],
  shows: UpcomingShow[],
  today: string
): FinanceReportDto['outlook'] {
  const current = today.slice(0, 7)
  const costs = recurringCosts(entries, today).reduce((total, row) => total + row.perMonthCents, 0)
  return [0, 1, 2].map((offset) => {
    const month = shiftMonth(current, offset)
    // Overdue ones, and those without a due date, are expected now
    const due = entries.filter((entry) => {
      if (!isIncome(entry) || entry.openCents <= 0) return false
      const expected = (entry.dueDate ?? today).slice(0, 7)
      return expected === month || (offset === 0 && expected < month)
    })
    return {
      month,
      dueCents: due.reduce((total, entry) => total + entry.openCents, 0),
      uninvoicedCents: shows
        .filter((show) => show.date.slice(0, 7) === month && show.date.slice(0, 10) >= today)
        .reduce((total, show) => total + show.feeCents, 0),
      recurringCents: costs
    }
  })
}

export function financeReport(
  all: FinanceEntry[],
  input: FinanceInput,
  budgets: ExpenseBudgets,
  shows: UpcomingShow[],
  today: string
): Omit<FinanceReportDto, 'losses'> {
  const entries = filterEntries(all, input)
  const current = inPeriod(entries, input)
  const thisMonth = today.slice(0, 7)
  const running = thisMonth >= input.from && thisMonth <= input.to
  // A period still running is compared with the same part of last year, not with all of it
  const previousUntil = shiftYears(running ? today : `${input.to}-31`, -1)
  const previous = entries.filter(
    ({ date }) =>
      date !== null &&
      date.slice(0, 7) >= shiftYears(input.from, -1) &&
      date.slice(0, 10) <= previousUntil
  )
  const income = current.filter(isIncome)
  const costs = current.filter((entry) => !isIncome(entry))
  const previousIncome = previous.filter(isIncome)
  const previousCosts = previous.filter((entry) => !isIncome(entry))

  // A budget is for the company as a whole, so a filtered view has none
  const filtered = [input.bandId, input.customer, input.supplier].some((v) => v !== undefined)
  const budgetMonths = monthsBetween(input.from, running ? thisMonth : input.to).length
  const kindsNow = groupBy(costs, (entry) => entry.expenseKind)
  const kindsBefore = groupBy(previousCosts, (entry) => entry.expenseKind)
  const kinds = [...ExpenseKind.options, '' as const]
    .map((kind) => {
      const budget = kind === '' || filtered ? undefined : budgets[kind]
      const shown = input.expenseKind === undefined || input.expenseKind === kind
      return {
        kind,
        cents: sum(kindsNow.get(kind) ?? []),
        count: kindsNow.get(kind)?.length ?? 0,
        previousCents: sum(kindsBefore.get(kind) ?? []),
        budgetCents: budget && shown ? budget * budgetMonths : null
      }
    })
    .filter((row) => row.count > 0 || row.previousCents !== 0 || row.budgetCents !== null)
    .sort((a, b) => b.cents - a.cents)

  const parties = (now: FinanceEntry[], before: FinanceEntry[]) => {
    const old = groupBy(before, (entry) => entry.party)
    return [...groupBy(now, (entry) => entry.party)]
      .map(([name, group]) => ({
        name,
        cents: sum(group),
        count: group.length,
        previousCents: sum(old.get(name) ?? [])
      }))
      .sort((a, b) => b.cents - a.cents)
  }
  const suppliers = parties(costs, previousCosts)
  // How a customer pays is looked at over all of its invoices, not only the period's
  const invoicesOf = groupBy(entries.filter(isIncome), (entry) => entry.party)
  const customers = parties(income, previousIncome).map((row) => ({
    ...row,
    payment: paymentBehaviour(
      (invoicesOf.get(row.name) ?? [])
        // Paid on an unknown day says nothing about how it pays
        .filter((entry) => entry.paidOn !== null || entry.openCents > 0),
      today
    )
  }))

  const bands = [...groupBy(current, (entry) => String(entry.bandId))]
    .map(([, group]) => {
      const incomeCents = sum(group.filter(isIncome))
      const expenseCents = sum(group.filter((entry) => !isIncome(entry)))
      return {
        bandId: group[0].bandId,
        bandName: group[0].bandName,
        incomeCents,
        expenseCents,
        resultCents: incomeCents - expenseCents
      }
    })
    .sort(
      (a, b) =>
        Number(a.bandId === null) - Number(b.bandId === null) || b.resultCents - a.resultCents
    )

  const periodEnd = `${input.to}-31`
  const recurring = recurringCosts(entries, periodEnd < today ? lastDay(input.to) : today)
  const expenseCents = sum(costs)
  const hints: FinanceReportDto['hints'] = [
    ...kinds.flatMap((row) =>
      row.kind !== '' && row.budgetCents !== null && row.cents > row.budgetCents
        ? [
            {
              type: 'budget' as const,
              kind: row.kind,
              cents: row.cents,
              limitCents: row.budgetCents
            }
          ]
        : []
    ),
    ...recurring
      .filter((row) => row.lastCents > row.previousCents * 1.05)
      .map((row) => ({
        type: 'risen' as const,
        name: row.name,
        fromCents: row.previousCents,
        toCents: row.lastCents
      })),
    // Up by a fifth and at least 100 €
    ...kinds.flatMap((row) =>
      row.kind !== '' &&
      row.previousCents > 0 &&
      row.cents >= row.previousCents * 1.2 &&
      row.cents - row.previousCents >= 10000
        ? [
            {
              type: 'kindUp' as const,
              kind: row.kind,
              cents: row.cents,
              previousCents: row.previousCents
            }
          ]
        : []
    ),
    // One supplier with a third of everything; with few suppliers that says nothing
    ...suppliers
      .slice(0, 1)
      .filter((row) => suppliers.length >= 4 && row.name !== '' && row.cents * 3 >= expenseCents)
      .map((row) => ({
        type: 'topSupplier' as const,
        name: row.name,
        cents: row.cents,
        percent: Math.round((row.cents / expenseCents) * 100)
      })),
    ...customers
      .filter(
        ({ payment }) => payment.overdue > 0 || (payment.paid >= 2 && payment.averageDaysLate >= 7)
      )
      .map(({ name, payment }) => ({
        type: 'latePayer' as const,
        name,
        averageDaysLate: payment.averageDaysLate,
        overdue: payment.overdue
      }))
  ]

  const incomeCents = sum(income)
  return {
    incomeCents,
    expenseCents,
    resultCents: incomeCents - expenseCents,
    previous: {
      until: previousUntil,
      running,
      incomeCents: sum(previousIncome),
      expenseCents: sum(previousCosts)
    },
    months: monthsBetween(input.from, input.to).map((month) => {
      const group = current.filter((entry) => entry.date!.slice(0, 7) === month)
      return {
        month,
        incomeCents: sum(group.filter(isIncome)),
        expenseCents: sum(group.filter((entry) => !isIncome(entry)))
      }
    }),
    kinds,
    suppliers,
    customers,
    bands,
    recurring,
    hints,
    outlook: outlook(all, shows, today),
    missing: {
      amount: current.filter((entry) => entry.cents === null).length,
      // Of all, as they are in no period
      date: entries.filter((entry) => entry.date === null).length,
      kind: costs.filter((entry) => entry.expenseKind === '').length,
      target: costs.filter((entry) => entry.target === '').length
    },
    entries: [...current]
      .sort((a, b) => b.date!.localeCompare(a.date!) || b.id - a.id)
      .map(({ source, id, date, party, reference, target, bandName, expenseKind, cents }) => ({
        source,
        id,
        date: date!,
        party,
        reference,
        target,
        bandName,
        expenseKind,
        cents
      })),
    choices: {
      bands: [...groupBy(all, (entry) => String(entry.bandId)).values()]
        .filter(([first]) => first.bandId !== null)
        .map(([first]) => ({ id: first.bandId!, name: first.bandName }))
        .sort((a, b) => a.name.localeCompare(b.name, 'de')),
      customers: names(all.filter(isIncome)),
      suppliers: names(all.filter((entry) => !isIncome(entry)))
    }
  }
}

const names = (entries: FinanceEntry[]): string[] =>
  [...new Set(entries.map((entry) => entry.party))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'de'))

/** "2026-02" → "2026-02-28" */
function lastDay(month: string): string {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10)
}
