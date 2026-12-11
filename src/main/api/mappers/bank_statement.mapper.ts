import type { BankStatementService } from '../../services/BankStatementService'
import type { BankTransactionDto } from '../schemas/bank_statement.schema'

type ListItem = ReturnType<BankStatementService['list']>['items'][number]

export class BankStatementMapper {
  static toDto({ row, allocations, suggestions }: ListItem): BankTransactionDto {
    return {
      id: row.id,
      bookingDate: row.booking_date,
      amountCents: row.amount_cents,
      currency: row.currency,
      counterpartyName: row.counterparty_name,
      counterpartyIban: row.counterparty_iban,
      purpose: row.purpose,
      ignored: row.ignored,
      unassignedCents: Math.abs(row.amount_cents) - row.assignedCents,
      allocations: allocations.map((a) => ({
        id: a.id,
        kind: a.invoiceId !== null ? ('invoice' as const) : ('receipt' as const),
        targetId: a.invoiceId ?? a.receiptId ?? 0,
        reference:
          a.invoiceId !== null
            ? a.invoiceNumber === null
              ? ''
              : String(a.invoiceNumber)
            : (a.receiptReference ?? ''),
        partyName: (a.invoiceId !== null ? a.recipientName : a.supplierName) ?? '',
        amountCents: a.amountCents
      })),
      suggestions: suggestions.map((s) => ({
        kind: s.kind,
        id: s.id,
        reference: s.reference,
        partyName: s.partyName,
        openCents: s.openCents,
        sure: s.sure
      }))
    }
  }
}
