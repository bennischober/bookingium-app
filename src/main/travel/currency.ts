// Receipts of a trip in other currencies (#225): converted with the rate entered on the trip
// (euros per unit), else listed but not added. Pure, shared by the report and the trip dialog.

export interface ReceiptAmount {
  amountCents: number | null
  currency: string
}

/** A receipt's amount in euro cents; null without an amount or a rate for its currency */
export function euroCentsOf(
  receipt: ReceiptAmount,
  exchangeRates: Record<string, number>
): number | null {
  if (receipt.amountCents === null) return null
  if (receipt.currency === 'EUR') return receipt.amountCents
  const rate = exchangeRates[receipt.currency]
  return rate ? Math.round(receipt.amountCents * rate) : null
}

/** The sum of the receipts in euros; receipts in a currency without a rate are listed, not added */
export function receiptsTotalCents(
  receipts: ReceiptAmount[],
  exchangeRates: Record<string, number> = {}
): number {
  return receipts.reduce((sum, receipt) => sum + (euroCentsOf(receipt, exchangeRates) ?? 0), 0)
}

/** Currencies of receipts that have an amount but no rate */
export function unconvertedCurrencies(
  receipts: ReceiptAmount[],
  exchangeRates: Record<string, number>
): string[] {
  const missing = receipts
    .filter(
      (receipt) => receipt.amountCents !== null && euroCentsOf(receipt, exchangeRates) === null
    )
    .map((receipt) => receipt.currency)
  return [...new Set(missing)].sort()
}
