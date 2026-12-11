import { initTRPC, TRPCError } from '@trpc/server'
import { z } from 'zod'
import { container } from 'tsyringe'
import { adminOnly } from '../access'
import { BankStatementService, STATEMENT_FILE_TYPES } from '../../services/BankStatementService'
import { BankStatementMapper } from '../mappers/bank_statement.mapper'
import { readSourceFile } from '../sourceFiles'
import {
  AllocateInput,
  BankTransactionListInput,
  ImportStatementInput
} from '../schemas/bank_statement.schema'

const t = initTRPC.create()
const adminProcedure = t.procedure.use(t.middleware(adminOnly))
const service = container.resolve(BankStatementService)

const badRequest = (error: unknown, fallback: string): TRPCError =>
  new TRPCError({
    code: 'BAD_REQUEST',
    message: error instanceof Error && error.message ? error.message : fallback
  })

const IdInput = z.object({ id: z.number().int().positive() })

/** Bank statements (Kontoauszüge): import, bookings, assigning them to invoices and receipts */
export const bankStatementRouter = t.router({
  import: adminProcedure.input(ImportStatementInput).mutation(async ({ input }) => {
    const { bytes, fileName } = await readSourceFile(
      { kind: 'file', path: input.path },
      STATEMENT_FILE_TYPES,
      'Kontoauszüge können CAMT-Dateien (XML oder ZIP) oder CSV-Dateien sein.'
    )
    try {
      return service.import(bytes, fileName, input.mapping)
    } catch (error) {
      throw badRequest(error, 'Kontoauszug konnte nicht gelesen werden')
    }
  }),

  list: adminProcedure.input(BankTransactionListInput).query(({ input }) => {
    const result = service.list(input)
    return {
      ...result,
      items: result.items.map((item) => BankStatementMapper.toDto(item)),
      totalPages: Math.ceil(result.total / result.pageSize)
    }
  }),

  openItemsFor: adminProcedure.input(IdInput).query(({ input }) =>
    service.openItemsFor(input.id).map(({ partyIban: _partyIban, ...item }) => item)
  ),

  allocate: adminProcedure.input(AllocateInput).mutation(async ({ input }) => {
    try {
      await service.allocate(input)
    } catch (error) {
      throw badRequest(error, 'Buchung konnte nicht zugeordnet werden')
    }
  }),

  removeAllocation: adminProcedure
    .input(IdInput)
    .mutation(({ input }) => service.removeAllocation(input.id)),

  acceptSure: adminProcedure.mutation(() => service.acceptSure()),

  setIgnored: adminProcedure
    .input(z.object({ id: z.number().int().positive(), ignored: z.boolean() }))
    .mutation(({ input }) => service.setIgnored(input.id, input.ignored))
})
