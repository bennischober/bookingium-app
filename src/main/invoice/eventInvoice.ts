// What of a show can be billed now: a prepayment (Vorkasse), the fee less what is billed already, or
// the show's settlement. Pure, so the amounts are unit-tested without a database. Cents, net.
import { computeSettlement, type SettlementInput } from '../settlement/settlement'

export interface EventInvoiceFacts {
  /** "Halle, Musterstadt am 13.11.2026": printed on the lines */
  show: string
  guaranteeCents: number | null
  /** VAT of the fee as agreed in the contract, null for none given */
  guaranteeVatRate: number | null
  /** The issuer's own rate, 0 for a small business */
  issuerVatRate: number
  deposits: Array<{
    id: number
    position: number
    amountCents: number
    dueDate: string | null
    paidAt: string | null
    invoiceId: number | null
  }>
  /** The event's invoices that stand: not cancelled, without the management fee */
  invoices: Array<{ id: number; netCents: number; grossCents: number; currency: string }>
  settlement: SettlementInput | null
}

export interface EventInvoiceLine {
  description: string
  netCents: number
  vatRate: number
}

export interface EventInvoiceOffer {
  source: 'deposit' | 'fee' | 'settlement'
  /** The prepayment billed, null for the other sources */
  depositId: number | null
  position: number | null
  dueDate: string | null
  currency: string
  netCents: number
  lines: EventInvoiceLine[]
}

export function eventInvoiceOffers(facts: EventInvoiceFacts): EventInvoiceOffer[] {
  const { deposits, show } = facts
  const small = facts.issuerVatRate === 0
  const rate = (value: number | null) => (small ? 0 : (value ?? facts.issuerVatRate))
  const invoices = facts.invoices.filter((row) => row.currency === 'EUR' && row.netCents > 0)

  // An invoice bills the prepayment it is linked to; one written by hand is known by its amount
  const billedBy = new Map<number, number>()
  for (const invoice of invoices) {
    const free = deposits.filter((row) => !billedBy.has(row.id))
    const deposit =
      free.find((row) => row.invoiceId === invoice.id) ??
      free.find(
        (row) =>
          !invoices.some((other) => other.id === row.invoiceId) &&
          (row.amountCents === invoice.netCents || row.amountCents === invoice.grossCents)
      )
    if (deposit) billedBy.set(deposit.id, invoice.id)
  }
  const depositInvoices = new Set(billedBy.values())
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const depositCents =
    sum(invoices.filter((row) => depositInvoices.has(row.id)).map((row) => row.netCents)) +
    // Paid, but its invoice is not in the app
    sum(deposits.filter((row) => row.paidAt && !billedBy.has(row.id)).map((row) => row.amountCents))
  const otherCents = sum(
    invoices.filter((row) => !depositInvoices.has(row.id)).map((row) => row.netCents)
  )

  const offers: EventInvoiceOffer[] = []
  // Once the show itself is billed, a prepayment is too
  if (otherCents === 0) {
    for (const row of deposits) {
      if (row.paidAt || billedBy.has(row.id)) continue
      const line = {
        description: `${row.position}. Vorkasse auf die Gage, Konzert ${show}`,
        netCents: row.amountCents,
        vatRate: rate(facts.guaranteeVatRate)
      }
      offers.push({
        source: 'deposit',
        depositId: row.id,
        position: row.position,
        dueDate: row.dueDate,
        currency: 'EUR',
        netCents: row.amountCents,
        lines: [line]
      })
    }
  }

  // The rest is billed on its own (Restrechnung, UStAE 14.8 Abs. 10): the total fee and its VAT
  // must then not be on the invoice, only that prepayments were billed separately
  const rest = depositCents > 0 ? ' (Vorkasse separat berechnet)' : ''
  const push = (
    source: 'fee' | 'settlement',
    currency: string,
    lines: EventInvoiceLine[]
  ): void => {
    const billed = lines.filter((line) => line.netCents !== 0)
    // Overpaid in one position: nothing to bill, that is settled by hand
    if (billed.length === 0 || billed.some((line) => line.netCents < 0)) return
    offers.unshift({
      source,
      depositId: null,
      position: null,
      dueDate: null,
      currency,
      netCents: sum(billed.map((line) => line.netCents)),
      lines: billed
    })
  }

  if (facts.settlement) {
    if (otherCents > 0) return offers
    const input = facts.settlement
    const result = computeSettlement(input)
    // The settlement names what was paid in advance; else what the app knows of
    const known = input.advances.gageCents === 0 && input.currency === 'EUR' ? depositCents : 0
    push('settlement', input.currency, [
      {
        description: `${rest ? 'Restgage' : 'Gage'} laut Abrechnung, Konzert ${show}${rest}`,
        netCents: result.gage.openNetCents - known,
        vatRate: rate(input.gageVatRate)
      },
      {
        description: 'Werbekostenzuschuss laut Abrechnung',
        netCents: result.wkz.openNetCents,
        vatRate: rate(input.ticketVatRate)
      },
      {
        description: 'Kosten laut Abrechnung',
        netCents: result.costs.openNetCents,
        vatRate: rate(input.costsVatRate)
      }
    ])
  } else {
    push('fee', 'EUR', [
      {
        description: `${rest ? 'Restgage' : 'Gage'} Konzert ${show}${rest}`,
        netCents: Math.max(0, (facts.guaranteeCents ?? 0) - depositCents - otherCents),
        vatRate: rate(facts.guaranteeVatRate)
      }
    ])
  }
  return offers
}
