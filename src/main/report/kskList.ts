// The year's fees to self-employed artists for the Künstlersozialkasse (report due 31 March):
// receipts with a fee entered for it, and the acts of our own events. Pure; euro cents, net.

export interface KskReceipt {
  id: number
  companyName: string
  artist: string
  /** The day it was paid, else the receipt's date */
  date: string | null
  feeCents: number
  reference: string
  dealMemoId: number | null
}
export interface KskAct {
  dealMemoId: number
  companyName: string
  bandName: string
  payee: string
  payeeForm: string
  date: string
  feeCents: number | null
}
export interface KskRow {
  kind: 'receipt' | 'act'
  id: number
  companyName: string
  artist: string
  date: string
  detail: string
  feeCents: number | null
  /** Paid to a legal entity or a KG/OHG: nothing to report */
  exempt: boolean
}

const EXEMPT_FORMS = ['gmbh', 'ug', 'ag', 'gmbh_co_kg', 'kg', 'ohg', 'ev']

/** Fees to these are not subject to the levy; by the entered legal form, else by the name */
export function kskExempt(form: string, name: string): boolean {
  if (form && form !== 'other') return EXEMPT_FORMS.includes(form)
  return (
    /\b(gmbh|mbh|ltd|limited|inc|llc)\b|\be\. ?v\.|haftungsbeschränkt/i.test(name) ||
    /\b(UG|AG|KG|OHG|OG|eG)\b/.test(name)
  )
}

export function kskList(year: number, receipts: KskReceipt[], acts: KskAct[]): KskRow[] {
  const inYear = (date: string | null): date is string => date?.slice(0, 4) === String(year)
  // An act whose invoice is among the receipts counts there, in the year it was paid
  const billed = new Set(receipts.map((receipt) => receipt.dealMemoId))
  const rows: KskRow[] = []
  for (const receipt of receipts) {
    if (!inYear(receipt.date)) continue
    rows.push({
      kind: 'receipt',
      id: receipt.id,
      companyName: receipt.companyName,
      artist: receipt.artist,
      date: receipt.date,
      detail: receipt.reference,
      feeCents: receipt.feeCents,
      // Entered as a fee for the KSK: the user decided
      exempt: false
    })
  }
  for (const act of acts) {
    if (!inYear(act.date) || billed.has(act.dealMemoId)) continue
    rows.push({
      kind: 'act',
      id: act.dealMemoId,
      companyName: act.companyName,
      artist: act.bandName,
      date: act.date,
      detail: act.payee,
      feeCents: act.feeCents,
      exempt: kskExempt(act.payeeForm, act.payee)
    })
  }
  return rows.sort(
    (a, b) => a.companyName.localeCompare(b.companyName) || a.date.localeCompare(b.date)
  )
}

/** What each own company reports */
export function kskTotals(rows: KskRow[]): Array<{ companyName: string; feeCents: number }> {
  const totals = new Map<string, number>()
  for (const row of rows)
    if (!row.exempt)
      totals.set(row.companyName, (totals.get(row.companyName) ?? 0) + (row.feeCents ?? 0))
  return [...totals].map(([companyName, feeCents]) => ({ companyName, feeCents }))
}
