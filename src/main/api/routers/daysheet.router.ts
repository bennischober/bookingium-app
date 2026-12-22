import { initTRPC } from '@trpc/server'
import { container } from 'tsyringe'
import { z } from 'zod'
import { DaysheetRepository } from '../../repositories/DaysheetRepository'

const t = initTRPC.create()
const repository = container.resolve(DaysheetRepository)

/** The day sheet (Tagesblatt) of a show */
export const daysheetRouter = t.router({
  get: t.procedure.input(z.number().int().positive()).query(({ input }) => repository.get(input))
})
