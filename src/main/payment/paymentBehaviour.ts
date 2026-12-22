// How a customer pays: how late its paid invoices were, and what is overdue now. Pure.

export interface PaidInvoice {
  dueDate: string | null
  /** The last bank booking's day, else the day it was marked paid; null while open */
  paidOn: string | null
}

export interface PaymentBehaviour {
  /** Paid invoices with a due date */
  paid: number
  late: number
  /** Mean days past the due date; one paid early counts as 0, so it hides no late one */
  averageDaysLate: number
  overdue: number
}

const day = (iso: string): number => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000

export function paymentBehaviour(invoices: PaidInvoice[], today: string): PaymentBehaviour {
  const daysLate: number[] = []
  let overdue = 0
  for (const { dueDate, paidOn } of invoices) {
    if (!dueDate) continue
    if (paidOn) daysLate.push(Math.max(0, day(paidOn) - day(dueDate)))
    else if (dueDate < today) overdue += 1
  }
  return {
    paid: daysLate.length,
    late: daysLate.filter((days) => days > 0).length,
    averageDaysLate: daysLate.length
      ? Math.round(daysLate.reduce((sum, days) => sum + days, 0) / daysLate.length)
      : 0,
    overdue
  }
}
