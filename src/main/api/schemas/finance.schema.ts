import { z } from 'zod'
import { ExpenseKind, ExpenseKindOrNone } from './receipt.schema'

// Income and expenses in the Auswertung (../../report/finance.ts); all amounts in euro cents

const Month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)

export const FinanceInput = z
  .object({
    /** First and last month, both included */
    from: Month,
    to: Month,
    bandId: z.number().int().positive().optional(),
    customer: z.string().optional(),
    /** With a supplier or kind only costs are shown */
    supplier: z.string().optional(),
    expenseKind: ExpenseKindOrNone.optional()
  })
  .refine((input) => input.from <= input.to, 'Der Zeitraum endet vor seinem Anfang')
export type FinanceInput = z.infer<typeof FinanceInput>

/** Euro cents a month by kind; a kind without a budget is missing */
export const ExpenseBudgets = z.partialRecord(ExpenseKind, z.number().int().positive())
export type ExpenseBudgets = z.infer<typeof ExpenseBudgets>

const Party = z.object({
  name: z.string(),
  cents: z.number(),
  count: z.number(),
  previousCents: z.number()
})

const Hint = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('budget'),
    kind: ExpenseKind,
    cents: z.number(),
    limitCents: z.number()
  }),
  z.object({
    type: z.literal('risen'),
    name: z.string(),
    fromCents: z.number(),
    toCents: z.number()
  }),
  z.object({
    type: z.literal('kindUp'),
    kind: ExpenseKind,
    cents: z.number(),
    previousCents: z.number()
  }),
  z.object({
    type: z.literal('topSupplier'),
    name: z.string(),
    cents: z.number(),
    percent: z.number()
  }),
  z.object({
    type: z.literal('latePayer'),
    name: z.string(),
    averageDaysLate: z.number(),
    overdue: z.number()
  })
])

export const FinanceReportDto = z.object({
  incomeCents: z.number(),
  expenseCents: z.number(),
  resultCents: z.number(),
  /** The year before; while the period is running only up to the same day */
  previous: z.object({
    until: z.string(),
    running: z.boolean(),
    incomeCents: z.number(),
    expenseCents: z.number()
  }),
  months: z.array(
    z.object({ month: z.string(), incomeCents: z.number(), expenseCents: z.number() })
  ),
  kinds: z.array(
    z.object({
      kind: ExpenseKindOrNone,
      cents: z.number(),
      count: z.number(),
      previousCents: z.number(),
      budgetCents: z.number().nullable()
    })
  ),
  suppliers: z.array(Party),
  customers: z.array(
    Party.extend({
      payment: z.object({
        paid: z.number(),
        late: z.number(),
        averageDaysLate: z.number(),
        overdue: z.number()
      })
    })
  ),
  bands: z.array(
    z.object({
      bandId: z.number().nullable(),
      bandName: z.string(),
      incomeCents: z.number(),
      expenseCents: z.number(),
      resultCents: z.number()
    })
  ),
  recurring: z.array(
    z.object({
      name: z.string(),
      expenseKind: ExpenseKindOrNone,
      count: z.number(),
      totalCents: z.number(),
      perMonthCents: z.number(),
      previousCents: z.number(),
      lastCents: z.number(),
      lastDate: z.string()
    })
  ),
  hints: z.array(Hint),
  /** Shows and tours with costs in the period that ended below zero */
  losses: z.array(
    z.object({ eventId: z.number().nullable(), name: z.string(), resultCents: z.number() })
  ),
  outlook: z.array(
    z.object({
      month: z.string(),
      dueCents: z.number(),
      uninvoicedCents: z.number(),
      recurringCents: z.number()
    })
  ),
  /** What keeps the picture incomplete */
  missing: z.object({
    amount: z.number(),
    date: z.number(),
    kind: z.number(),
    target: z.number()
  }),
  entries: z.array(
    z.object({
      source: z.enum(['invoice', 'receipt', 'trip']),
      id: z.number(),
      date: z.string(),
      party: z.string(),
      reference: z.string(),
      target: z.string(),
      bandName: z.string(),
      expenseKind: ExpenseKindOrNone,
      cents: z.number().nullable()
    })
  ),
  choices: z.object({
    bands: z.array(z.object({ id: z.number(), name: z.string() })),
    customers: z.array(z.string()),
    suppliers: z.array(z.string())
  })
})
export type FinanceReportDto = z.infer<typeof FinanceReportDto>
