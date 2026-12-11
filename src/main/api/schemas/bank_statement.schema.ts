import { z } from 'zod'
import { MonthInput, PaginationInput, createPaginatedResponse } from './base.schema'

// Bank statements (Kontoauszüge): imported bookings and the invoices and receipts they pay

/** A CSV export's columns as header indexes, -1 = not there (payment/bankStatement.ts) */
export const CsvMappingInput = z.object({
  date: z.number().int().min(0),
  amount: z.number().int().min(0),
  name: z.number().int().min(-1),
  iban: z.number().int().min(-1),
  purpose: z.number().int().min(-1),
  currency: z.number().int().min(-1)
})
export type CsvMappingInput = z.infer<typeof CsvMappingInput>

export const ImportStatementInput = z.object({
  path: z.string().min(1),
  /** For a CSV whose columns were not recognized */
  mapping: CsvMappingInput.optional()
})
export type ImportStatementInput = z.infer<typeof ImportStatementInput>

/** Either the result, or the CSV's headers when its columns have to be picked */
export const ImportStatementResult = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('imported'), added: z.number(), skipped: z.number() }),
  z.object({ kind: z.literal('mapping'), headers: z.array(z.string()) })
])
export type ImportStatementResult = z.infer<typeof ImportStatementResult>

export const PaymentTarget = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('invoice'), id: z.number().int().positive() }),
  z.object({ kind: z.literal('receipt'), id: z.number().int().positive() })
])
export type PaymentTarget = z.infer<typeof PaymentTarget>

/** An invoice or receipt a booking pays, or may pay */
export const PaymentItemDto = z.object({
  kind: z.enum(['invoice', 'receipt']),
  id: z.number(),
  /** Invoice number, or the supplier's receipt number ('' for none) */
  reference: z.string(),
  partyName: z.string(),
  openCents: z.number()
})
export type PaymentItemDto = z.infer<typeof PaymentItemDto>

export const AllocationDto = z.object({
  id: z.number(),
  kind: z.enum(['invoice', 'receipt']),
  targetId: z.number(),
  reference: z.string(),
  partyName: z.string(),
  amountCents: z.number()
})
export type AllocationDto = z.infer<typeof AllocationDto>

export const BankTransactionDto = z.object({
  id: z.number(),
  bookingDate: z.string(),
  amountCents: z.number(),
  currency: z.string(),
  counterpartyName: z.string(),
  counterpartyIban: z.string(),
  purpose: z.string(),
  ignored: z.boolean(),
  /** What of the amount (without sign) is not assigned yet */
  unassignedCents: z.number(),
  allocations: z.array(AllocationDto),
  /** Matching open items, best first; `sure` on the first when it is safe to take */
  suggestions: z.array(PaymentItemDto.extend({ sure: z.boolean() }))
})
export type BankTransactionDto = z.infer<typeof BankTransactionDto>

export const PaginatedBankTransactionResponse = createPaginatedResponse(BankTransactionDto)

export const BankTransactionListInput = PaginationInput.extend({
  /** open: not assigned in full and not ignored */
  filter: z.enum(['open', 'all']).default('open'),
  month: MonthInput
})
export type BankTransactionListInput = z.infer<typeof BankTransactionListInput>

export const AllocateInput = z.object({
  transactionId: z.number().int().positive(),
  target: PaymentTarget,
  /** Defaults to what fits: the booking's rest, at most what is open */
  amountCents: z.number().int().positive().optional()
})
export type AllocateInput = z.infer<typeof AllocateInput>
