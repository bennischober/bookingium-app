import { initTRPC } from '@trpc/server'
import { container } from 'tsyringe'
import { ShowResultService } from '../../services/ShowResultService'
import {
  ShowResultInput,
  type CostTargetsDto,
  type ShowResultDto
} from '../schemas/show_result.schema'

const t = initTRPC.create()
const service = container.resolve(ShowResultService)

/** Ergebnis of a show or tour, and what costs can be assigned to */
export const showResultRouter = t.router({
  get: t.procedure.input(ShowResultInput).query(({ input }): ShowResultDto => service.get(input)),
  targets: t.procedure.query((): CostTargetsDto => service.targets())
})
