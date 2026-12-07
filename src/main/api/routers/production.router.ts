import { initTRPC, TRPCError } from '@trpc/server'
import { z } from 'zod'
import { container } from 'tsyringe'
import { ProductionService } from '../../services/ProductionService'
import {
  AddActInput,
  CreateProductionInput,
  PlaceActInput,
  SaveBudgetLineInput,
  SavePassInput,
  SaveShiftInput,
  SaveStageInput,
  SaveTaskInput,
  SaveTicketReportInput,
  SetPassIssuedInput,
  SetActCheckInput,
  SetTaskDoneInput,
  SortFolderInput,
  UpdateProductionInput
} from '../schemas/production.schema'

const t = initTRPC.create()
const service = container.resolve(ProductionService)
const ById = z.object({ id: z.number().int().positive() })

/** Runs a write and turns its error into a readable BAD_REQUEST */
function write<T>(run: () => T, fallback: string): T {
  try {
    return run()
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error && error.message ? error.message : fallback
    })
  }
}

/** Own events (Eigenveranstaltung): festival or show we promote */
export const productionRouter = t.router({
  list: t.procedure.query(() => service.list()),
  sortFolder: t.procedure.input(SortFolderInput).mutation(async ({ input }) => {
    try {
      return await service.sortFolder(input.productionId, input.paths)
    } catch (error) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: error instanceof Error && error.message ? error.message : 'Ordner nicht gelesen'
      })
    }
  }),

  get: t.procedure.input(ById).query(({ input }) => {
    try {
      return service.get(input.id)
    } catch (error) {
      throw new TRPCError({ code: 'NOT_FOUND', message: (error as Error).message })
    }
  }),

  create: t.procedure
    .input(CreateProductionInput)
    .mutation(({ input }) => write(() => service.create(input), 'Konnte nicht angelegt werden')),
  update: t.procedure
    .input(UpdateProductionInput)
    .mutation(({ input }) => write(() => service.update(input), 'Konnte nicht gespeichert werden')),
  delete: t.procedure
    .input(ById)
    .mutation(({ input }) => write(() => service.delete(input.id), 'Konnte nicht gelöscht werden')),

  saveStage: t.procedure
    .input(SaveStageInput)
    .mutation(({ input }) => write(() => service.saveStage(input), 'Bühne nicht gespeichert')),
  deleteStage: t.procedure
    .input(ById)
    .mutation(({ input }) => write(() => service.deleteStage(input.id), 'Bühne nicht gelöscht')),

  addAct: t.procedure
    .input(AddActInput)
    .mutation(({ input }) => write(() => service.addAct(input), 'Act nicht angelegt')),
  placeAct: t.procedure
    .input(PlaceActInput)
    .mutation(({ input }) => write(() => service.placeAct(input), 'Act nicht gespeichert')),
  setActCheck: t.procedure
    .input(SetActCheckInput)
    .mutation(({ input }) => write(() => service.setActCheck(input), 'Nicht gespeichert')),

  saveTask: t.procedure
    .input(SaveTaskInput)
    .mutation(({ input }) => write(() => service.saveTask(input), 'Aufgabe nicht gespeichert')),
  setTaskDone: t.procedure
    .input(SetTaskDoneInput)
    .mutation(({ input }) =>
      write(() => service.setTaskDone(input.id, input.done), 'Aufgabe nicht gespeichert')
    ),
  deleteTask: t.procedure
    .input(ById)
    .mutation(({ input }) => write(() => service.deleteTask(input.id), 'Aufgabe nicht gelöscht')),

  saveBudgetLine: t.procedure
    .input(SaveBudgetLineInput)
    .mutation(({ input }) =>
      write(() => service.saveBudgetLine(input), 'Posten nicht gespeichert')
    ),
  deleteBudgetLine: t.procedure
    .input(ById)
    .mutation(({ input }) =>
      write(() => service.deleteBudgetLine(input.id), 'Posten nicht gelöscht')
    ),

  savePass: t.procedure
    .input(SavePassInput)
    .mutation(({ input }) => write(() => service.savePass(input), 'Pass nicht gespeichert')),
  setPassIssued: t.procedure
    .input(SetPassIssuedInput)
    .mutation(({ input }) =>
      write(() => service.setPassIssued(input.id, input.issued), 'Pass nicht gespeichert')
    ),
  deletePass: t.procedure
    .input(ById)
    .mutation(({ input }) => write(() => service.deletePass(input.id), 'Pass nicht gelöscht')),

  saveShift: t.procedure
    .input(SaveShiftInput)
    .mutation(({ input }) => write(() => service.saveShift(input), 'Schicht nicht gespeichert')),
  deleteShift: t.procedure
    .input(ById)
    .mutation(({ input }) => write(() => service.deleteShift(input.id), 'Schicht nicht gelöscht')),

  saveTicketReport: t.procedure
    .input(SaveTicketReportInput)
    .mutation(({ input }) =>
      write(() => service.saveTicketReport(input), 'Meldung nicht gespeichert')
    ),
  deleteTicketReport: t.procedure
    .input(ById)
    .mutation(({ input }) =>
      write(() => service.deleteTicketReport(input.id), 'Meldung nicht gelöscht')
    )
})
