// What a show or a whole tour brings in (Ergebnis): the fees less the commissions of the band's
// management contract, the trips and the receipts assigned to it. Pure; euro cents.
import { managementFee } from '../settlement/settlement'

export interface ResultShow {
  status: string
  /** Net fee: the settled one, else the guarantee; null when unknown */
  feeCents: number | null
  agencyPercent: number
  commissionPercent: number
}

export interface ResultCost {
  kind: 'trip' | 'receipt'
  id: number
  label: string
  date: string | null
  /** null: no amount yet, or another currency than euros */
  cents: number | null
}

export interface ShowResult {
  /** Confirmed shows, whose fees count */
  shows: number
  /** Confirmed, but without a known fee */
  withoutFee: number
  /** Not confirmed yet: left out */
  pending: number
  feeCents: number
  agencyCents: number
  managementCents: number
  tripCents: number
  receiptCents: number
  resultCents: number
  /** Costs without an amount in euros: listed, not added */
  uncounted: number
}

export function showResult(shows: ResultShow[], costs: ResultCost[]): ShowResult {
  const confirmed = shows.filter((show) => show.status === 'confirmed')
  const totals = { feeCents: 0, agencyCents: 0, managementCents: 0 }
  for (const show of confirmed) {
    // Rounded per show like the management fee's invoice
    const fee = managementFee(show.feeCents ?? 0, show.agencyPercent, show.commissionPercent, 0)
    totals.feeCents += fee.baseCents
    totals.agencyCents += fee.agencyCents
    totals.managementCents += fee.netCents
  }
  const sum = (kind: ResultCost['kind']) =>
    costs.reduce((total, cost) => total + (cost.kind === kind ? (cost.cents ?? 0) : 0), 0)
  const tripCents = sum('trip')
  const receiptCents = sum('receipt')
  return {
    ...totals,
    shows: confirmed.length,
    withoutFee: confirmed.filter((show) => show.feeCents === null).length,
    pending: shows.filter((show) => show.status === 'pending').length,
    tripCents,
    receiptCents,
    resultCents:
      totals.feeCents - totals.agencyCents - totals.managementCents - tripCents - receiptCents,
    uncounted: costs.filter((cost) => cost.cents === null).length
  }
}
